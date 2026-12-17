import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { type Engine, loadEngine } from '@core/helpers/swiftray-editor/engine';

import { renderStamp } from './raster';
import { useStampMakerPanelStore } from './store';

let engine: Engine;
const options = useStampMakerPanelStore.getState().initial;
const source = {
  mm: { height: 1.9, width: 1.7 },
  pixels: { height: 13, width: 21 },
  rgba: Uint8ClampedArray.from({ length: 13 * 21 * 4 }, (_, i) => (i * 73 + i * i * 37 + Math.floor(i / 9)) % 256),
};

beforeAll(async () => {
  const bytes = readFileSync(resolve(__dirname, '../../../assets/assets/swiftray-editor/swiftray-editor.wasm'));

  engine = await loadEngine(Uint8Array.from(bytes).buffer);
});

it.each(['linear', 'broad', 'steep'] as const)('matches the JS %s bevel, proof and physical size', (profile) => {
  const stampBevel = jest.fn(engine.stampBevel);

  for (const bevelRadius of [0.012, 0.37, 1.3]) {
    for (const widening of [-0.09, 0, 0.2]) {
      for (const binary of [true, false]) {
        const settings = {
          ...options,
          bevelRadius,
          binary,
          horizontalFlip: binary,
          margin: 0.1,
          paddingInk: !binary,
          paddingWidth: 0.25,
          profile,
          widening,
        };
        const result = renderStamp(source, settings, { ...engine, stampBevel });

        expect(result).toEqual(renderStamp(source, settings));
      }
    }
  }

  expect(stampBevel).toHaveBeenCalled();
  expect(stampBevel.mock.results.every(({ value }) => value === 0)).toBe(true);
});

it('keeps JS input intact on allocation failure or a trap during beveling', () => {
  const expected = renderStamp(source, options);
  const trap = jest.fn(() => {
    throw new Error('trap');
  });

  expect(renderStamp(source, options, { ...engine, stampInput: () => 0 })).toEqual(expected);
  expect(renderStamp(source, options, { ...engine, stampBevel: trap })).toEqual(expected);
  expect(trap).toHaveBeenCalledTimes(1);
  renderStamp(source, { ...options, bevelRadius: 0 }, { ...engine, stampBevel: trap });
  expect(trap).toHaveBeenCalledTimes(1);
});
