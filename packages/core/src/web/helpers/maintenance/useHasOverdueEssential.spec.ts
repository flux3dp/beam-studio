import { renderHook } from '@testing-library/react';

const mockGetScheduleForModel = jest.fn();

jest.mock('@core/app/constants/maintenance', () => ({
  getScheduleForModel: (...args: unknown[]) => mockGetScheduleForModel(...args),
}));

const mockEssentialCounts = jest.fn();

jest.mock('./essentialCounts', () => ({
  essentialCounts: (...args: unknown[]) => mockEssentialCounts(...args),
}));

import { setStorage } from '@mocks/@core/app/stores/storageStore';

import { useHasOverdueEssential } from './useHasOverdueEssential';

const device = { model: 'fbm1', serial: 'S1', uuid: 'uuid-1' } as any;
const schedule = { tasks: [] };

describe('useHasOverdueEssential', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetScheduleForModel.mockReturnValue(schedule);
    setStorage('maintenance-records', { S1: { machineKey: 'S1', primaryMaterial: 'acrylic' } } as any);
  });

  test('true when an essential task of the machine is overdue', () => {
    mockEssentialCounts.mockReturnValue({ overdue: 1 });

    const { result } = renderHook(() => useHasOverdueEssential(device));

    expect(result.current).toBe(true);
    // the machine's own record, by serial, with its own material
    expect(mockEssentialCounts).toHaveBeenCalledWith(
      schedule,
      { machineKey: 'S1', primaryMaterial: 'acrylic' },
      'acrylic',
    );
  });

  test('false when nothing essential is overdue', () => {
    mockEssentialCounts.mockReturnValue({ overdue: 0 });

    const { result } = renderHook(() => useHasOverdueEssential(device));

    expect(result.current).toBe(false);
  });

  test('false without a machine or without a schedule for its model', () => {
    mockEssentialCounts.mockReturnValue({ overdue: 3 });

    expect(renderHook(() => useHasOverdueEssential(null)).result.current).toBe(false);

    mockGetScheduleForModel.mockReturnValue(undefined);
    expect(renderHook(() => useHasOverdueEssential(device)).result.current).toBe(false);
    expect(mockEssentialCounts).not.toHaveBeenCalled();
  });

  test('follows the stored records', () => {
    mockEssentialCounts.mockImplementation((_, record) => ({ overdue: record?.overdue ? 1 : 0 }));

    const { rerender, result } = renderHook(() => useHasOverdueEssential(device));

    expect(result.current).toBe(false);

    setStorage('maintenance-records', { S1: { machineKey: 'S1', overdue: true } } as any);
    rerender();
    expect(result.current).toBe(true);
  });
});
