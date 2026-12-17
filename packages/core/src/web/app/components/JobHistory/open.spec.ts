import { getOpenDashboard, getOpenDashboardMachine, openJobHistory, setOpenDashboard } from './open';

const mockShowJobHistory = jest.fn();

jest.mock('./show', () => ({ showJobHistory: (...args: unknown[]) => mockShowJobHistory(...args) }));

const benchB = { name: 'Bench B', serial: 'FAKESERIAL01', uuid: 'fake-uuid-01' };
const labBeamo = { name: 'Lab beamo', serial: '', uuid: 'fake-uuid-02' };

describe('job history entry points', () => {
  const showHistory = jest.fn();
  const showRun = jest.fn();
  let clear: () => void = () => {};

  beforeEach(() => {
    jest.clearAllMocks();
    clear();
  });

  test('one machine’s history, with its Dashboard open, is that Dashboard’s History tab', async () => {
    clear = setOpenDashboard({ key: 'FAKESERIAL01', showHistory, showRun });

    await openJobHistory({ machine: benchB });
    expect(showHistory).toHaveBeenCalledTimes(1);
    expect(mockShowJobHistory).not.toHaveBeenCalled();
  });

  test('opening the queue after upload bypasses the local Dashboard history tab', async () => {
    clear = setOpenDashboard({ key: 'FAKESERIAL01', showHistory, showRun });

    await openJobHistory({ machine: benchB, tab: 'queue' });
    expect(mockShowJobHistory).toHaveBeenCalledWith({ machine: benchB, tab: 'queue' });
    expect(showHistory).not.toHaveBeenCalled();
  });

  test('all machines, another machine or no Dashboard go on to the Work Manager', async () => {
    await openJobHistory({ machine: benchB });
    clear = setOpenDashboard({ key: 'FAKESERIAL01', showHistory, showRun });
    await openJobHistory();
    await openJobHistory({ machine: labBeamo });
    expect(mockShowJobHistory.mock.calls).toEqual([[{ machine: benchB }], [{}], [{ machine: labBeamo }]]);
    expect(showHistory).not.toHaveBeenCalled();
  });

  test('a closing Dashboard only clears itself, never the one that replaced it', () => {
    const clearFirst = setOpenDashboard({ key: 'first', showHistory, showRun });

    clear = setOpenDashboard({ key: 'second', showHistory, showRun });
    clearFirst();
    expect(getOpenDashboardMachine()).toBe('second');
    clear();
    expect(getOpenDashboard()).toBeNull();
  });
});
