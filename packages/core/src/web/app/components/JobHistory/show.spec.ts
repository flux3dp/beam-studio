const mockAddDialogComponent = jest.fn();
const mockIsIdExist = jest.fn();
const mockPopDialogById = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAddDialogComponent(...args),
  isIdExist: (id: string) => mockIsIdExist(id),
  popDialogById: (id: string) => mockPopDialogById(id),
}));

const mockShowMonitor = jest.fn();

jest.mock('@core/app/actions/monitor-controller', () => ({
  showMonitor: (...args: unknown[]) => mockShowMonitor(...args),
}));

jest.mock('./JobHistoryDialog', () => () => null);
jest.mock('./JobHistoryPanel', () => ({ HISTORY_HEADING_ID: 'job-history-heading' }));

jest.mock('./ResendPreview', () => () => null);

import { Mode } from '@core/app/constants/monitor-constants';

import { setOpenDashboard } from './open';
import { showJobHistory, showResendLastJob, showResendPreview } from './show';

const benchB = { model: 'fbb2', name: 'Bench B', serial: 'FAKESERIAL01', uuid: 'fake-uuid-01' } as any;
const record = { machine: benchB } as any;

const lastPreviewProps = () => mockAddDialogComponent.mock.calls.at(-1)[1].props;

const mockShowHistory = jest.fn();
const mockShowRun = jest.fn();
let clearDashboard: () => void = () => {};
const openDashboardOf = (key: string) => {
  clearDashboard = setOpenDashboard({ key, showHistory: mockShowHistory, showRun: mockShowRun });
};

describe('job history dialogs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearDashboard();
    mockIsIdExist.mockReturnValue(false);
  });

  test('Resend last job… opens the preview of the last dispatch to that machine', () => {
    showResendLastJob(benchB);

    expect(mockAddDialogComponent).toHaveBeenCalledWith('job-history-resend', expect.anything());
    expect(lastPreviewProps()).toMatchObject({ lastOf: { key: 'FAKESERIAL01', name: 'Bench B' }, onBack: undefined });
  });

  test('from the top bar, the started run opens in its machine’s Dashboard', async () => {
    showResendPreview({ recordId: 'H-1' });
    lastPreviewProps().onBeforeStart(record);
    expect(mockPopDialogById).not.toHaveBeenCalledWith('monitor');

    await lastPreviewProps().onStarted(benchB);
    expect(mockPopDialogById).toHaveBeenCalledWith('job-history-resend');
    expect(mockPopDialogById).toHaveBeenCalledWith('job-history');
    expect(mockShowMonitor).toHaveBeenCalledWith(benchB, Mode.WORKING);
  });

  test('from its own Dashboard (History tab or header), the run shows on its Job tab: no second Dashboard', async () => {
    openDashboardOf('FAKESERIAL01');
    mockIsIdExist.mockImplementation((id: string) => id === 'monitor');
    showResendPreview({ fromHistory: true, recordId: 'H-1' });
    lastPreviewProps().onBeforeStart(record);

    await lastPreviewProps().onStarted(benchB);
    expect(mockPopDialogById).not.toHaveBeenCalledWith('monitor');
    expect(mockShowMonitor).not.toHaveBeenCalled();
    expect(mockShowRun).toHaveBeenCalledTimes(1);
    expect(typeof lastPreviewProps().onBack).toBe('function');
  });

  test('a Dashboard of another machine is closed before Start points the connection elsewhere', () => {
    openDashboardOf('FAKESERIAL02');
    mockIsIdExist.mockImplementation((id: string) => id === 'monitor');
    showResendPreview({ recordId: 'H-1' });
    lastPreviewProps().onBeforeStart(record);

    expect(mockPopDialogById).toHaveBeenCalledWith('monitor');
  });

  test('a run on another machine opens that machine’s Dashboard, never another’s Job tab', async () => {
    openDashboardOf('FAKESERIAL02');
    mockIsIdExist.mockImplementation((id: string) => id === 'monitor');
    showResendPreview({ fromHistory: true, recordId: 'H-1' });

    await lastPreviewProps().onStarted(benchB);
    expect(mockShowRun).not.toHaveBeenCalled();
    expect(mockShowMonitor).toHaveBeenCalledWith(benchB, Mode.WORKING);
  });

  test('an open Work Manager is focused, never opened twice', () => {
    const heading = document.createElement('h2');

    heading.id = 'job-history-heading';
    heading.tabIndex = -1;
    document.body.appendChild(heading);
    mockIsIdExist.mockImplementation((id: string) => id === 'job-history');

    showJobHistory();
    expect(mockAddDialogComponent).not.toHaveBeenCalled();
    expect(heading).toHaveFocus();

    mockIsIdExist.mockReturnValue(false);
    showJobHistory({ machine: benchB });
    expect(mockAddDialogComponent).toHaveBeenCalledWith('job-history', expect.anything());
    expect(mockAddDialogComponent.mock.calls[0][1].props.initialMachine).toEqual({
      key: 'FAKESERIAL01',
      name: 'Bench B',
    });
    heading.remove();
  });
});
