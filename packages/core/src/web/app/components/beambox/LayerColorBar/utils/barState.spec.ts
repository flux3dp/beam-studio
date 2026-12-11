import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { layerColorPalette, layerPaletteColors } from '@core/app/constants/layerColorPalette';
import type { Layer } from '@core/app/svgedit/layer/layer';

// the central mock is a stub; this reads the same attributes the real getData does
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (group: Element, key: string) => {
    if (key === 'color') return group.getAttribute('data-color') || '#333333';

    if (key === 'fullcolor') return group.getAttribute('data-fullcolor') === '1';

    // LayerModule.LASER_UNIVERSAL
    return Number(group.getAttribute('data-module') || 15);
  },
}));

import type { BarLayer } from './barState';
import { buildSwatches, getBarLayers, isBarLayer, resolveTarget } from './barState';

const makeLayer = (
  name: string,
  attrs: { color?: string; display?: string; fullcolor?: boolean; lock?: boolean; module?: number },
): Layer => {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  if (attrs.color) group.setAttribute('data-color', attrs.color);

  if (attrs.module !== undefined) group.setAttribute('data-module', String(attrs.module));

  if (attrs.fullcolor) group.setAttribute('data-fullcolor', '1');

  if (attrs.lock) group.setAttribute('data-lock', 'true');

  if (attrs.display) group.setAttribute('display', attrs.display);

  return {
    getGroup: () => group,
    getName: () => name,
    isVisible: () => group.getAttribute('display') !== 'none',
  } as unknown as Layer;
};
const barLayer = (name: string, color: string, rest: Partial<BarLayer> = {}): BarLayer => ({
  color,
  locked: false,
  name,
  visible: true,
  ...rest,
});

describe('getBarLayers', () => {
  test('keeps laser layers, bottom to top, with normalised colour, lock and visibility', () => {
    const layers = [
      makeLayer('Layer 1', { color: '#333333', module: LayerModule.LASER_UNIVERSAL }),
      makeLayer('Diode', { color: '#b53031', lock: true, module: LayerModule.LASER_20W_DIODE }),
      makeLayer('Hidden', { color: '#abc', display: 'none', module: LayerModule.LASER_1064 }),
      // a layer saved without a module is a laser layer
      makeLayer('Old', { color: '#3F51B5' }),
    ];

    expect(getBarLayers(layers)).toEqual([
      { color: '#333333', locked: false, name: 'Layer 1', visible: true },
      { color: '#B53031', locked: true, name: 'Diode', visible: true },
      { color: '#AABBCC', locked: false, name: 'Hidden', visible: false },
      { color: '#3F51B5', locked: false, name: 'Old', visible: true },
    ]);
  });

  test('leaves printing, UV-ink and full-colour layers out', () => {
    const layers = [
      makeLayer('Print', { color: '#B53031', fullcolor: true, module: LayerModule.PRINTER }),
      makeLayer('4C', { color: '#B53031', module: LayerModule.PRINTER_4C }),
      makeLayer('White ink', { color: '#B53031', module: LayerModule.UV_WHITE_INK }),
      makeLayer('Varnish', { color: '#B53031', module: LayerModule.UV_VARNISH }),
      makeLayer('UV print', { color: '#B53031', module: LayerModule.UV_PRINT }),
      makeLayer('Full colour laser', { color: '#B53031', fullcolor: true, module: LayerModule.LASER_UNIVERSAL }),
    ];

    expect(getBarLayers(layers)).toEqual([]);
  });
});

describe('isBarLayer', () => {
  test('a laser layer that is not full colour', () => {
    expect(isBarLayer(makeLayer('Laser', { module: LayerModule.LASER_UNIVERSAL }).getGroup())).toBe(true);
    expect(isBarLayer(makeLayer('Saved without a module', {}).getGroup())).toBe(true);
    expect(isBarLayer(makeLayer('Print', { fullcolor: true, module: LayerModule.PRINTER }).getGroup())).toBe(false);
    expect(isBarLayer(makeLayer('UV', { module: LayerModule.UV_PRINT }).getGroup())).toBe(false);
    expect(isBarLayer(makeLayer('Full', { fullcolor: true, module: LayerModule.LASER_UNIVERSAL }).getGroup())).toBe(
      false,
    );
  });
});

describe('resolveTarget', () => {
  test('no layer of that colour: a new layer', () => {
    expect(resolveTarget('#B53031', [barLayer('Layer 1', '#333333')], 'Layer 1')).toEqual({ type: 'new' });
  });

  test('several layers share the colour: the current one wins, else the top-most', () => {
    const layers = [barLayer('A', '#B53031'), barLayer('B', '#B53031'), barLayer('C', '#333333')];

    expect(resolveTarget('#B53031', layers, 'A')).toEqual({ name: 'A', type: 'layer' });
    expect(resolveTarget('#B53031', layers, 'C')).toEqual({ name: 'B', type: 'layer' });
    expect(resolveTarget('#B53031', layers, null)).toEqual({ name: 'B', type: 'layer' });
  });

  test('locked and hidden layers are passed over while a usable one exists, even the current one', () => {
    const layers = [
      barLayer('Usable', '#B53031'),
      barLayer('Locked', '#B53031', { locked: true }),
      barLayer('Hidden', '#B53031', { visible: false }),
    ];

    expect(resolveTarget('#B53031', layers, 'Locked')).toEqual({ name: 'Usable', type: 'layer' });
  });

  test('only locked or hidden layers: blocked, current first, else top-most', () => {
    const layers = [barLayer('Locked', '#B53031', { locked: true }), barLayer('Hidden', '#B53031', { visible: false })];

    expect(resolveTarget('#B53031', layers, 'Locked')).toEqual({ name: 'Locked', type: 'blocked' });
    expect(resolveTarget('#B53031', layers, null)).toEqual({ name: 'Hidden', type: 'blocked' });
  });
});

