const mockGetResumeConfig = jest.fn<unknown, []>(() => null);
const mockGetRevision = jest.fn();
const mockUpdateImageDisplay = jest.fn();
const mockAddCommandToHistory = jest.fn();
const mockUnapply = jest.fn();
const mockLoadCurveData = jest.fn();
const mockImportBvgString = jest.fn();
const mockParseStl = jest.fn();
const mockSyncStlObjectsWithDom = jest.fn();

jest.mock('@core/app/actions/canvas/curveEngravingModeController', () => ({
  data: null,
  loadData: (...args: unknown[]) => mockLoadCurveData(...args),
}));
jest.mock('@core/app/actions/progress-caller', () => ({ popById: jest.fn() }));
jest.mock('@core/app/components/dialogs/PrintAndCut/resumeConfigStore', () => ({
  useResumeConfigStore: { getState: () => ({ config: mockGetResumeConfig() }), setState: jest.fn() },
}));
jest.mock('@core/app/stores/variableText', () => ({
  useVariableTextState: { getState: () => ({}), setState: jest.fn() },
}));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ getRevision: () => mockGetRevision() }));
jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    unapply = () => mockUnapply();
  },
}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));
jest.mock('@core/app/svgedit/operations/import/importBvg', () => ({
  importBvgString: (...args: unknown[]) => mockImportBvgString(...args),
}));
jest.mock('@core/app/svgedit/stl/photoPlane', () => ({ readPhotoPlaneObjects: () => [] }));
jest.mock('@core/app/svgedit/stl/sync', () => ({
  syncStlObjectsWithDom: (...args: unknown[]) => mockSyncStlObjectsWithDom(...args),
}));
jest.mock('@core/app/svgedit/workarea', () => ({ resetView: jest.fn(), setWorkarea: jest.fn() }));
jest.mock(
  '@core/helpers/image/updateImageDisplay',
  () =>
    (...args: unknown[]) =>
      mockUpdateImageDisplay(...args),
);
jest.mock('@core/helpers/variableText', () => ({ hasVariableText: () => false }));
jest.mock('three/examples/jsm/loaders/STLLoader.js', () => ({
  STLLoader: class {
    parse = (...args: unknown[]) => mockParseStl(...args);
  },
}));

import { Buffer } from 'buffer';

import { updateBitmapDisplay } from '@core/app/svgedit/bitmapInstances/display';
import { bitmapSource } from '@core/app/svgedit/bitmapInstances/model';
import { detachFileNotes, getFileNotes, serializeFileScene, setFileNotes } from '@core/app/svgedit/fileNotes/storage';
import { PHOTO_TO_3D_ATTR, POINT_CLOUD_ATTR } from '@core/app/svgedit/stl/constants';
import { encodeDepthSource } from '@core/app/svgedit/stl/photoTo3d/depthSource';
import { encodePointCloud } from '@core/app/svgedit/stl/pointCloud';

import { isCapturePaused } from '@core/helpers/browserCopies/signals';
import beamFileHelper from './beam-file-helper';

const projectFile = (data: Buffer, name = 'test.beam') => new File([new Uint8Array(data)], name);

const readVInt = (buffer: Buffer, start: number): { offset: number; value: number } => {
  let offset = start;
  let shift = 0;
  let value = 0;

  while (true) {
    const byte = buffer.readUInt8(offset++);

    value += (byte & 0x7f) * 2 ** shift;

    if (byte < 0x80) return { offset, value };

    shift += 7;
  }
};

