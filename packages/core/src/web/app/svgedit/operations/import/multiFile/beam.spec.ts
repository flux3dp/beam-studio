jest.unmock('@core/helpers/layer/layer-config-helper');
jest.mock('@core/app/actions/canvas/curveEngravingModeController', () => ({ data: null }));
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/components/dialogs/PrintAndCut/resumeConfigStore', () => ({
  useResumeConfigStore: { getState: () => ({ config: null }) },
}));
jest.mock('@core/app/stores/variableText', () => ({}));
jest.mock('@core/app/svgedit/currentFileManager', () => ({}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({}));
jest.mock('@core/app/svgedit/operations/import/importBvg', () => ({}));
jest.mock('@core/app/svgedit/stl/photoPlane', () => ({}));
jest.mock('@core/app/svgedit/stl/sync', () => ({}));
jest.mock('@core/app/svgedit/symbolDef/unlinkSymbol', () => ({ unlinkInstanceGroup: jest.fn() }));
jest.mock('@core/app/svgedit/symbolDef/updateCopyColor', () => jest.fn());
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/image/updateImageDisplay', () => (image: SVGImageElement) => {
  image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', 'data:image/png;base64,AA==');
});
jest.mock('@core/helpers/layer/check-vector', () => () => false);
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/presets/preset-helper', () => ({}));
jest.mock('@core/helpers/variableText', () => ({ hasVariableText: () => false }));
jest.mock('three/examples/jsm/loaders/STLLoader.js', () => ({}));

let mockId = 0;

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (editor: unknown) => void) =>
    cb({
      Canvas: {
        getNextId: () => `svg_${++mockId}`,
        handleGenerateSensorArea: jest.fn(),
        prepareSvg: (project: Document) => window.svgedit.sanitize.sanitizeSvg(project.documentElement),
      },
    }),
}));

import { BatchCommand } from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import beamFile from '@core/helpers/beam-file-helper';

import { createBeamInserter, readBeamDesigns } from './beam';
import { planBeamLayers } from './beamLayers';

const beam = (body: string, sources?: Record<string, ArrayBuffer>) => {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${body}</svg>`;
  const bytes = sources ? beamFile.generateBeamBuffer(xml, sources) : beamFile.generateSvgOnlyBeamBuffer(xml);

  return new File([new Uint8Array(bytes)], 'panel.beam');
};
const layer = (title: string, attrs = '', content = '<rect width="30" height="16"/>') =>
  `<g class="layer" ${attrs}><title>${title}</title>${content}</g>`;

beforeAll(() => {
  const { NS } = window.svgedit;

  Object.assign(window.svgedit, {
    browser: { ...window.svgedit.browser, isGecko: () => false },
    getReverseNS: () => Object.fromEntries(Object.entries(NS).map(([name, uri]) => [uri, name.toLowerCase()])),
    utilities: {
      getHref: (elem: Element) => elem.getAttributeNS(NS.XLINK, 'href') ?? elem.getAttribute('href'),
      getUrlFromAttr: (value: string) => /^url\(\s*['"]?([^'")\s]+)/.exec(value)?.[1] ?? null,
      setHref: (elem: Element, value: string) => elem.setAttributeNS(NS.XLINK, 'xlink:href', value),
    },
  });
  require('../../../../../../../public/js/lib/svgeditor/sanitize.js');
});

beforeEach(() => {
  document.body.innerHTML =
    '<svg id="svgcanvas"><svg id="svgcontent"><g class="layer"><title>Existing</title></g></svg></svg>';
  layerManager.reset(document.querySelector<SVGSVGElement>('#svgcontent')!, true);
});

test('keeps explicit layer resolutions when importing a project with a legacy default', async () => {
  const layers = layer('Manual', 'data-dpi="high"') + layer('Default');
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" data-engrave_dpi="medium">${layers}</svg>`;
  const bytes = beamFile.generateSvgOnlyBeamBuffer(xml);
  const [design] = await readBeamDesigns(new File([new Uint8Array(bytes)], 'resolution.beam'));

  expect(design.layers.map((group) => group.getAttribute('data-dpi'))).toEqual(['high', 'medium']);
});

test('uses typed settings, the most frequent name and the earliest occurrence to break ties', async () => {
  const [design] = await readBeamDesigns(
    beam(
      [
        layer('First', 'data-speed="50" data-configName="A" data-color="#ff0000"'),
        layer('Second', 'data-speed="50.0" data-materialId="x" data-color="#00ff00"'),
        layer('Second', 'data-speed="50" data-presetId="y"'),
        layer('First', 'data-speed="50"'),
        layer('First', 'data-speed="50" data-strength="91"'),
        layer('First', 'data-speed="50" data-repeat="4"'),
        layer('First', 'data-speed="50" data-module="2"'),
      ].join(''),
    ),
  );
  const layers = design.layers;
  const vote = planBeamLayers(layers.slice(0, 3), 'settings');

  expect(vote.get(layers[0])?.name).toBe('Second');

  const tie = planBeamLayers(layers, 'settings');

  expect(tie.get(layers[2])?.name).toBe('First');
  expect(new Set(tie.values()).size).toBe(4);
  expect(new Set(planBeamLayers(layers, 'name').values()).size).toBe(2);
});

