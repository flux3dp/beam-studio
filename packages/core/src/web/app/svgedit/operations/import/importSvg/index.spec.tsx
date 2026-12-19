const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: unknown[]) => mockPopUp(...args),
  popUpError: (...args: unknown[]) => mockPopUpError(...args),
}));

const mockAlertConfigRead = jest.fn();
const mockAlertConfigWrite = jest.fn();

jest.mock('@core/helpers/api/alert-config', () => ({
  read: (...args: unknown[]) => mockAlertConfigRead(...args),
  write: (...args: unknown[]) => mockAlertConfigWrite(...args),
}));
jest.mock('@core/app/actions/canvas/prespray-area', () => ({}));
jest.mock('@core/app/actions/progress-caller', () => ({ popById: jest.fn() }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerName: () => 'Existing',
  getSelectedLayers: () => ['Existing'],
  resync: jest.fn(),
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/app/svgedit/operations/move', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({}));
jest.mock('@core/helpers/layer/deleteLayer', () => ({ removeDefaultLayerIfEmpty: jest.fn() }));
jest.mock('./utils/determineImportType', () => ({ determineImportType: jest.fn(async () => 'layer') }));
jest.mock('./utils/determineTargetModule', () => ({ determineTargetModule: jest.fn(async () => 15) }));
jest.mock('./utils/handleBitmapImport', () => ({ handleBitmapImport: jest.fn() }));
jest.mock('./utils/processOutputData', () => ({ processOutputData: jest.fn(async () => []) }));
jest.mock('./utils/uploadAndDivideSvg', () => ({ uploadAndDivideSvg: jest.fn() }));

import { BatchCommand, InsertElementCommand } from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import i18n from '@core/helpers/i18n';

import { determineImportType } from './utils/determineImportType';
import { handleBitmapImport } from './utils/handleBitmapImport';
import { processOutputData } from './utils/processOutputData';
import { uploadAndDivideSvg } from './utils/uploadAndDivideSvg';

import importSvg, { performSvgPreChecks } from '.';

// jsdom's Blob has no text(), so give the pre-check a minimal blob-like object
const svgBlob = (content: string) => ({ size: content.length, text: async () => content }) as unknown as Blob;
const malformedSvg = () => svgBlob('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0 L10 10"');

describe('pending SVG import', () => {
  const art = svgBlob('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('stops before recording choices or inserting artwork when layering is cancelled', async () => {
    const onOptions = jest.fn();

    jest.mocked(determineImportType).mockResolvedValueOnce(undefined);
    await importSvg(art, { onOptions });
    expect(determineImportType).toHaveBeenCalled();
    expect(onOptions).not.toHaveBeenCalled();
    expect(uploadAndDivideSvg).not.toHaveBeenCalled();
    expect(processOutputData).not.toHaveBeenCalled();
    expect(handleBitmapImport).not.toHaveBeenCalled();
  });

  it('does not upload when the document changes during the layering dialog', async () => {
    jest.mocked(determineImportType).mockImplementationOnce(async () => {
      notifyDocumentReplaced();

      return 'layer';
    });
    await importSvg(art);
    expect(determineImportType).toHaveBeenCalled();
    expect(uploadAndDivideSvg).not.toHaveBeenCalled();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  it('does not insert vectors or bitmaps after the document changes during division', async () => {
    jest.mocked(uploadAndDivideSvg).mockImplementationOnce(async () => {
      notifyDocumentReplaced();

      return { bitmap: new Blob(['pixels']), Cut: art };
    });
    await importSvg(art);
    expect(uploadAndDivideSvg).toHaveBeenCalled();
    expect(processOutputData).not.toHaveBeenCalled();
    expect(handleBitmapImport).not.toHaveBeenCalled();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  it('cleans up a staged part on the detached drawing so undoing Open cannot bring it back', async () => {
    document.body.innerHTML = '<svg id="svgcontent"><g id="original"/></svg>';

    const previous = document.getElementById('svgcontent')!;

    jest.mocked(uploadAndDivideSvg).mockResolvedValueOnce({ bitmap: new Blob(['image']), Cut: art });
    jest.mocked(processOutputData).mockImplementationOnce(async (_output, _file, options) => {
      const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      previous.appendChild(layer);
      options.parentCmd.addSubCommand(new InsertElementCommand(layer));
      document.body.innerHTML = '<svg id="svgcontent"><g id="replacement"/></svg>';

      return [];
    });

    expect(await importSvg(art)).toBeUndefined();
    expect(previous.childElementCount).toBe(1);
    expect(previous.firstElementChild?.id).toBe('original');
    expect(document.querySelector('#svgcontent > #replacement')).not.toBeNull();
    expect(handleBitmapImport).not.toHaveBeenCalled();
    expect(layerManager.resync).not.toHaveBeenCalled();
  });

  it('rolls back only this import if a divided bitmap fails after a successful vector part', async () => {
    document.body.innerHTML = '<svg id="svgcontent"><g class="layer"><title>Existing</title></g></svg>';

    const parentCmd = new BatchCommand('Other operation');
    const content = document.getElementById('svgcontent')!;
    const existing = content.firstElementChild!;
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});

    parentCmd.addSubCommand(new InsertElementCommand(existing));
    jest.mocked(uploadAndDivideSvg).mockResolvedValueOnce({ bitmap: new Blob(['bad']), Cut: art });
    jest.mocked(processOutputData).mockImplementationOnce(async (_output, _file, options) => {
      const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      content.appendChild(layer);
      options.parentCmd.addSubCommand(new InsertElementCommand(layer));

      return [];
    });
    jest.mocked(handleBitmapImport).mockRejectedValueOnce(new Error('decode failed'));

    try {
      expect(await importSvg(art, { parentCmd })).toBeUndefined();
      expect(mockPopUpError).toHaveBeenCalledTimes(1);
      expect(content.childElementCount).toBe(1);
      expect(content.firstElementChild).toBe(existing);
      expect(parentCmd.elements()).toEqual([existing]);
      expect(layerManager.resync).toHaveBeenCalledTimes(1);
      expect(layerManager.setSelectedLayers).toHaveBeenCalledWith(['Existing'], 'Existing');
    } finally {
      error.mockRestore();
    }
  });
});

describe('performSvgPreChecks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([true, false])(
    'shows the parse error even when skip-svg-import-warning is %s, and stops the import',
    async (skipWarning) => {
      mockAlertConfigRead.mockReturnValue(skipWarning);

      const result = await performSvgPreChecks(malformedSvg(), i18n.lang);

      expect(result).toEqual({ proceed: false });
      expect(mockPopUpError).toHaveBeenCalledTimes(1);
      expect(mockPopUpError).toHaveBeenCalledWith({
        id: 'svg-parse-error',
        message: i18n.lang.beambox.popup.import_svg.parse_error,
      });
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockAlertConfigWrite).not.toHaveBeenCalled();
    },
  );

  it.each([
    [-1, true],
    [0, false],
    [1, false],
  ] as const)('gates only the preview at 100 MiB plus %d bytes', async (delta, expected) => {
    mockAlertConfigRead.mockReturnValue(true);

    const svg = svgBlob('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>');
    const file = { size: 100 * 1024 * 1024 + delta, text: svg.text } as Blob;
    const result = await performSvgPreChecks(file, i18n.lang);

    expect(result.proceed).toBe(true);
    expect(Boolean(result.preview)).toBe(expected);
  });

  it('uses the original artwork as an image for dense documents', async () => {
    mockAlertConfigRead.mockReturnValue(true);

    const input = svgBlob('<svg xmlns="http://www.w3.org/2000/svg">' + '<g/>'.repeat(25_000) + '</svg>');
    const result = await performSvgPreChecks(input, i18n.lang);

    expect(result.preview).toBeInstanceOf(Blob);
    expect((result.preview as Blob).type).toBe('image/svg+xml');
  });

  it('lets a small valid SVG through without any alert', async () => {
    mockAlertConfigRead.mockReturnValue(false);

    const result = await performSvgPreChecks(
      svgBlob('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'),
      i18n.lang,
    );

    expect(result.proceed).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });
});