describe('file notes in the standard SVG block', () => {
  test('adds zero bytes for an untouched scene and reads note text through the normal binary reader', async () => {
    const scene = '<svg xmlns="http://www.w3.org/2000/svg" id="svgcontent"><g class="layer"/></svg>';
    const root = new DOMParser().parseFromString(scene, 'image/svg+xml').documentElement;
    const project = () =>
      beamFileHelper.generateBeamBuffer(serializeFileScene(scene, root, { includeFileNotes: true }), {});

    expect(project()).toEqual(beamFileHelper.generateBeamBuffer(scene, {}));

    const notes = {
      images: {
        sample:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ff8AAAAASUVORK5CYII=',
      },
      markdown: '## 材料 & finish\n\n![Reference](notes:sample)',
    };

    setFileNotes(root, notes);
    mockImportBvgString.mockImplementationOnce(async (xml: string) => {
      const reopened = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;

      detachFileNotes(reopened);
      expect(getFileNotes(reopened)).toEqual(notes);

      return true;
    });
    await beamFileHelper.readBeam(projectFile(project(), 'notes.beam'));
    expect(mockImportBvgString).toHaveBeenCalledWith(expect.stringContaining('beam-notes'), expect.anything());
  });
});

describe('beam-file-helper point cloud block', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = `<svg id="svgcontent"><image id="photo" ${POINT_CLOUD_ATTR.marker}="1" /></svg>`;
  });

  test('writes block 7 last with its versioned binary and metadata', () => {
    const pointCloud = encodePointCloud(new Float32Array([0, 0, 0, 1, 2, 3]));
    const stl = new Uint8Array([1, 2, 3]).buffer;
    const beam = beamFileHelper.generateBeamBuffer('<svg/>', {}, undefined, { mesh: stl }, { photo: pointCloud });
    const headerLength = readVInt(beam, 5);
    const headerStart = headerLength.offset;
    const headerEnd = headerStart + headerLength.value;
    const metadataLength = readVInt(beam, headerStart);
    const metadata = JSON.parse(
      beam.toString('utf8', metadataLength.offset, metadataLength.offset + metadataLength.value),
    );

    expect(metadata).toMatchObject({ contents: [1, 2, 4, 6, 7], innerEngraving: true });

    const blockTypes: number[] = [];
    let offset = headerEnd;
    let pointCloudPayload: Buffer | null = null;

    while (beam.readUInt8(offset) !== 0) {
      const type = beam.readUInt8(offset++);
      const length = readVInt(beam, offset);
      const end = length.offset + length.value;

      blockTypes.push(type);

      if (type === 7) pointCloudPayload = beam.subarray(length.offset, end);

      offset = end;
    }

    expect(blockTypes).toEqual([1, 2, 4, 6, 7]);
    expect(pointCloudPayload).not.toBeNull();

    const idLength = pointCloudPayload!.readUInt8(0);
    const idEnd = 1 + idLength;
    const binaryLength = readVInt(pointCloudPayload!, idEnd);

    expect(pointCloudPayload!.toString('utf8', 1, idEnd)).toBe('photo');
    expect(binaryLength.value).toBe(pointCloud.byteLength);
    expect(pointCloudPayload!.subarray(binaryLength.offset)).toEqual(Buffer.from(pointCloud));
  });

  test('rebuilds a point-cloud runtime object when the beam file is read', async () => {
    const transform = {
      initialTransform: {
        flip: [false, false, false],
        position: [10, 20, 30],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      transform: {
        flip: [false, false, false],
        position: [40, 50, 60],
        rotation: [0, 0, 0],
        scale: [2, 2, 1],
      },
    };
    const pointCloud = encodePointCloud(new Float32Array([-1, -2, 0, 1, 2, 3]));

    mockImportBvgString.mockImplementation(async () => {
      const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

      image.id = 'photo';
      image.setAttribute('data-stl-photo', '1');
      image.setAttribute(POINT_CLOUD_ATTR.marker, '1');
      image.setAttribute('data-stl-transform', JSON.stringify(transform));
      document.getElementById('svgcontent')!.appendChild(image);

      return true;
    });

    const beam = beamFileHelper.generateBeamBuffer('<svg/>', {}, undefined, {}, { photo: pointCloud });

    document.body.innerHTML = '<svg id="svgcontent"></svg>';
    await beamFileHelper.readBeam(projectFile(beam, 'relief.beam'));

    expect(mockSyncStlObjectsWithDom).toHaveBeenCalledTimes(1);

    const [objects] = mockSyncStlObjectsWithDom.mock.calls[0];
    const object = objects[0];

    expect(object).toMatchObject({
      id: 'photo',
      initialTransform: transform.initialTransform,
      kind: 'point-cloud',
      pointCloudBuffer: expect.any(ArrayBuffer),
      transform: transform.transform,
    });
    expect(object.geometry.getAttribute('position').count).toBe(2);
    expect(Array.from(new Uint8Array(object.pointCloudBuffer))).toEqual(Array.from(new Uint8Array(pointCloud)));
  });

  test('writes the photo-to-3D depth as block 8, after block 7, and attaches it when read', async () => {
    const transform = {
      initialTransform: { flip: [false, false, false], position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      transform: { flip: [false, false, false], position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    };
    const pointCloud = encodePointCloud(new Float32Array([0, 0, 0]));
    const depth = encodeDepthSource({ depth: new Float32Array([1]), height: 1, mask: new Uint8Array([1]), width: 1 });
    const beam = beamFileHelper.generateBeamBuffer(
      '<svg/>',
      {},
      undefined,
      {},
      { photo: pointCloud },
      { photo: depth },
    );
    const headerLength = readVInt(beam, 5);
    const metadataLength = readVInt(beam, headerLength.offset);
    const metadata = JSON.parse(
      beam.toString('utf8', metadataLength.offset, metadataLength.offset + metadataLength.value),
    );
    const blockTypes: number[] = [];
    let offset = headerLength.offset + headerLength.value;

    while (beam.readUInt8(offset) !== 0) {
      blockTypes.push(beam.readUInt8(offset++));

      const length = readVInt(beam, offset);

      offset = length.offset + length.value;
    }

    expect(metadata.contents).toEqual([1, 2, 4, 7, 8]);
    expect(blockTypes).toEqual([1, 2, 4, 7, 8]);

    mockImportBvgString.mockImplementation(async () => {
      const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

      image.id = 'photo';
      image.setAttribute('data-stl-photo', '1');
      image.setAttribute(POINT_CLOUD_ATTR.marker, '1');
      image.setAttribute(PHOTO_TO_3D_ATTR.marker, '1');
      image.setAttribute('data-stl-transform', JSON.stringify(transform));
      document.getElementById('svgcontent')!.appendChild(image);

      return true;
    });
    document.body.innerHTML = '<svg id="svgcontent"></svg>';
    await beamFileHelper.readBeam(projectFile(beam, 'relief.beam'));

    const [[object]] = mockSyncStlObjectsWithDom.mock.calls[0];

    expect(new Uint8Array(object.depthSource)).toEqual(new Uint8Array(depth));
  });

  test('does not materialize binary 3D data after the SVG projections were downgraded to 2D', async () => {
    mockImportBvgString.mockImplementation(async () => {
      document.body.innerHTML = '<svg id="svgcontent"><rect id="mesh" fill="none" /></svg>';

      return true;
    });

    const pointCloud = encodePointCloud(new Float32Array([0, 0, 0]));
    const beam = beamFileHelper.generateBeamBuffer(
      '<svg/>',
      {},
      undefined,
      { mesh: new Uint8Array([1, 2, 3]).buffer },
      { photo: pointCloud },
    );

    await beamFileHelper.readBeam(projectFile(beam, 'declined-inner-engraving.beam'));

    expect(mockParseStl).not.toHaveBeenCalled();
    expect(mockSyncStlObjectsWithDom).toHaveBeenCalledWith([]);
  });
});

describe('beam-file-helper generateSvgOnlyBeamBuffer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockImportBvgString.mockResolvedValue(true);
  });

  test('writes only the svg, empty image source and misc blocks, and reads back the svg', async () => {
    const svgString = '<svg id="svgcontent"><text>測試 1.005</text></svg>';
    const beam = beamFileHelper.generateSvgOnlyBeamBuffer(svgString);

    expect(beam.toString('utf8', 0, 4)).toBe('Beam');

    const headerLength = readVInt(beam, 5);
    const metadataLength = readVInt(beam, headerLength.offset);
    const metadata = JSON.parse(
      beam.toString('utf8', metadataLength.offset, metadataLength.offset + metadataLength.value),
    );

    expect(metadata.contents).toEqual([1, 2, 4]);

    const blockTypes: number[] = [];
    let offset = headerLength.offset + headerLength.value;

    while (beam.readUInt8(offset) !== 0) {
      const type = beam.readUInt8(offset++);
      const length = readVInt(beam, offset);

      blockTypes.push(type);
      offset = length.offset + length.value;
    }

    expect(blockTypes).toEqual([1, 2, 4]);
    expect(offset).toBe(beam.length - 1);

    document.body.innerHTML = '<svg id="svgcontent"></svg>';
    await beamFileHelper.readBeam(projectFile(beam, 'card.beam'));

    expect(mockImportBvgString).toHaveBeenCalledTimes(1);
    expect(mockImportBvgString.mock.calls[0][0]).toBe(svgString);
  });
});

