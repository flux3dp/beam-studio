const mockCheckFpm1 = jest.fn();

jest.mock('@core/helpers/checkFeature', () => ({ checkFpm1: () => mockCheckFpm1() }));

import { getApplicableTasks } from './applicability';

describe('getApplicableTasks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckFpm1.mockReturnValue(true);
  });

  test.each(['fbm1', 'fbm2', 'fbb1b', 'fbb1p', 'fbb2', 'fhexa1', 'fhx2rf', 'ado1'])(
    '%s has all three rows',
    (model) => {
      expect(getApplicableTasks(model)).toEqual(['camera-basic', 'test-engraving', 'maintenance-review']);
    },
  );

  test('Promark only where the platform supports it', () => {
    expect(getApplicableTasks('fpm1')).toEqual(['camera-basic', 'test-engraving', 'maintenance-review']);

    mockCheckFpm1.mockReturnValue(false);
    // the maintenance schedule is not a platform feature
    expect(getApplicableTasks('fpm1')).toEqual(['maintenance-review']);
  });

  test('unknown and unsupported models have no rows', () => {
    expect(getApplicableTasks('fuv1')).toEqual([]);
    expect(getApplicableTasks('unknown')).toEqual([]);
    expect(getApplicableTasks(undefined)).toEqual([]);
  });
});