test('keeps reference, hidden, printing and zero-pass geometry out of a laser layer', async () => {
  const [design] = await readBeamDesigns(
    beam(
      ['display="none"', 'data-ref="1"', 'data-repeat="0"', 'data-module="5"', '']
        .map((attrs) => layer('Cut', attrs))
        .join(''),
    ),
  );

  expect(new Set(planBeamLayers(design.layers, 'name').values()).size).toBe(5);
});

test('merges in file order even when inserted out of order and undoes the entire import', async () => {
  const [first] = await readBeamDesigns(beam(layer('Cut', 'data-strength="22"')));
  const [second] = await readBeamDesigns(beam(layer('Cut', 'data-strength="48"') + layer('Engrave')));
  const cmd = new BatchCommand('Import');
  const insert = createBeamInserter([first, second], 'name');

  expect(insert(second, cmd)).toHaveLength(2);
  expect(insert(first, cmd)).toHaveLength(1);
  expect(layerManager.getAllLayerNames()).toEqual(['Existing', 'Cut', 'Engrave']);

  const cut = layerManager.getLayerElementByName('Cut')!;

  expect(cut.getAttribute('data-strength')).toBe('22');
  expect(cut.querySelectorAll('rect')).toHaveLength(2);
  cmd.unapply();
  expect(document.querySelectorAll('rect')).toHaveLength(0);
  expect(document.querySelectorAll('.layer')).toHaveLength(1);
  cmd.apply();
  expect(document.querySelectorAll('rect')).toHaveLength(3);
});

test('uses source canvas order and rewrites display names, defs, internal links and group IDs independently', async () => {
  const content = '<use xlink:href="#svg_3_image" data-group-ids="shared" data-wireframe="true"/>';
  const designs = await readBeamDesigns(
    beam(`
    <metadata class="beam-canvases">{"version":1,"canvases":[{"id":"c0","name":"A"},{"id":"b","name":"B"}]}</metadata>
    <defs>
      <symbol id="svg_3" data-image-symbol="svg_3_image">
        <style>#svg_3 .st1 {clip-path:url(#clip)}</style>
        <path id="p" clip-path="url(#clip)" d="M0 0H40"/>
      </symbol>
      <symbol id="svg_3_image" data-origin-symbol="svg_3"><image xlink:href="data:image/png;base64,AA=="/></symbol>
      <clipPath id="clip"><rect width="10" height="10"/></clipPath>
      <symbol id="unused"/>
    </defs>
    ${layer('Cut@@b', 'data-canvas-id="b"', content)}
    ${layer('Cut', '', content)}`),
  );

  expect(designs.map(({ name }) => name)).toEqual(['panel.beam · A', 'panel.beam · B']);

  const insert = createBeamInserter(designs, 'name');
  const cmd = new BatchCommand('Import');
  const [a, b] = designs.map((design) => insert(design, cmd)[0]);

  expect(layerManager.getAllLayerNames()).toEqual(['Existing', 'Cut']);
  expect(a.getAttribute('data-group-ids')).not.toBe(b.getAttribute('data-group-ids'));
  expect(a.getAttribute('xlink:href')).not.toBe(b.getAttribute('xlink:href'));
  expect(document.querySelectorAll('#svg_defs > defs > *')).toHaveLength(6);
  for (const use of [a, b]) {
    const preview = document.getElementById(use.getAttribute('xlink:href')!.slice(1))!;
    const source = document.getElementById(preview.getAttribute('data-origin-symbol')!)!;
    const clip = source.querySelector('path')!.getAttribute('clip-path')!;

    expect(use.getAttribute('data-wireframe')).toBe('true');
    expect(preview.id).toBe(source.id + '_image');
    expect(source.getAttribute('data-image-symbol')).toBe(preview.id);
    expect(document.getElementById(clip.slice(5, -1))?.localName).toBe('clipPath');
    expect(source.querySelector('style')!.textContent).toContain('#' + source.id + ' .st1 {clip-path:' + clip);
  }
  cmd.unapply();
  expect(document.querySelectorAll('#svg_defs > defs > *')).toHaveLength(0);
});

test('restores the verified bitmap source after the SVG whitelist without trusting links or active content', async () => {
  const content = `
    <image id="photo" origImage="https://invalid/" onload="bad()"/>
    <style>body { display:none }</style>
    <script>alert(1)</script>
    <path onclick="bad()" d="M0 0L1 1"/>
  `;
  const [design] = await readBeamDesigns(
    beam(layer('Photo', '', content), { photo: new Uint8Array([1, 2, 3]).buffer }),
  );
  const group = design.layers[0];

  expect(group.querySelector('image')!.getAttribute('origImage')).toContain('base64,AQID');
  expect(group.querySelector('image')!.getAttribute('xlink:href')).toContain('data:image/png');
  expect(group.querySelector('style,script,[onclick],[onload]')).toBeNull();
  expect(group.isConnected).toBe(false);
});

