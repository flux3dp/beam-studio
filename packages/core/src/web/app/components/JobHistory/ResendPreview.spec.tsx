import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { makeRecord } from '@core/helpers/job-history/__fixtures__/makeRecord';
import { createMemoryBackend } from '@core/helpers/job-history/backend';
import { deleteRecords, putRecord, setJobHistoryBackend } from '@core/helpers/job-history/repository';
import { notifyJobHistoryChanged } from '@core/helpers/job-history/sync';
import { resetJobHistorySubscription, useJobHistoryStore } from '@core/helpers/job-history/useJobHistoryStore';

const mockOnCancel = jest.fn();

jest.mock('@core/app/widgets/DraggableModal', () => ({ children, footer, onCancel, title }: any) => {
  mockOnCancel.mockImplementation(() => onCancel?.());

  return (
    <div role="dialog">
      {title}
      {children}
      {footer}
    </div>
  );
});

const mockGetAvailableDevices = jest.fn();

jest.mock('@core/helpers/device-master', () => ({ getAvailableDevices: () => mockGetAvailableDevices() }));

jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { register: () => () => {} } }));

const mockLaunchResend = jest.fn();
const mockPreflightResend = jest.fn();

jest.mock('@core/helpers/job-history/resend', () => ({
  getReplayBlock: jest.fn(),
  launchResend: (...args: unknown[]) => mockLaunchResend(...args),
  preflightResend: (...args: unknown[]) => mockPreflightResend(...args),
}));

import ResendPreview from './ResendPreview';

const benchB = {
  model: 'fbb2',
  name: 'Bench B',
  serial: 'FAKESERIAL01',
  st_id: 0,
  uuid: 'fake-uuid-01',
  version: '6.0.0',
};