describe('beam-file-helper readBeam result', () => {
  const svgString = '<svg id="svgcontent"></svg>';

  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = svgString;
  });

  test('resolves true once the whole scene is applied, with web draft capture paused meanwhile', async () => {
    const pauses: boolean[] = [];

    mockImportBvgString.mockImplementation(async (_text: string, { beforeInstall }: { beforeInstall: () => void }) => {
      pauses.push(isCapturePaused());
      beforeInstall();
      pauses.push(isCapturePaused());

      return true;
    });

    await expect(
      beamFileHelper.readBeam(projectFile(beamFileHelper.generateSvgOnlyBeamBuffer(svgString), 'card.beam')),
    ).resolves.toBe(true);
    expect(pauses).toEqual([false, true]);
    expect(isCapturePaused()).toBe(false);
  });

  test('resolves false when the SVG content could not be loaded', async () => {
    mockImportBvgString.mockResolvedValue(false);

    await expect(
      beamFileHelper.readBeam(projectFile(beamFileHelper.generateSvgOnlyBeamBuffer(svgString), 'card.beam')),
    ).resolves.toBe(false);
    expect(isCapturePaused()).toBe(false);
    expect(mockSyncStlObjectsWithDom).not.toHaveBeenCalled();
    expect(mockLoadCurveData).not.toHaveBeenCalled();
  });
});