test('rejects missing or circular references, empty, malformed and 3D projects', async () => {
  const use = '<use xlink:href="#self"/>';

  for (const file of [
    beam(layer('Cut', '', use)),
    beam(`<defs><symbol id="self">${use}</symbol></defs>${layer('Cut', '', use)}`),
    beam(layer('Empty', '', '<filter/>')),
    beam(layer('3D', '', '<rect data-stl="1"/>')),
    new File(['Beam'], 'bad.beam'),
  ]) {
    await expect(readBeamDesigns(file)).rejects.toThrow();
  }

  expect(document.querySelectorAll('.layer')).toHaveLength(1);
});

test('uses original vectors for stale image previews and isolates broken paint and duplicate IDs', async () => {
  const [design] = await readBeamDesigns(
    beam(`
    <defs>
      <symbol id="old" data-image-symbol="old_image">
        <style>#old path {fill:red} body {display:none}</style>
        <path id="p" d="M0 0H40"/>
      </symbol>
      <symbol id="old_image" data-origin-symbol="old"><image xlink:href="blob:expired"/></symbol>
    </defs>
    ${layer('Cut', 'transform="translate(3 7)"', '<use href="#old_image"/><path id="p" clip-path="url(#old_clip)"/>')}`),
  );
  const [symbol] = design.defs;
  const [group] = design.layers;

  expect(design.defs).toHaveLength(1);
  expect(symbol.querySelector('style')).toBeNull();
  expect(symbol.hasAttribute('data-image-symbol')).toBe(false);
  expect(group.querySelector('use')!.getAttribute('xlink:href')).toBe('#' + symbol.id);
  expect(group.querySelector('use')!.getAttribute('transform')).toBe('translate(3 7)');
  expect(group.querySelector('path')!.getAttribute('clip-path')).not.toBe('url(#old_clip)');
  expect(new Set([group.querySelector('path')!.id, symbol.querySelector('path')!.id, 'p']).size).toBe(3);
});

test('separate output canvases never share the same destination layer', async () => {
  const [first, second] = await Promise.all([1, 2].map(async () => (await readBeamDesigns(beam(layer('Cut'))))[0]));

  document
    .getElementById('svgcontent')!
    .insertAdjacentHTML(
      'beforeend',
      '<metadata class="beam-canvases">{"version":1,"canvases":[{"id":"c0","name":"A"},{"id":"b","name":"B"}]}</metadata>',
    );
  layerManager.resync('c0', { repairEmptyCanvases: false });

  const insert = createBeamInserter([first, second], 'settings');
  const cmd = new BatchCommand('Import');

  insert(first, cmd);
  expect(layerManager.setActiveCanvas('b')).toBe(true);
  insert(second, cmd);
  expect(layerManager.getLayerElementByName('Cut@@b')!.querySelectorAll('rect')).toHaveLength(1);
  layerManager.setActiveCanvas('c0');
  expect(layerManager.getLayerElementByName('Cut')!.querySelectorAll('rect')).toHaveLength(1);
});

test.each(['name', 'settings'] as const)('preserves locks and opacity when merging by %s', async (mergeBy) => {
  const [design] = await readBeamDesigns(
    beam(
      ['', 'opacity="1"', 'opacity=".15"', 'opacity="0.15"', 'data-lock="true"', 'visibility="hidden"']
        .map((attr) => layer('Panel', attr))
        .join(''),
    ),
  );

  const elements = createBeamInserter([design], mergeBy)(design, new BatchCommand('Import'));
  const groups = elements.map((element) => element.parentElement!);

  expect(new Set(groups).size).toBe(4);
  expect(groups[0]).toBe(groups[1]);
  expect(groups[2]).toBe(groups[3]);
  expect(Number(groups[2].getAttribute('opacity'))).toBe(0.15);
  expect(groups[4].getAttribute('data-lock')).toBe('true');
  expect(groups[5].getAttribute('display')).toBe('none');
});

test('moves a clipped outline with its source transform without clipping siblings or replacing explicit paint', async () => {
  const [design] = await readBeamDesigns(
    beam(
      '<defs><clipPath id="cut"><rect width="8" height="8"/></clipPath></defs>' +
        layer(
          'Logo',
          'fill="none" stroke="black" clip-path="url(#cut)" transform="translate(5 9)"',
          '<rect width="20" height="20"/><path fill="red" d="M0 0h1v1z"/>',
        ) +
        layer('Logo', 'clip-path="url(#scene_mask)"'),
    ),
  );
  const [outline, sibling] = createBeamInserter([design], 'name')(design, new BatchCommand('Import'));

  expect(outline.parentElement).toBe(sibling.parentElement);
  expect(outline.getAttribute('transform')).toBe('translate(5 9)');
  expect(outline.getAttribute('clip-path')).toBe(`url(#${design.defs[0].id})`);
  expect(outline.querySelector('rect')?.getAttribute('fill')).toBe('none');
  expect(outline.querySelector('rect')?.getAttribute('stroke')).toBeTruthy();
  expect(outline.querySelector('path')?.getAttribute('fill')).not.toBe('none');
  expect(sibling.tagName).toBe('rect');
  expect(sibling.closest('[clip-path]')).toBeNull();
});