describe('ResendPreview', () => {
  const onClose = jest.fn();
  const onStarted = jest.fn();
  const onBeforeStart = jest.fn();

  beforeEach(async () => {
    jest.clearAllMocks();
    resetJobHistorySubscription();
    useJobHistoryStore.setState({ loadState: 'idle', pointers: {}, records: [] });
    setJobHistoryBackend(createMemoryBackend());
    useGlobalPreferenceStore.setState({ work_manager_max_files: 30 });
    mockGetAvailableDevices.mockReturnValue([benchB]);
    mockPreflightResend.mockReturnValue(null);
  });

  afterAll(() => setJobHistoryBackend(undefined));

  const renderLast = () =>
    render(
      <ResendPreview
        lastOf={{ key: 'FAKESERIAL01', name: 'Bench B' }}
        onBeforeStart={onBeforeStart}
        onClose={onClose}
        onStarted={onStarted}
      />,
    );

  test('shows the saved job from local data, with its machine, time, estimate and layers', async () => {
    await putRecord(
      makeRecord({
        id: 'HOST-coaster',
        layers: [
          { color: '#000000', name: 'Engrave' },
          { color: '#ff0000', name: 'Outline' },
        ],
        requirements: { firmware: '6.0.0', model: 'fbb2', variableText: true },
        sentAt: Date.UTC(2026, 11, 9, 6, 5),
      }),
      { pointer: true },
    );
    renderLast();

    expect(screen.getByRole('heading', { name: 'Resend job' })).toHaveFocus();
    expect(await screen.findByText('Coaster')).toBeInTheDocument();
    expect(screen.getByText('Bench B · Beambox II')).toBeInTheDocument();
    expect(screen.getByText(/Sent Dec 9, 2026, 02:05 PM · Estimated 06:45/)).toBeInTheDocument();
    expect(screen.getByText('Engrave, Outline')).toBeInTheDocument();
    expect(screen.getByText('Same position and settings as the saved job.')).toBeInTheDocument();
    expect(screen.getByText('Check the material and clear the work area before starting.')).toBeInTheDocument();
    expect(screen.getByText('This repeats the saved variable text.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Job' })).toBeEnabled();
  });

  test('Cancel closes without touching the machine', async () => {
    await putRecord(makeRecord({ id: 'HOST-coaster' }), { pointer: true });
    renderLast();
    await screen.findByText('Coaster');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockLaunchResend).not.toHaveBeenCalled();
  });

  test('Start Job pressed twice quickly starts one launch, then hands the run to the Dashboard', async () => {
    let finish!: (value: unknown) => void;

    mockLaunchResend.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await putRecord(makeRecord({ id: 'HOST-coaster' }), { pointer: true });
    renderLast();
    await screen.findByText('Coaster');

    const start = screen.getByRole('button', { name: 'Start Job' });

    fireEvent.click(start);
    fireEvent.click(start);
    expect(mockLaunchResend).toHaveBeenCalledTimes(1);
    expect(mockLaunchResend).toHaveBeenCalledWith('HOST-coaster', { onProgress: expect.any(Function) });
    expect(onBeforeStart).toHaveBeenCalledWith(expect.objectContaining({ id: 'HOST-coaster' }));
    expect(screen.getByText('Sending')).toBeInTheDocument();

    await act(async () => finish({ device: benchB, ok: true, runId: 'HOST-new' }));
    expect(onStarted).toHaveBeenCalledWith(benchB);
  });

  test('a busy machine is named, with Retry, and Start stays off', async () => {
    mockPreflightResend.mockReturnValue({ kind: 'busy' });
    await putRecord(makeRecord({ id: 'HOST-coaster' }), { pointer: true });
    renderLast();

    expect(await screen.findByText('Bench B is busy. Try again when it is idle.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Job' })).toBeDisabled();

    mockPreflightResend.mockReturnValue(null);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start Job' })).toBeEnabled());
    expect(mockLaunchResend).not.toHaveBeenCalled();
  });

  test('an unanswered start shows Outcome unknown and needs Start again', async () => {
    mockLaunchResend.mockResolvedValue({ block: { kind: 'unknown' }, ok: false });
    await putRecord(makeRecord({ id: 'HOST-coaster' }), { pointer: true });
    renderLast();
    await screen.findByText('Coaster');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start Job' })));
    expect(screen.getAllByText('Outcome unknown').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Start Job' })).toBeEnabled();
    expect(onStarted).not.toHaveBeenCalled();
  });

  test('a connection the user cancelled leaves Start Job available', async () => {
    mockLaunchResend.mockResolvedValue({ block: { kind: 'cancelled' }, ok: false });
    await putRecord(makeRecord({ id: 'HOST-coaster' }), { pointer: true });
    renderLast();
    await screen.findByText('Coaster');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start Job' })));
    expect(screen.getByRole('button', { name: 'Start Job' })).toBeEnabled();
    expect(onStarted).not.toHaveBeenCalled();
  });

  test('the last job deleted from history is said, never replaced by an older one', async () => {
    await putRecord(makeRecord({ id: 'HOST-older', sentAt: 1 }));
    useJobHistoryStore.setState({ pointers: { FAKESERIAL01: 'HOST-deleted' } });
    await putRecord(makeRecord({ id: 'HOST-deleted' }), { pointer: true });
    renderLast();
    await screen.findByText('Coaster');

    // another tab deletes it while the preview is open
    await act(async () => {
      await deleteRecords(['HOST-deleted']);
      notifyJobHistoryChanged();
    });

    expect(await screen.findByText('The last job is no longer in history.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Job' })).toBeDisabled();
  });

  test('nothing sent yet explains itself', async () => {
    renderLast();
    expect(await screen.findByText('No jobs for this machine.')).toBeInTheDocument();
    expect(screen.getByText('Jobs appear here after you send them.')).toBeInTheDocument();
  });

  test('with history off, says so rather than offering a job', async () => {
    await putRecord(makeRecord({ id: 'HOST-coaster' }), { pointer: true });
    useGlobalPreferenceStore.setState({ work_manager_max_files: 0 });
    renderLast();

    expect(await screen.findByText('History is off.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Job' })).toBeDisabled();
  });

  test('a remaining path says what it is and why it cannot start again', async () => {
    mockPreflightResend.mockReturnValue({ kind: 'unavailable', reason: 'remaining-path' });
    await putRecord(
      makeRecord({ id: 'HOST-part', kind: 'remaining-path', replay: { available: false, reason: 'remaining-path' } }),
    );
    render(<ResendPreview onBack={onClose} onClose={onClose} onStarted={onStarted} recordId="HOST-part" />);

    expect(await screen.findByText('Remaining path only')).toBeInTheDocument();
    expect(screen.getByText('Open the original design to prepare this job again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Job' })).toBeDisabled();
    // opened from history: Back returns there
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onClose).toHaveBeenCalled();
  });

  test('a read failure offers Retry, never an empty history', async () => {
    setJobHistoryBackend({ destroy: jest.fn(), run: () => Promise.reject(new Error('read failed')) });
    renderLast();

    expect(await screen.findByText('Couldn’t load job history.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(screen.queryByText('No jobs for this machine.')).not.toBeInTheDocument();
  });
});
