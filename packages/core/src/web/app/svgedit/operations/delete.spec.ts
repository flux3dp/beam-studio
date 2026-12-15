const mockAddHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: mockAddHistory }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ checkGradient: jest.fn(), checkVector: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/app/svgedit/selector', () => ({ getSelectorManager: () => ({ releaseSelector: jest.fn() }) }));
jest.mock('@core/app/svgedit/stl/sync', () => ({ collectStlObjects: () => [] }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (svg: object) => void) =>
    cb({
      Canvas: {
        call: jest.fn(),
        getHref: (use: Element) => use.getAttributeNS('http://www.w3.org/1999/xlink', 'href'),
        undoMgr: { addCommandToHistory: mockAddHistory },
      },
    }),
}));

import { BatchCommand } from '@core/app/svgedit/history/history';

import { deleteElements, deleteUseRef } from './delete';

const scene = (defs: string, front: string, back = '') => {
  document.body.innerHTML = `<svg id="svg_defs"><defs>${defs}</defs></svg>
    <svg id="svgcontent">
      <g class="layer" id="front">${front}</g>
      <g class="layer" id="back" data-canvas-id="back" display="none" data-lock="true">${back}</g>
    </svg>`;
};

const byId = (id: string) => document.getElementById(id)!;
const pair =
  '<symbol id="art" data-image-symbol="view"><path/></symbol>' +
  '<symbol id="view" data-origin-symbol="art"><image/></symbol>';
const photo = '<symbol id="photo" data-bitmap="1"><image id="pixels" href="data:image/png;base64,AB"/></symbol>';

beforeEach(() => {
  jest.clearAllMocks();
  window.svgedit.path = { removePath_: jest.fn() };
  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };
});

test.each(['123', 'print:front', 'cut.blue', 'missing,#other', 'a"b'])('deletes the literal local ID %s', (id) => {
  scene('<symbol id="target"/><symbol id="other"/>', '<use id="placement"/>');
  byId('target').id = id;
  byId('placement').setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#' + id);

  const before = document.body.innerHTML;
  const cmd = deleteElements([byId('placement')]);

  expect(document.getElementById(id)).toBeNull();
  expect(byId('other')).toBeTruthy();
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
  cmd.unapply(undefined);
  expect(document.body.innerHTML).toBe(before);
  cmd.apply(undefined);
  expect(document.getElementById(id)).toBeNull();
});

test.each([
  ['art', 'view'],
  ['view', 'art'],
])('keeps both definitions after deleting %s when a hidden canvas still uses %s', (removed, remaining) => {
  scene(pair, `<use id="first" xlink:href="#${removed}"/>`, `<g><use id="other" href="#${remaining}"/></g>`);

  const art = byId('art');
  const view = byId('view');

  deleteElements([byId('first')]);
  expect(byId('art')).toBe(art);
  expect(byId('view')).toBe(view);

  const cmd = deleteElements([byId('other')]);

  expect(document.querySelector('symbol')).toBeNull();
  cmd.unapply(undefined);
  expect(byId('art')).toBe(art);
  expect(byId('view')).toBe(view);
});

test('a nested group deletion releases its last vector, preview and bitmap in one reversible step', () => {
  scene(
    photo + pair + '<symbol id="untouched"/>',
    '<a><g id="group"><g><use href="#view"/><use href="#art"/><use data-bitmap="1" href="#photo"/></g></g></a>',
  );

  const before = document.body.innerHTML;
  const group = byId('group');
  const pixels = byId('pixels');
  const cmd = deleteElements([group], true);

  expect(mockAddHistory).not.toHaveBeenCalled();
  expect(document.querySelector('a')).toBeNull();
  expect(document.querySelectorAll('symbol')).toHaveLength(1);
  expect(byId('untouched')).toBeTruthy();
  cmd.unapply(undefined);
  expect(document.body.innerHTML).toBe(before);
  expect(byId('group')).toBe(group);
  expect(byId('pixels')).toBe(pixels);
  cmd.apply(undefined);
  expect(document.querySelector('symbol:not(#untouched)')).toBeNull();
});

test('a surviving nested definition or ordinary use also owns the source it references', () => {
  scene(
    pair + photo + '<symbol id="wrapper"><g><use xlink:href="#art"/></g></symbol>',
    '<use id="v" xlink:href="#view"/><use id="p" data-bitmap="1" href="#photo"/>',
    '<use href="#wrapper"/><use href="#photo"/>',
  );

  const before = document.querySelector('defs')!.innerHTML;

  deleteElements([byId('v'), byId('p')]);
  expect(document.querySelector('defs')!.innerHTML).toBe(before);
});