describe('buildSwatches', () => {
  test('an empty document: the palette in order, black in use and current', () => {
    const { palette, pill } = buildSwatches([barLayer('Layer 1', '#333333')], 'Layer 1');

    expect(palette.map(({ color }) => color)).toEqual(layerPaletteColors);
    expect(pill.every(({ number }) => number !== null)).toBe(true);
    expect(palette[0]).toEqual({
      color: '#333333',
      current: true,
      key: 'black',
      layers: ['Layer 1'],
      number: 1,
      target: { name: 'Layer 1', type: 'layer' },
    });
    expect(palette[1]).toEqual({
      color: '#3168EB',
      current: false,
      key: 'blue',
      layers: [],
      number: 2,
      target: { type: 'new' },
    });
    expect(palette.map(({ number }) => number)).toEqual(Array.from({ length: 20 }, (_, index) => index + 1));
    expect(palette.filter(({ layers }) => layers.length)).toHaveLength(1);
  });

  test('lists the layers of a colour bottom to top and marks the colour of the current layer', () => {
    const { palette } = buildSwatches(
      [barLayer('Cut', '#B53031'), barLayer('Engrave', '#333333'), barLayer('Cut 2', '#B53031')],
      'Cut 2',
    );
    const red = palette.find(({ key }) => key === 'red')!;

    expect(red.layers).toEqual(['Cut', 'Cut 2']);
    expect(red.current).toBe(true);
    expect(red.target).toEqual({ name: 'Cut 2', type: 'layer' });
    expect(palette.find(({ key }) => key === 'black')!.current).toBe(false);
  });

  test('colours outside the palette follow as extra swatches, once each, in layer order', () => {
    const { palette, pill } = buildSwatches(
      [
        barLayer('#FF0000', '#FF0000'),
        barLayer('Layer 1', '#333333'),
        barLayer('Old default', '#3F51B5', { locked: true }),
        barLayer('Red again', '#FF0000'),
      ],
      'Red again',
    );

    expect(palette).toHaveLength(20);
    expect(pill.filter(({ number }) => number === null)).toEqual([
      {
        color: '#FF0000',
        current: true,
        key: null,
        layers: ['#FF0000', 'Red again'],
        number: null,
        target: { name: 'Red again', type: 'layer' },
      },
      {
        color: '#3F51B5',
        current: false,
        key: null,
        layers: ['Old default'],
        number: null,
        target: { name: 'Old default', type: 'blocked' },
      },
    ]);
  });

  test.each(['hex', 'legacyHex'] as const)('numbers all twenty document colours from %s', (field) => {
    const layers = layerColorPalette.map((entry, index) => barLayer(`Layer ${index + 1}`, entry[field]));
    const { palette, pill } = buildSwatches(layers, 'Layer 20');

    expect(pill.map(({ color, number }) => [color, number])).toEqual(
      layers.map(({ color }, index) => [color, index + 1]),
    );
    expect(palette.every(({ layers: names }) => names.length === 1)).toBe(true);
    expect(palette.filter(({ current }) => current).map(({ key }) => key)).toEqual(['teal']);
  });

  test('both paints of a slot stay individually selectable and share a single list entry', () => {
    const layers = [barLayer('Old', '#215CB6'), barLayer('New', '#3168EB')];
    const { palette, pill } = buildSwatches(layers, 'Old');

    expect(pill.map(({ color, current, number }) => [color, current, number])).toEqual([
      ['#215CB6', true, 2],
      ['#3168EB', false, 2],
    ]);
    expect(palette[1]).toMatchObject({ current: true, layers: ['Old', 'New'], number: 2 });
    expect(resolveTarget('#3168EB', layers, 'Old')).toEqual({ name: 'Old', type: 'layer' });
    expect(resolveTarget('#3168EB', layers, 'Old', 'paint')).toEqual({ name: 'New', type: 'layer' });
    layers[0].locked = true;
    expect(resolveTarget('#3168EB', layers, 'Old')).toEqual({ name: 'New', type: 'layer' });
  });
});

describe('pill swatches', () => {
  const pill = (layers: BarLayer[], current: string) =>
    buildSwatches(layers, current).pill.map(({ color, current: isCurrent, number }) => ({
      color,
      current: isCurrent,
      number,
    }));

  test('a new document: black 1 only, the default layer', () => {
    expect(pill([barLayer('Layer 1', '#333333')], 'Layer 1')).toEqual([{ color: '#333333', current: true, number: 1 }]);
  });

  test('only the colours in use, in palette order whatever the layer order, then the colours outside the palette', () => {
    expect(
      pill(
        [
          barLayer('Imported', '#FF6600'),
          barLayer('Cut', '#B53031'),
          barLayer('Engrave', '#333333'),
          barLayer('Teal', '#267D81'),
          barLayer('Cut 2', '#B53031'),
        ],
        'Cut 2',
      ),
    ).toEqual([
      { color: '#333333', current: false, number: 1 },
      { color: '#B53031', current: true, number: 3 },
      { color: '#267D81', current: false, number: 20 },
      { color: '#FF6600', current: false, number: null },
    ]);
  });

  test('black leaves the pill when no layer has it any more', () => {
    expect(pill([barLayer('Layer 2', '#B53031')], 'Layer 2')).toEqual([{ color: '#B53031', current: true, number: 3 }]);
  });

  test('no laser layer at all (printing layers only): black 1 stays as the way to a new laser layer', () => {
    expect(pill([], 'Print')).toEqual([{ color: '#333333', current: false, number: 1 }]);
  });
});
