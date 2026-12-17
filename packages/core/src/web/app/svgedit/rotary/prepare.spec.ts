import { RotaryType } from '@core/app/constants/addOn';
import { useDocumentStore } from '@core/app/stores/documentStore';
import i18n from '@core/helpers/i18n';

import { measureArtwork } from './bounds';
import { defaults } from './geometry';
import { applyRotary } from './job';
import { prepareRotaryJob } from './prepare';
import { defaultRing } from './ring';

jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: { getState: jest.fn() } }));
jest.mock('@core/app/svgedit/workarea', () => ({ height: 3000, minY: 0, width: 4300 }));
jest.mock('./bounds', () => ({ measureArtwork: jest.fn(() => ({ height: 30, width: 40, x: 200, y: 300 })) }));
jest.mock('./job', () => ({ applyRotary: jest.fn() }));

const setup = (object: typeof defaults) => {
  jest.mocked(useDocumentStore.getState).mockReturnValue({
    'rotary-chuck-obj-d': 80,
    'rotary-object': object,
    'rotary-type': RotaryType.Chuck,
    rotary_mode: true,
    workarea: 'ado1',
  } as ReturnType<typeof useDocumentStore.getState>);

  return prepareRotaryJob();
};

beforeEach(() => {
  jest.clearAllMocks();
});

test('preview placement alone does not activate the output conversion', () => {
  expect(setup({ ...defaults, offsetX: 5 })).toBeUndefined();
  expect(setup({ ...defaults, autoWarp: false, offsetX: 5, shape: 'cone' })).toBeUndefined();
  expect(setup({ ...defaults, offsetX: 5, shape: 'sphere', sphereWarp: false })).toBeUndefined();
  expect(measureArtwork).not.toHaveBeenCalled();
  expect(setup({ ...defaults, ring: { ...defaultRing, offsetX: 6, surface: 'outer' }, shape: 'ring' })).toBeUndefined();
});

it.each(['cone', 'sphere', 'ring'] as const)(
  'uses centred %s geometry even when the preview extends past an edge',
  async (shape) => {
    const object = { ...defaults, offsetX: 100, ring: { ...defaultRing, offsetX: 8 }, shape };
    const run = setup(object)!;

    await run(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    expect(jest.mocked(applyRotary).mock.calls[0][1]).toMatchObject({ offsetX: 0, shape });
    expect(object.offsetX).toBe(100);
    expect(object.ring.offsetX).toBe(8);
  },
);

test('a preview shift toward the high opening cannot bypass the centred rim check', async () => {
  const ring = { ...defaultRing, offsetX: -1, tilt: 14 };
  const run = setup({ ...defaults, ring, shape: 'ring' })!;

  await expect(run(document.createElementNS('http://www.w3.org/2000/svg', 'svg'))).rejects.toThrow(
    i18n.lang.rotary_object.ring_blocked,
  );
  expect(applyRotary).not.toHaveBeenCalled();
});

test('rejects a back-facing cone and uncompensated inner art exceeding the band before conversion', async () => {
  const scene = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const cone = setup({ ...defaults, autoWarp: false, coneTilt: -30, length: 5, rightDiameter: 10, shape: 'cone' })!;
  const ring = setup({ ...defaults, ring: { ...defaultRing, tilt: 60, warp: false }, shape: 'ring' })!;

  await expect(cone(scene)).rejects.toThrow(i18n.lang.rotary_object.cone_invalid);
  await expect(ring(scene)).rejects.toThrow(i18n.lang.rotary_object.ring_outside);
  expect(applyRotary).not.toHaveBeenCalled();
});
