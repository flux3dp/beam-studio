import { getOpenDashboard, getOpenDashboardMachine, openJobHistory, setOpenDashboard } from './open';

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
  });

  test('all machines, another machine or no Dashboard go on to the Work Manager', async () => {
    // the Work Manager loads on first use, through a dynamic import that Jest cannot run here
    const ignoreLoad = () => {};

    await openJobHistory({ machine: benchB }).catch(ignoreLoad);
    clear = setOpenDashboard({ key: 'FAKESERIAL01', showHistory, showRun });
    await openJobHistory().catch(ignoreLoad);
    await openJobHistory({ machine: labBeamo }).catch(ignoreLoad);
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