test('rejects a .beam interrupted at a 0 byte inside its thumbnail', async () => {
  jest.clearAllMocks();
  mockImportBvgString.mockResolvedValue(true);

  const svg = '<svg id="svgcontent"></svg>';

  document.body.innerHTML = svg;

  const beam = beamFileHelper.generateBeamBuffer(
    svg,
    {},
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]).buffer,
  );
  const cut = beam.indexOf(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0])) + 9;

  expect(cut).toBeGreaterThan(9);

  const part = beam.subarray(0, cut);

  expect(part[part.length - 1]).toBe(0);

  const ok = await beamFileHelper.readBeam(projectFile(part, 'interrupted.beam'));

  expect([ok, mockImportBvgString.mock.calls.length, mockLoadCurveData.mock.calls.length]).toEqual([false, 0, 0]);
});

describe('opening a project over existing work', () => {
  const scene = '<svg xmlns="http://www.w3.org/2000/svg" id="svgcontent"><image id="123"/></svg>';
  const source = new Uint8Array([1, 2, 3, 4]).buffer;
  const createUrl = URL.createObjectURL;
  const revokeUrl = URL.revokeObjectURL;
  const load = (beam: Buffer) => beamFileHelper.readBeam(projectFile(beam));

  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '<svg id="svgcontent"><rect id="original"/></svg>';
    mockGetRevision.mockReturnValue(12);
    URL.createObjectURL = jest.fn(() => 'blob:project-source');
    URL.revokeObjectURL = jest.fn();
    mockImportBvgString.mockImplementation(async (_text: string, { project }: { project: Document }) => {
      // Sanitization strips origImage. Only the freshly decoded URL can become editable.
      project.querySelectorAll('image').forEach((image) => image.removeAttribute('origImage'));
      document.body.replaceChildren(project.documentElement);

      return true;
    });
  });

  afterEach(() => {
    URL.createObjectURL = createUrl;
    URL.revokeObjectURL = revokeUrl;
  });

  const expectUnchanged = () => {
    expect(document.getElementById('original')).not.toBeNull();
    expect(mockImportBvgString).not.toHaveBeenCalled();
    expect(mockLoadCurveData).not.toHaveBeenCalled();
    expect(mockSyncStlObjectsWithDom).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(isCapturePaused()).toBe(false);
  };

  test.each(['123', 'part.1:top', '底板#2'])('restores a source by exact ID %s without a CSS selector', async (id) => {
    const beam = beamFileHelper.generateBeamBuffer(scene.replace('123', id), { [id]: source });

    mockUpdateImageDisplay.mockImplementationOnce(async (image: Element) => {
      expect(isCapturePaused()).toBe(false);
      expect(document.getElementById('original')).not.toBeNull();
      expect(image.ownerDocument).not.toBe(document);
      image.setAttribute('href', 'data:image/png;base64,decoded');
    });

    await expect(load(beam)).resolves.toBe(true);

    const image = document.getElementById(id);

    expect(image?.getAttribute('origImage')).toBe('blob:project-source');
    expect(image?.getAttribute('href')).toBe('data:image/png;base64,decoded');
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });

  test('accepts an early free-form header with no misc block', async () => {
    const xml = '<svg id="svgcontent"/>';
    const block = Buffer.concat([Buffer.from([1, xml.length]), Buffer.from(xml)]);
    const header = Buffer.from([3, 97, 98, 99, block.length, 2, 0]);
    const beam = Buffer.concat([
      Buffer.from('Beam'),
      Buffer.from([2, header.length]),
      header,
      block,
      Buffer.from([2, 0, 0]),
    ]);

    await expect(load(beam)).resolves.toBe(true);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    await expect(beamFileHelper.readBeamFileInfo(projectFile(beam))).resolves.toMatchObject({ thumbnail: '' });
  });

  const printImage = '<image id="pixels" data-fullcolor="1" display-fullcolor="1" origImage="blob:expired"/>';
  const printingScene = (shared: boolean) => {
    const defs = shared ? `<defs><symbol id="photo" data-bitmap="1">${printImage}</symbol></defs>` : '';
    const use = '<use data-bitmap="1" xlink:href="#photo"/>';
    const xml = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" id="svgcontent">
      ${defs}<g class="layer" data-module="5" data-fullcolor="1"><title>Print</title>${shared ? use + use : printImage}</g>
    </svg>`;

    return beamFileHelper.generateBeamBuffer(xml, { pixels: source });
  };

  const convertPrintingLayer = async (_text: string, { project }: { project: Document }) => {
    // The sanitizer drops the source URL before the user’s choice of workarea takes effect.
    project.querySelector('image')!.removeAttribute('origImage');
    document.body.replaceChildren(project.documentElement);
    document.querySelector('g.layer')!.removeAttribute('data-fullcolor');

    for (const use of document.querySelectorAll('use')) await updateBitmapDisplay(use, false);

    return true;
  };

  test.each([false, true])('restores and repaints a converted printing bitmap once (shared: %s)', async (shared) => {
    mockImportBvgString.mockImplementationOnce(convertPrintingLayer);

    await expect(load(printingScene(shared))).resolves.toBe(true);

    const placements = Array.from(document.querySelectorAll('g.layer > :is(image, use)'));
    const target = bitmapSource(placements[0])!;

    expect(placements).toHaveLength(shared ? 2 : 1);
    expect(placements.every((placement) => bitmapSource(placement) === target)).toBe(true);
    expect(target.getAttribute('origImage')).toBe('blob:project-source');
    expect(target === document.getElementById('pixels')).toBe(!shared);
    expect(mockUpdateImageDisplay.mock.calls.filter(([, opts]) => opts.rejectOnError)).toEqual([
      [document.getElementById('pixels'), { rejectOnError: true, useNativeSize: true }],
      [target, { rejectOnError: true, useNativeSize: true }],
    ]);
  });

  test('keeps the decoded color display when the printing layer stays full color', async () => {
    await expect(load(printingScene(false))).resolves.toBe(true);
    expect(mockUpdateImageDisplay).toHaveBeenCalledTimes(1);
  });

  test('rolls back the open and releases the source if a converted display fails', async () => {
    const original = document.getElementById('svgcontent')!;

    mockImportBvgString.mockImplementationOnce(convertPrintingLayer);
    mockUnapply.mockImplementationOnce(() => document.body.replaceChildren(original));
    mockUpdateImageDisplay.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('conversion failed'));
    await expect(load(printingScene(false))).resolves.toBe(false);
    expect(document.getElementById('svgcontent')).toBe(original);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['ID crosses its block', -1, 255],
    ['empty ID', -1, 0],
    ['invalid UTF-8 ID', 0, 255],
    ['source crosses its block', 3, 5],
    ['unfinished VINT', 3, 255],
    ['empty source', 3, 0],
    ['unknown block', -3, 5],
    ['duplicate SVG block', -3, 1],
  ] as const)('rejects %s before applying SVG despite an intact outer length', async (_name, relative, value) => {
    const beam = beamFileHelper.generateBeamBuffer(scene, { 123: source });

    beam[beam.lastIndexOf('123') + relative] = value;

    await expect(load(beam)).resolves.toBe(false);
    expectUnchanged();
  });

  test('rejects a valid length-prefixed unknown extension before the terminator', async () => {
    const beam = beamFileHelper.generateSvgOnlyBeamBuffer(scene);
    const extra = Buffer.concat([beam.subarray(0, -1), Buffer.from([5, 1, 0, 0])]);

    await expect(load(extra)).resolves.toBe(false);
    expectUnchanged();
  });

  test('rejects a broken nested mesh length before parsing an earlier image', async () => {
    const beam = beamFileHelper.generateBeamBuffer(scene, { 123: source }, undefined, { mesh: source });

    beam[beam.lastIndexOf('mesh') + 4] = 127;
    await expect(load(beam)).resolves.toBe(false);
    expect(mockUpdateImageDisplay).not.toHaveBeenCalled();
    expectUnchanged();
  });

  test.each(['<svg>', '<html/>', '<svg><g></svg>'])('rejects invalid scene %s before replacement', async (xml) => {
    await expect(load(beamFileHelper.generateSvgOnlyBeamBuffer(xml))).resolves.toBe(false);
    expectUnchanged();
  });

  test('rejects malformed JSON in the last block', async () => {
    const beam = beamFileHelper.generateSvgOnlyBeamBuffer(scene);

    beam[beam.length - 2] = 33;
    await expect(load(beam)).resolves.toBe(false);
    expectUnchanged();
  });

  test('does not resolve an image ID against the previous document', async () => {
    const previous = document.createElementNS('http://www.w3.org/2000/svg', 'image');

    previous.id = 'previous';
    document.getElementById('svgcontent')!.appendChild(previous);
    await expect(load(beamFileHelper.generateBeamBuffer(scene, { previous: source }))).resolves.toBe(false);
    expect(previous.hasAttribute('origImage')).toBe(false);
    expectUnchanged();
  });

  test('revokes every staged URL if a later bitmap cannot be decoded', async () => {
    const xml = scene.replace('</svg>', '<image id="last"/></svg>');
    const beam = beamFileHelper.generateBeamBuffer(xml, { 123: source, last: source });

    mockUpdateImageDisplay.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('decode failed'));
    await expect(load(beam)).resolves.toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
    expectUnchanged();
  });

  test('does not overwrite an edit made while the image was decoding', async () => {
    mockUpdateImageDisplay.mockImplementationOnce(() => mockGetRevision.mockReturnValue(13));

    await expect(load(beamFileHelper.generateBeamBuffer(scene, { 123: source }))).resolves.toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:project-source');
    expectUnchanged();
  });

  test('drops a cloud project if its account changes while decoding the detached SVG', async () => {
    const beam = beamFileHelper.generateBeamBuffer(scene, { 123: source });
    const canApply = jest.fn(() => true);

    mockUpdateImageDisplay.mockImplementationOnce(() => canApply.mockReturnValue(false));
    await expect(beamFileHelper.readBeam(projectFile(beam), canApply)).resolves.toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:project-source');
    expectUnchanged();
  });

  test.each([true, false])('keeps the incoming canvas measurable but hidden until install settles (%s)', async (ok) => {
    const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    root.id = 'svgroot';
    root.style.opacity = '0.8';
    document.body.append(root);
    mockImportBvgString.mockImplementationOnce(
      async (_text: string, { beforeInstall }: { beforeInstall: () => void }) => {
        expect(root.style.opacity).toBe('0.8');
        beforeInstall();
        await Promise.resolve();
        expect(root.style.opacity).toBe('0');
        expect(root.style.display).toBe('');

        return ok;
      },
    );

    await expect(load(beamFileHelper.generateSvgOnlyBeamBuffer(scene))).resolves.toBe(ok);
    expect(root.style.opacity).toBe('0.8');
  });

  test('rechecks a cloud open after the workarea dialog and before swapping SVG', async () => {
    const canApply = jest.fn(() => true);
    const install = jest.fn();

    mockImportBvgString.mockImplementationOnce(
      async (_text: string, { beforeInstall }: { beforeInstall: () => void }) => {
        canApply.mockReturnValue(false);
        beforeInstall();
        install();

        return true;
      },
    );

    const file = projectFile(beamFileHelper.generateSvgOnlyBeamBuffer(scene));

    await expect(beamFileHelper.readBeam(file, canApply)).resolves.toBe(false);
    expect(install).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(isCapturePaused()).toBe(false);
  });

  test('unwinds an unpublished cloud project when the account changes during image conversion', async () => {
    const original = document.getElementById('svgcontent')!;
    const canApply = jest.fn(() => true);

    mockImportBvgString.mockImplementationOnce(convertPrintingLayer);
    mockUnapply.mockImplementationOnce(() => document.body.replaceChildren(original));
    mockUpdateImageDisplay
      .mockResolvedValueOnce(undefined)
      .mockImplementationOnce(() => canApply.mockReturnValue(false));
    await expect(beamFileHelper.readBeam(projectFile(printingScene(false)), canApply)).resolves.toBe(false);
    expect(document.getElementById('svgcontent')).toBe(original);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockLoadCurveData).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(isCapturePaused()).toBe(false);
  });

  test('unwinds a failure after the SVG was installed without publishing an undo step', async () => {
    const original = document.getElementById('svgcontent')!;

    mockUnapply.mockImplementationOnce(() => document.body.replaceChildren(original));
    mockSyncStlObjectsWithDom.mockImplementationOnce(() => {
      throw new Error('Cannot install objects');
    });

    await expect(load(beamFileHelper.generateBeamBuffer(scene, { 123: source }))).resolves.toBe(false);
    expect(mockUnapply).toHaveBeenCalledTimes(1);
    expect(document.getElementById('svgcontent')).toBe(original);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:project-source');
    expect(isCapturePaused()).toBe(false);
  });
});

test('encodes the captured paper settings and photo-plane flag even if a new project replaces the editor', () => {
  const config = { contourLayerName: 'Original cut' };

  try {
    mockGetResumeConfig.mockReturnValue(config);
    document.body.innerHTML = '<svg id="svgcontent"><rect data-stl-photo="1" /></svg>';

    const snapshot = beamFileHelper.captureProjectExtras();

    config.contourLayerName = 'Next cut';
    document.body.innerHTML = '';

    const bytes = beamFileHelper.generateBeamBuffer('<svg/>', {}, undefined, {}, {}, {}, snapshot);

    expect(bytes.includes('Original cut')).toBe(true);
    expect(bytes.includes('Next cut')).toBe(false);
    expect(bytes.includes('"innerEngraving":true')).toBe(true);
  } finally {
    mockGetResumeConfig.mockReturnValue(null);
    document.body.innerHTML = '';
  }
});
