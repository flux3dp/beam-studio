import NS from '@core/app/constants/namespaces';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import parseSvg from './parseSvg';

jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ makeSymbol: jest.fn() }));

const fixture = (body: string, dims = 'width="254" height="127" viewBox="0 0 254 127"') => {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="${NS.SVG}" xmlns:xlink="${NS.XLINK}" ${dims}>${body}</svg>`,
    'image/svg+xml',
  );

  return doc.documentElement;
};
const batch = {} as IBatchCommand;
const makeSymbol = jest.mocked(SymbolMaker.makeSymbol);

beforeEach(() => {
  jest.clearAllMocks();
  makeSymbol.mockImplementation((wrapper, _attrs, _cmd, defs) => {
    const symbol = document.createElementNS(NS.SVG, 'symbol');
    const container = document.createElementNS(NS.SVG, 'defs');

    for (const def of defs) container.appendChild(def.cloneNode(true));
    symbol.append(container, wrapper);

    return symbol;
  });
});

it.each(['color', 'grouped color', 'layer', 'nolayer'])(
  'keeps definitions out of %s artwork and preserves the viewport origin',
  (mode) => {
    const svg = fixture(
      `<defs><clipPath id="cut"><rect width="10" height="10"/></clipPath></defs>
     <style>.fill {fill:red}</style><linearGradient id="paint"/>
     <g clip-path="url(#cut)"><path d="M0 0h10v10z" fill="url(#paint)"/></g>`,
      'width="1in" height="12.7mm" viewBox="-1, 2   127,63.5"',
    );
    const groups = new WeakMap<Element, string[]>([[svg.querySelector('g path')!, ['outer']]]);
    const { symbols } = mode === 'grouped color' ? parseSvg(batch, svg, 'color', groups) : parseSvg(batch, svg, mode);

    expect(symbols).toHaveLength(1);

    const [symbol] = symbols;

    expect(symbol.querySelectorAll('defs')).toHaveLength(1);
    expect(symbol.querySelector('defs > clipPath > rect')).not.toBeNull();
    expect(symbol.querySelector('defs > style')?.textContent).toBe('.fill {fill:red}');
    expect(symbol.querySelector('defs > linearGradient')).not.toBeNull();
    expect(symbol.querySelector('g[transform]')?.getAttribute('transform')).toBe('scale(2, 2) translate(1, -2)');
    expect(symbol.querySelector('g[clip-path]')?.getAttribute('clip-path')).toBe('url(#cut)');
    expect(symbol.querySelector('g path')?.getAttribute('fill')).toBe('url(#paint)');
  },
);

it('keeps each instance in its own color with its original transform and offsets', () => {
  const svg = fixture(`
    <defs><path id="part.1" d="M0 0h5v5z"/></defs>
    <use xlink:href="#part.1" x="5" y="1" transform="scale(2)" fill="red"/>
    <use xlink:href="#part.1" x="19" y="4" transform="rotate(30)" fill="blue"/>`);
  const { symbols } = parseSvg(batch, svg, 'color');

  expect(symbols).toHaveLength(2);

  for (const symbol of symbols) {
    expect(symbol.querySelectorAll('path')).toHaveLength(1);
    expect(symbol.querySelectorAll('use')).toHaveLength(1);

    const use = symbol.querySelector('use')!;

    expect(use.getAttributeNS(NS.XLINK, 'href')).toBe('#part.1');

    const red = use.getAttribute('fill') === 'red';

    expect(use.getAttribute('x')).toBe(red ? '5' : '19');
    expect(use.getAttribute('y')).toBe(red ? '1' : '4');
    expect(use.getAttribute('transform')).toBe(red ? 'scale(2)' : 'rotate(30)');
    expect(symbol.querySelector('g[data-color]')?.getAttribute('data-color')).toBe(use.getAttribute('fill'));
  }
});

it('keeps a reference to a visible sibling private to its own color', () => {
  const svg = fixture('<circle id="part" cx="3" cy="3" r="3"/><use xlink:href="#part" x="40" fill="red"/>');
  const { symbols } = parseSvg(batch, svg, 'color');
  const instance = symbols.find((symbol) => symbol.querySelector('use'))!;
  const href = instance.querySelector('use')!.getAttributeNS(NS.XLINK, 'href');

  expect(instance.querySelector('g circle')).toBeNull();
  expect(href).toBe(`#${instance.querySelector('defs > circle')!.id}`);
});