describe('By source layer placement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const preflight = async (body: string) => {
    const text = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="36" viewBox="0 0 72 36">
      ${body}
      <g id="Ref"><path d="M40 5h10v5z" fill="blue"/></g>
    </svg>`;

    return performSvgPreChecks(svgBlob(text), i18n.lang);
  };

  it('carries the translated layer into the divider and leaves its external anchor in place', async () => {
    const result = await preflight('<g transform="translate(5 0)"><g id="A"><path d="M1 2h12v5z" fill="red"/></g></g>');
    const doc = new DOMParser().parseFromString(result.byLayer!, 'image/svg+xml');

    expect(result.normalized).toBeUndefined();
    expect(doc.getElementById('A')?.getAttribute('transform')).toBe('translate(5 0)');
    expect(doc.getElementById('A')?.parentElement?.hasAttribute('transform')).toBe(false);
    expect(doc.getElementById('Ref')?.hasAttribute('transform')).toBe(false);
    expect(doc.getElementById('Ref')?.querySelector('path')?.getAttribute('d')).toBe('M40 5h10v5z');
  });

  it('preserves transform order through nested wrappers and for each sibling', async () => {
    const result = await preflight(`<g transform="translate(5 0)"><g transform="scale(2)">
      <g id="A" transform="rotate(30)"><path d="M1 2h12v5z"/></g>
      <g id="B"><path d="M0 0h2v2z"/></g></g></g>`);
    const doc = new DOMParser().parseFromString(result.byLayer!, 'image/svg+xml');

    expect(doc.getElementById('A')?.getAttribute('transform')).toBe('translate(5 0) scale(2) rotate(30)');
    expect(doc.getElementById('B')?.getAttribute('transform')).toBe('translate(5 0) scale(2)');
  });

  it('keeps named and anonymous sibling groups in the same coordinate system', async () => {
    const result = await preflight(`<g transform="translate(-100 0)">
      <g transform="scale(2)"><circle cx="60" cy="4" r="1"/></g>
      <g id="A" transform="translate(120 0)"><path d="M0 0h2v2z"/></g></g>`);
    const doc = new DOMParser().parseFromString(result.byLayer!, 'image/svg+xml');

    expect(result.normalized).toBeUndefined();
    expect(doc.getElementById('A')?.getAttribute('transform')).toBe('translate(-100 0) translate(120 0)');
    expect(doc.querySelector('circle')?.parentElement?.getAttribute('transform')).toBe('translate(-100 0) scale(2)');
    expect(doc.getElementById('A')?.parentElement?.hasAttribute('transform')).toBe(false);
  });

  it.each([
    '<g transform="translate(5 0)"><g/><g/></g>',
    '<g transform="translate(5 0)"><g id="A"/><g><g id="B"/></g></g>',
    '<g id="parent" transform="translate(5 0)"><g id="A"/></g>',
    '<g clip-path="url(#clip)" transform="translate(5 0)"><g id="A"/></g>',
    '<g transform="translate(5 0)"><path d="M0 0h2"/><g id="A"/></g>',
    '<g transform="translate(5 0)"><g id="A"/></g><use href="#A"/>',
    '<g transform="translate(5 0)"><g id="A" style="transform:scale(2)"/></g>',
    '<style>g {transform:scale(2)}</style><g transform="translate(5 0)"><g id="A"/></g>',
  ])('keeps an ambiguous grouping intact, %s', async (body) => {
    const result = await preflight(body);

    expect(result.proceed).toBe(true);
    expect(result.byLayer).toBeUndefined();
  });
});

describe('Affinity source layers', () => {
  const inkscape = 'http://www.inkscape.org/namespaces/inkscape';
  const svg = (body: string, namespace = 'xmlns:serif="http://www.serif.com/"') =>
    `<svg xmlns="http://www.w3.org/2000/svg" ${namespace} width="20mm" height="10mm" viewBox="0 0 20 10">${body}</svg>`;
  const a = '<path fill="none" stroke="#f00" d="M1 1 L7 7"/>';
  const b = '<path fill="none" stroke="#00f" d="M10 1 L14 5"/>';
  const pair = (first: string, second: string) => `<g ${first}>${a}</g><g ${second}>${b}</g>`;
  const named = pair('id="A" serif:id="切割"', 'id="B" serif:id="文字"');
  const ordinary = pair('id="A"', 'id="B"');
  const preflight = (source: string) => performSvgPreChecks(svgBlob(source), i18n.lang);
  const divideInput = async (source: string) => {
    const { byLayer, proceed } = await preflight(source);

    expect(proceed).toBe(true);
    expect(byLayer).toBeDefined();

    const doc = new DOMParser().parseFromString(byLayer!, 'image/svg+xml');

    expect(doc.querySelector('parsererror')).toBeNull();

    return doc;
  };
  const labels = (doc: Document) =>
    Array.from(doc.querySelectorAll('g'))
      .filter((group) => group.getAttributeNS(inkscape, 'groupmode') === 'layer')
      .map((group) => group.getAttributeNS(inkscape, 'label'));

  it('uses Serif display names while retaining IDs, CSS, references, text and definitions', async () => {
    const css = '<style>#A text { fill: red }</style>';
    const defs = `<defs><g id="glyph" serif:id="Asset">${a}</g></defs>`;
    const content =
      '<g id="A" serif:id="切割"><text x="3" y="4" serif:id="Object">abc</text></g>' +
      '<g id="B" serif:id="文字"><use href="#A"/><use href="#glyph"/></g>';
    const doc = await divideInput(svg(css + defs + content));

    expect(labels(doc)).toEqual(['切割', '文字']);
    expect(doc.getElementById('A')?.querySelector('text')?.textContent).toBe('abc');
    expect(doc.getElementById('B')?.querySelector('use')?.getAttribute('href')).toBe('#A');
    expect(doc.querySelector('style')?.textContent).toBe('#A text { fill: red }');
    expect(doc.getElementById('glyph')?.parentElement?.localName).toBe('defs');
  });

  it('supports namespace aliases, XML entities, missing IDs and repeated names', async () => {
    const content = pair('s:id="  A &amp; B  "', 's:id="A &amp; B"') + pair('s:id="A &amp; B"', 's:id="カット"');
    const doc = await divideInput(svg(content, 'xmlns:s="http://www.serif.com/"'));

    expect(labels(doc)).toEqual(['A & B', 'A & B_2', 'A & B_3', 'カット']);
    expect(doc.querySelectorAll('g[id]')).toHaveLength(0);
  });

  it('respects repaired namespaces, ordinal suffixes and existing named layers', async () => {
    const doc = await divideInput(svg(pair('serif:id="Cut"', 'serif:id="Cut"') + pair('id="Cut_2"', 'id="B"'), ''));

    expect(labels(doc)).toEqual(['Cut', 'Cut_3']);
  });

  it('keeps the bitmap, fallback and object keys out of the divider names', async () => {
    const doc = await divideInput(
      svg(pair('serif:id="bitmap"', 'serif:id="nolayer"') + pair('serif:id="__proto__"', 'serif:id="bitmap_offset"')),
    );

    expect(labels(doc)).toEqual(['bitmap_2', 'nolayer_2', '__proto___2', 'bitmap_offset_2']);
  });

  it.each(['Artboard', 'Artboard1', 'Artboard_1', 'Artboard-2'])('exposes only the named layers of %s', async (id) => {
    const doc = await divideInput(svg(`<g id="${id}">${ordinary}</g>`));

    expect(Array.from(doc.querySelectorAll('g[id]'), (g) => g.id)).toEqual(['A', 'B']);
    expect(doc.querySelectorAll('path')).toHaveLength(2);
  });

  it('retains a titled artboard description without merging the named layers', async () => {
    const content =
      '<g id="Artboard1" serif:id="Artboard1"><title>Board</title><desc>Export</desc>' +
      pair('serif:id="Cut"', 'serif:id="Score"') +
      '</g>';
    const doc = await divideInput(svg(content));

    expect(labels(doc)).toEqual(['Cut', 'Score']);
    expect(doc.querySelector('title')?.textContent).toBe('Board');
    expect(doc.querySelector('desc')?.textContent).toBe('Export');
  });

  it('retains the transform order of nested explicitly labelled groups on a board', async () => {
    const doc = await divideInput(
      svg(`<g id="Artboard1" transform="translate(3 0)">
       ${pair('id="A" serif:id="Cut" transform="scale(2)"', 'id="B" serif:id="Print"')}
      </g>`),
    );

    expect(labels(doc)).toEqual(['Cut', 'Print']);
    expect(doc.getElementById('A')?.getAttribute('transform')).toBe('translate(3 0) scale(2)');
    expect(doc.getElementById('B')?.getAttribute('transform')).toBe('translate(3 0)');
    expect(doc.querySelector('g')?.hasAttribute('transform')).toBe(false);
  });

  it('keeps nested artboard transform chains in document order', async () => {
    const content = `<g id="Artboard_1" transform="translate(3 0)"><g transform="scale(2)"><g>${named}</g></g></g>`;
    const doc = await divideInput(svg(`<g transform="scale(0.5)">${content}</g>`));

    expect(labels(doc)).toEqual(['切割', '文字']);
    expect(doc.querySelectorAll('[transform]')).toHaveLength(2);
    expect(doc.getElementById('A')?.getAttribute('transform')).toBe('scale(0.5) translate(3 0) scale(2)');
    expect(doc.getElementById('B')?.getAttribute('transform')).toBe('scale(0.5) translate(3 0) scale(2)');
  });

  it('carries anonymous ancestor transforms onto Serif-only groups', async () => {
    const groups = pair('serif:id="Cut"', 'serif:id="Print"');
    const doc = await divideInput(svg(`<g transform="translate(2 3)"><g transform="scale(2)">${groups}</g></g>`));

    expect(labels(doc)).toEqual(['Cut', 'Print']);

    for (const path of doc.querySelectorAll('path')) {
      expect(path.parentElement?.getAttribute('transform')).toBe('translate(2 3) scale(2)');
    }
  });

  it('looks through a structural wrapper only when the children explicitly name layers', async () => {
    expect(labels(await divideInput(svg(`<g id="Board01">${named}</g>`)))).toEqual(['切割', '文字']);
    expect((await preflight(svg(`<g id="Board01">${ordinary}</g>`))).byLayer).toBeUndefined();
  });

  it('preserves an outer layer and does not split its named objects or ordinary subgroups', async () => {
    const doc = await divideInput(
      svg(`<g id="Outer" serif:id="Print">${named}<path serif:id="Curve" d="M2 3h2"/></g>`),
    );

    expect(labels(doc)).toEqual(['Print']);
    expect(doc.getElementById('A')?.parentElement?.id).toBe('Outer');
  });

  it.each([
    `<g id="Artboard">${named}${a}</g>`,
    `<g transform="translate(1 1)">${pair('serif:id="A"', 'serif:id="B"')}${a}</g>`,
    `<g opacity=".5">${named}</g>`,
    `<g id="Artboard">${named}</g><use xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="#Artboard"/>`,
    `<g id="Artboard" opacity=".5">${named}</g>`,
    `<g id="Artboard" clip-path="url(#clip)">${named}</g>`,
    `<g id="Artboard">${named}</g><use href="#Artboard"/>`,
    `<g id="Artboard" transform="scale(2)">${named}</g><use href="#A"/>`,
    `<style>#Artboard path { stroke:red }</style><g id="Artboard">${named}</g>`,
    `<g id="Artboard" display="none">${named}</g>`,
    `<g id="Artboard" style="display:none">${named}</g>`,
    `<defs>${named}</defs><svg>${named}</svg>`,
    `<g id="A" serif:id="   ">${a}</g>`,
    `<g id="Outer">${ordinary}</g>`,
    `<!-- Created with Inkscape -->${named}`,
  ])('does not split ambiguous or non-layer content %s', async (body) => {
    expect((await preflight(svg(body))).byLayer).toBeUndefined();
  });

  it('does not infer Affinity from the name Artboard in an ordinary SVG', async () => {
    expect((await preflight(svg(`<g id="Artboard">${ordinary}</g>`, ''))).byLayer).toBeUndefined();
  });

  it('respects explicit Inkscape layers and hidden content', async () => {
    const content =
      `<g xmlns:inkscape="${inkscape}" inkscape:groupmode="layer" inkscape:label="Original" serif:id="Other">${a}</g>` +
      pair('serif:id="Cut" display="none"', 'serif:id="Cut"');
    const doc = await divideInput(svg(content));

    expect(labels(doc)).toEqual(['Original', 'Cut']);
    expect(doc.querySelector('[display="none"] path')).not.toBeNull();
  });

  it.each(['color', 'nolayer', 'layer'] as const)('passes the correct input for %s import', async (mode) => {
    jest.clearAllMocks();
    jest.mocked(determineImportType).mockResolvedValueOnce(mode);
    jest.mocked(uploadAndDivideSvg).mockResolvedValueOnce(null);

    const file = svgBlob(svg(named));

    await importSvg(file);
    expect(uploadAndDivideSvg).toHaveBeenCalledWith(
      file,
      mode,
      i18n.lang,
      mode === 'layer' ? expect.stringContaining('groupmode') : undefined,
      true,
      mode === 'nolayer',
    );
  });
});
