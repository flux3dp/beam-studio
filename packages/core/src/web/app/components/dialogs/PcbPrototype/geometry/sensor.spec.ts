import { parseBoard } from '../reader';
import sensor from '../sensor.json';

import { computeGeometry, ringOnLayer, ringWidth } from './index';

describe('Sensor drill registration', () => {
  const { layers } = parseBoard(sensor);
  const holes = layers.flatMap((layer) => layer.holes).filter(({ diameter }) => diameter === 0.8);
  const settings = { expansion: 0, gap: 0.35, mode: 'clear' as const, zones: [] };

  it.each(['top', 'bottom'] as const)('checks connected and isolated pads on %s', (side) => {
    const layer = layers.find(({ role }) => role === side)!;
    const { copper, issues } = computeGeometry(layers, side, settings);
    const widths = (dx: number) => holes.map((hole) => ringOnLayer(layer, copper, { ...hole, x: hole.x + dx }));

    expect(issues).toEqual([]);
    expect(holes).toHaveLength(8);
    expect(Math.min(...widths(0))).toBe(0.5);
    expect(Math.min(...widths(0.4))).toBe(0.1);
    expect(Math.min(...widths(0.41))).toBe(0.09);
    expect(widths(1.5).every((width) => width < 0)).toBe(true);
  });

  it('does not restore a pad edge erased by a later clear', () => {
    const layer = layers.find(({ role }) => role === 'top')!;
    const hole = holes.find(({ x, y }) => x === 32 && y === 10)!;
    const clear = {
      clear: true,
      polygons: [
        [
          { x: 32.5, y: 9 },
          { x: 33, y: 9 },
          { x: 33, y: 11 },
          { x: 32.5, y: 11 },
        ],
      ],
    };
    const etched = { ...layer, primitives: [...layer.primitives, clear] };
    const { copper } = computeGeometry(
      layers.map((l) => (l === layer ? etched : l)),
      'top',
      settings,
    );

    expect(ringOnLayer(etched, copper, hole)).toBe(0.1);
    expect(ringOnLayer(etched, copper, hole)).toBe(ringWidth(copper, hole));
  });
});