it.each(['layer', 'nolayer', 'image-trace', 'color'])('leaves %s definitions-only documents empty', (type) => {
  const svg = fixture('<!--metadata--><defs><path id="unused" d="M0 0L10 10"/></defs><title>empty</title>');

  expect(parseSvg(batch, svg, type).symbols).toHaveLength(0);
  expect(makeSymbol).not.toHaveBeenCalled();
});

it('partitions a flat trace once, retaining the first color order and the path order within each color', () => {
  const svg = fixture('<path id="a" stroke="red"/><path id="b" fill="blue"/><path id="c" stroke="red"/>');
  const original = svg.querySelector('#a');
  const { symbols } = parseSvg(batch, svg, 'color');

  expect(symbols.map((symbol) => symbol.querySelector('g[data-color]')?.getAttribute('data-color'))).toEqual([
    'red',
    'blue',
  ]);
  expect(symbols.map((symbol) => Array.from(symbol.querySelectorAll('path'), (path) => path.id))).toEqual([
    ['a', 'c'],
    ['b'],
  ]);
  expect(symbols[0].querySelector('#a')).toBe(original);
});

it('splits each color at membership boundaries, including loose artwork and nested groups', () => {
  const svg = fixture(`
    <path id="loose" fill="red"/>
    <path id="a" fill="red"/><path id="b" fill="blue"/><path id="c" fill="red"/>
    <path id="nested" fill="red"/><path id="d" fill="red"/>
    <path id="other" fill="red"/><path id="tail" fill="red"/>`);
  const groups = new WeakMap<Element, string[]>();
  const original = svg.querySelector('#c');

  for (const path of svg.querySelectorAll('#a, #b, #c, #d')) groups.set(path, ['outer']);
  groups.set(svg.querySelector('#nested')!, ['outer', 'inner']);
  groups.set(svg.querySelector('#other')!, ['sibling']);

  const { symbolGroups, symbols } = parseSvg(batch, svg, 'color', groups);

  expect(symbols.map((symbol) => Array.from(symbol.querySelectorAll('path'), (path) => path.id))).toEqual([
    ['loose'],
    ['a', 'c'],
    ['nested'],
    ['d'],
    ['other'],
    ['tail'],
    ['b'],
  ]);
  expect(symbols.map((symbol) => symbolGroups?.get(symbol))).toEqual([
    undefined,
    ['outer'],
    ['outer', 'inner'],
    ['outer'],
    ['sibling'],
    undefined,
    ['outer'],
  ]);
  expect(symbols[1].querySelector('#c')).toBe(original);
});

it('retains only each run’s own presentation ancestors and transitive clip definitions', () => {
  const svg = fixture(`
    <defs>
      <clipPath id="cut" clip-path="url(#bounds)"><path d="M1 1h1v1z"/></clipPath>
      <clipPath id="bounds"><rect width="5" height="5"/></clipPath>
      <mask id="shade"><path d="M1 1h3v2z"/></mask>
    </defs>
    <g transform="scale(3)" clip-path="url(#cut)">
      <g mask="url(#shade)"><path id="a"/><path id="b"/></g>
      <path id="c"/>
    </g><path id="loose"/>`);
  const groups = new WeakMap<Element, string[]>();

  for (const path of svg.querySelectorAll('#a, #b')) groups.set(path, ['outer']);
  groups.set(svg.querySelector('#c')!, ['other']);

  const { symbols } = parseSvg(batch, svg, 'color', groups);
  const [masked, clipped, loose] = symbols;

  expect(masked.querySelectorAll('g[transform="scale(3)"] > g[mask="url(#shade)"] > path')).toHaveLength(2);
  expect(masked.querySelectorAll('g[mask]')).toHaveLength(1);
  expect(masked.querySelector('defs > mask')).not.toBeNull();
  expect(clipped.querySelector('g[clip-path="url(#cut)"] > #c')).not.toBeNull();
  expect(clipped.querySelectorAll('defs > clipPath')).toHaveLength(2);
  expect(clipped.querySelector('mask')).toBeNull();
  expect(loose.querySelector('g[clip-path], defs > *')).toBeNull();
});

it.each(['color', 'image-trace', 'layer', 'nolayer'])('ignores file-supplied group IDs in %s mode', (mode) => {
  const svg = fixture('<path id="a" data-group-ids="fake" data-source-groups="1"/><path id="b"/>');
  const groups = new WeakMap<Element, string[]>([[svg.querySelector('#a')!, ['outer']]]);
  const { symbolGroups, symbols } = parseSvg(batch, svg, mode, mode === 'color' ? undefined : groups);

  expect(symbols).toHaveLength(1);
  expect(symbolGroups).toBeUndefined();
});
