import { setCurveEngravingState } from '@core/app/stores/curveEngravingStore';

import { localPathOptions } from './localPathOptions';

const mockDocument = jest.fn();
const mockPrefs = jest.fn();

jest.mock('@core/app/actions/beambox/constant', () => ({ galvoModels: new Set(['fpm1', 'fbg1']) }));
jest.mock('@core/app/constants/addOn', () => ({
  getAddOnInfo: () => ({ autoFeeder: true, jobOrigin: true, rotary: true }),
}));
jest.mock('@core/app/constants/workarea-constants', () => ({
  getWorkarea: () => ({ minSpeed: 0.5, vectorSpeedLimit: 20 }),
}));
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: { getState: () => mockDocument() } }));
jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => mockPrefs() },
}));
jest.mock('@core/helpers/is-dev', () => () => false);
jest.mock('@core/implementations/storage', () => ({ get: () => '0.2' }));

beforeEach(() => {
  mockDocument.mockReturnValue({});
  mockPrefs.mockReturnValue({ engrave_dpi: 'high', vector_speed_constraint: true });
});

it('uses the same model limit, resolution, travel rate and loop compensation for a flat job', () => {
  expect(localPathOptions('fbb1b')).toEqual({
    compensateInk: true,
    customBacklash: false,
    defaultDpi: 'high',
    loopMm: 0.2,
    minSpeed: 0.5,
    model: 'fbb1b',
    oneWayPrint: true,
    shrink: false,
    speedLimit: 20,
    travel: 125,
  });
  mockPrefs.mockReturnValue({ vector_speed_constraint: false });
  expect(localPathOptions('fbb1b').speedLimit).toBeUndefined();
});

it.each(['rotary_mode', 'auto-feeder', 'enable-job-origin', 'borderless', 'enable-diode', 'pass-through'])(
  'defers a %s setup to the full job',
  (flag) => {
    mockDocument.mockReturnValue({ [flag]: true });
    expect(() => localPathOptions('fbm1')).toThrow('Requires machine coordinates');
  },
);

it('defers Promark to G-code', () => {
  expect(() => localPathOptions('fpm1')).toThrow('Requires machine coordinates');
  expect(() => localPathOptions('fbg1')).toThrow('Requires machine coordinates');
});

it('defers measured curves until the surface has been cleared', () => {
  setCurveEngravingState({ hasData: true, maxAngle: 22 });
  expect(() => localPathOptions('fbb2')).toThrow('Requires machine coordinates');
  setCurveEngravingState({ hasData: false, maxAngle: 0 });
  expect(localPathOptions('fbb2').model).toBe('fbb2');
});