test.each(['art', 'other'])('only a definition referencing the removed source keeps its pair (%s)', (ref) => {
  scene(
    pair + '<symbol id="other"/>' + '<symbol data-symbol-def="logo"><g><use href="#' + ref + '"/></g></symbol>',
    '<use id="placement" href="#view"/>',
  );

  const placement = document.querySelector<SVGUseElement>('#placement')!;

  placement.remove();

  const { cmd } = deleteUseRef(placement);

  expect(cmd.isEmpty()).toBe(ref === 'art');
  expect(Boolean(byId('art'))).toBe(ref === 'art');
  expect(Boolean(byId('view'))).toBe(ref === 'art');
  expect(byId('other')).not.toBeNull();
});

test('a second preview can still need the original even when the primary pair loses its last direct placement', () => {
  scene(
    pair + '<symbol id="alternate" data-origin-symbol="art"><image/></symbol>',
    '<use id="v" xlink:href="#view"/>',
    '<use href="#alternate"/>',
  );

  deleteElements([byId('v')]);
  expect(byId('art')).toBeTruthy();
  expect(byId('view')).toBeTruthy();
});

test('nested symbol cycles are released together but a use of a child path keeps its whole owner', () => {
  scene(
    '<symbol id="a"><use href="#b"/></symbol><symbol id="b"><path id="part"/><use href="#a"/></symbol>',
    '<use id="root" href="#a"/><use id="last" href="#a"/>',
    '<use id="outside" xlink:href="#part"/>',
  );
  deleteElements([byId('root'), byId('last')]);
  expect(document.querySelectorAll('symbol')).toHaveLength(2);

  const use = byId('outside');

  use.setAttribute('xlink:href', '#b');

  const before = document.body.innerHTML;
  const cmd = deleteElements([use]);

  expect(document.querySelectorAll('symbol')).toHaveLength(0);
  cmd.unapply(undefined);
  expect(document.body.innerHTML).toBe(before);
});

test('a stale group from the previous drawing cannot remove definitions in the current drawing', () => {
  scene(pair, '<g id="old"><use xlink:href="#art"/></g>');

  const group = byId('old');

  scene(pair, '<rect/>');

  const before = document.body.innerHTML;

  expect(deleteElements([group]).isEmpty()).toBe(true);
  expect(document.body.innerHTML).toBe(before);
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test('conflicting hrefs, external links and absent targets cannot choose a definition for deletion', () => {
  scene(
    pair,
    '<g id="invalid"><use href="#art" xlink:href="#view"/><use href="file.svg#art"/><use href="symbol"/>' +
      '<use href="#"/><use href="#missing"/><use/></g>',
  );

  const defs = document.querySelector('defs')!;
  const before = defs.innerHTML;

  deleteElements([byId('invalid')]);
  expect(defs.innerHTML).toBe(before);
});

test('malformed links cannot delete artwork, local clips, nested geometry, or definitions of the wrong kind', () => {
  scene(
    '<symbol id="bogus" data-origin-symbol="back"><path/></symbol>' +
      '<symbol id="vector"><path id="part"/></symbol><clipPath id="clip"/>' +
      photo,
    '<use id="bad" xlink:href="#bogus"/><use id="child" xlink:href="#part"/><use id="c" xlink:href="#clip"/>' +
      '<use id="wrong" data-bitmap="1" href="#vector"/><use id="unmarked" xlink:href="#photo"/>',
    '<rect id="drawing"/>',
  );

  const before = document.body.innerHTML;
  const cmd = deleteElements(['bad', 'child', 'c', 'wrong', 'unmarked'].map(byId));

  expect(document.getElementById('bogus')).toBeNull();
  for (const id of ['vector', 'part', 'clip', 'back', 'drawing', 'photo', 'pixels']) expect(byId(id)).toBeTruthy();
  cmd.unapply(undefined);
  expect(document.body.innerHTML).toBe(before);
});

test('pass-through cleanup accepts a detached href-only use and attaches to the section batch', () => {
  scene(pair, '<use id="placement" href="#view"/>');

  const parentCmd = new BatchCommand();
  const use = document.querySelector('use')!;

  use.remove();
  deleteUseRef(use, { parentCmd });
  expect(document.querySelector('symbol')).toBeNull();
  expect(mockAddHistory).not.toHaveBeenCalled();
  parentCmd.unapply();
  expect(document.querySelectorAll('symbol')).toHaveLength(2);
  parentCmd.apply();
  expect(document.querySelector('symbol')).toBeNull();
});
