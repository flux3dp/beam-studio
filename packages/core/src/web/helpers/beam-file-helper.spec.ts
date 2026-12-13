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
  useResumeConfigStore: { getState: () => ({ config: null }), setState: jest.fn() },
}));
jest.mock('@core/app/stores/variableText', () => ({
  useVariableTextState: { getState: () => ({}), setState: jest.fn() },
}));
jest.mock('@core/app/svgedit/history/history', () => ({ BatchCommand: class {} }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/svgedit/operations/import/importBvg', () => ({
  importBvgString: (...args: unknown[]) => mockImportBvgString(...args),
}));
jest.mock('@core/app/svgedit/stl/photoPlane', () => ({ readPhotoPlaneObjects: () => [] }));
jest.mock('@core/app/svgedit/stl/sync', () => ({
  syncStlObjectsWithDom: (...args: unknown[]) => mockSyncStlObjectsWithDom(...args),
}));
jest.mock('@core/app/svgedit/workarea', () => ({ resetView: jest.fn(), setWorkarea: jest.fn() }));
jest.mock('@core/helpers/image/updateImageDisplay', () => jest.fn());
jest.mock('@core/helpers/variableText', () => ({ hasVariableText: () => false }));
jest.mock('three/examples/jsm/loaders/STLLoader.js', () => ({
  STLLoader: class {
    parse = (...args: unknown[]) => mockParseStl(...args);
  },
}));

import { Buffer } from 'buffer';

import { detachFileNotes, getFileNotes, serializeFileScene, setFileNotes } from '@core/app/svgedit/fileNotes/storage';
import { PHOTO_TO_3D_ATTR, POINT_CLOUD_ATTR } from '@core/app/svgedit/stl/constants';
import { encodePointCloud } from '@core/app/svgedit/stl/pointCloud';

import { isCapturePaused } from '@core/helpers/browserCopies/signals';
import beamFileHelper from './beam-file-helper';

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
    await beamFileHelper.readBeam(new File([project()], 'notes.beam'));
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
    await beamFileHelper.readBeam(new File([beam], 'relief.beam'));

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
    const depth = new Uint8Array([9, 8, 7, 6]).buffer;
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
    await beamFileHelper.readBeam(new File([beam], 'relief.beam'));

    const [[object]] = mockSyncStlObjectsWithDom.mock.calls[0];

    expect(Array.from(new Uint8Array(object.depthSource))).toEqual([9, 8, 7, 6]);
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

    await beamFileHelper.readBeam(new File([beam], 'declined-inner-engraving.beam'));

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
    await beamFileHelper.readBeam(new File([beam], 'card.beam'));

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
    let isPausedDuringLoad = false;

    mockImportBvgString.mockImplementation(async () => {
      isPausedDuringLoad = isCapturePaused();

      return true;
    });

    await expect(
      beamFileHelper.readBeam(new File([beamFileHelper.generateSvgOnlyBeamBuffer(svgString)], 'card.beam')),
    ).resolves.toBe(true);
    expect(isPausedDuringLoad).toBe(true);
    expect(isCapturePaused()).toBe(false);
  });

  test('resolves false when the SVG content could not be loaded', async () => {
    mockImportBvgString.mockResolvedValue(false);

    await expect(
      beamFileHelper.readBeam(new File([beamFileHelper.generateSvgOnlyBeamBuffer(svgString)], 'card.beam')),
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

  const ok = await beamFileHelper.readBeam(new File([part], 'interrupted.beam'));

  expect([ok, mockImportBvgString.mock.calls.length, mockLoadCurveData.mock.calls.length]).toEqual([false, 0, 0]);
});
