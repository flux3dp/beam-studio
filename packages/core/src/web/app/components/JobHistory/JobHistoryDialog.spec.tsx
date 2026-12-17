import React from 'react';

import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { makeRecord } from '@core/helpers/job-history/__fixtures__/makeRecord';
import { createMemoryBackend } from '@core/helpers/job-history/backend';
import { listRecords, putRecord, setJobHistoryBackend } from '@core/helpers/job-history/repository';
import { resetJobHistorySubscription, useJobHistoryStore } from '@core/helpers/job-history/useJobHistoryStore';

jest.mock('@core/app/widgets/DraggableModal', () => ({ children, title }: any) => (
  <div role="dialog">
    <div>{title}</div>
    {children}
  </div>
));

jest.mock('./QueuePanel', () => () => <div>Remote job list</div>);

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockShowResendPreview = jest.fn();

jest.mock('./show', () => ({ showResendPreview: (...args: unknown[]) => mockShowResendPreview(...args) }));

const mockOpenRetentionSetting = jest.fn();

jest.mock('./open', () => ({ openRetentionSetting: () => mockOpenRetentionSetting() }));

const mockConfirm = jest.fn();

jest.mock('./confirmJobHistoryDelete', () => ({
  confirmJobHistoryDelete: async (describe: () => Promise<null | string>) => mockConfirm(await describe()),
}));

import JobHistoryDialog from './JobHistoryDialog';

const labBeamo = { model: 'fbm2', name: 'Lab beamo', serial: 'FAKESERIAL02', uuid: 'fake-uuid-02', version: '5.0.0' };
const at = (hour: number, minute = 0) => Date.UTC(2026, 11, 10, hour - 8, minute);

describe('JobHistoryDialog', () => {
  const onClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    resetJobHistorySubscription();
    useJobHistoryStore.setState({ loadState: 'idle', pointers: {}, records: [] });
    setJobHistoryBackend(createMemoryBackend());
    useGlobalPreferenceStore.setState({ work_manager_max_files: 30 });
    mockIsWeb.mockReturnValue(false);
  });

  afterAll(() => setJobHistoryBackend(undefined));

  const seedClassSession = async () => {
    const source = { machine: labBeamo, name: 'Class badge.beam', sourceKey: 'file:/fake/badge.beam' };

    await putRecord(
      makeRecord({
        ...source,
        endedAt: at(10, 30),
        id: 'H-engrave',
        layers: [{ color: '#000000', name: 'Engrave' }],
        sentAt: at(10, 10),
        startedAt: at(10, 10),
        status: 'completed',
      }),
    );
    await putRecord(
      makeRecord({
        ...source,
        endedAt: at(10, 15),
        id: 'H-outline',
        layers: [{ color: '#ff0000', name: 'Outline' }],
        sentAt: at(10, 12),
        startedAt: at(10, 12),
        status: 'aborted',
      }),
    );
    await putRecord(
      makeRecord({
        ...source,
        id: 'H-third',
        lastSeenAt: at(10, 40),
        sentAt: at(10, 35),
        startedAt: at(10, 35),
        status: 'disconnected',
        unknownReason: 'connection-lost',
      }),
    );
    await putRecord(makeRecord({ id: 'H-coaster', sentAt: at(9) }));
  };

  test('a fresh profile says where history comes from; signed out works the same', async () => {
    render(<JobHistoryDialog onClose={onClose} />);

    expect(screen.getByRole('heading', { name: 'Job history' })).toHaveFocus();
    expect(await screen.findByText('No jobs sent from this computer yet.')).toBeInTheDocument();
    expect(screen.getByText('Jobs appear here after you send them.')).toBeInTheDocument();
    expect(screen.getByText('Saved on this computer · 0/30')).toBeInTheDocument();
  });

  test('shows saved artwork in sent jobs and switches to the queue on demand', async () => {
    URL.createObjectURL = jest.fn(() => 'blob:saved');
    URL.revokeObjectURL = jest.fn();

    const ref = { digest: 'thumb', size: 3, type: 'image/png' };

    await putRecord(makeRecord({ thumbnail: ref }), { assets: [{ blob: new Blob(['png']), ref }] });
    render(<JobHistoryDialog onClose={onClose} />);
    expect(await screen.findByRole('img', { name: 'Job' })).toHaveAttribute('src', 'blob:saved');
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Sent jobs');
    expect(screen.queryByText('Remote job list')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { selected: false }));
    expect(await screen.findByText('Remote job list')).toBeVisible();
  });

  test('the browser has its own wording', async () => {
    mockIsWeb.mockReturnValue(true);
    render(<JobHistoryDialog onClose={onClose} />);

    expect(await screen.findByText('No jobs sent from this browser yet.')).toBeInTheDocument();
    expect(screen.getByText('Saved in this browser · 0/30')).toBeInTheDocument();
  });

  test('a read failure offers Retry, never an empty history', async () => {
    setJobHistoryBackend({ destroy: jest.fn(), run: () => Promise.reject(new Error('read failed')) });
    render(<JobHistoryDialog onClose={onClose} />);

    expect(await screen.findByText('Couldn’t load job history.')).toBeInTheDocument();
    expect(screen.queryByText('No jobs sent from this computer yet.')).not.toBeInTheDocument();

    setJobHistoryBackend(createMemoryBackend());
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Retry' })));
    expect(await screen.findByText('No jobs sent from this computer yet.')).toBeInTheDocument();
  });

  test('groups runs of one source, and tells them apart by layers, time and result', async () => {
    await seedClassSession();
    render(<JobHistoryDialog onClose={onClose} />);

    const group = await screen.findByRole('button', { expanded: false, name: /Class badge/ });

    expect(within(group).getByText('3 runs')).toBeInTheDocument();
    expect(screen.getByText('Saved on this computer · 4/30')).toBeInTheDocument();

    fireEvent.click(group);

    const runs = screen.getByRole('group');

    expect(within(runs).getByText('Completed')).toBeInTheDocument();
    expect(within(runs).getByText('Stopped')).toBeInTheDocument();
    expect(within(runs).getByText('Outcome unknown')).toBeInTheDocument();
    expect(within(runs).getByRole('img', { name: '1 layer: Engrave' })).toBeInTheDocument();
    expect(within(runs).getByRole('img', { name: '1 layer: Outline' })).toBeInTheDocument();
  });

  test('the machine filter shows the same records for one machine', async () => {
    await seedClassSession();
    render(<JobHistoryDialog initialMachine={{ key: 'FAKESERIAL01', name: 'Bench B' }} onClose={onClose} />);

    expect(await screen.findByText('Coaster')).toBeInTheDocument();
    expect(screen.queryByText('Class badge')).not.toBeInTheDocument();
  });

  test('a machine with no jobs says so', async () => {
    render(<JobHistoryDialog initialMachine={{ key: 'FAKESERIAL77', name: 'New machine' }} onClose={onClose} />);

    expect(await screen.findByText('No jobs for this machine.')).toBeInTheDocument();
  });

  test('Details give the result and the observed times; what is unknown stays Unknown', async () => {
    await seedClassSession();
    render(<JobHistoryDialog onClose={onClose} />);
    fireEvent.click(await screen.findByRole('button', { name: /Class badge/ }));
    fireEvent.click(within(screen.getByRole('group')).getAllByRole('button', { name: 'Details' })[0]);

    const details = screen.getByRole('region');

    expect(within(details).getByRole('heading')).toHaveTextContent('Class badge · Lab beamo');
    expect(within(details).getByText('Outcome unknown')).toBeInTheDocument();
    expect(within(details).getByText(/^Last seen at Dec 10, 2026, 10:40 AM/)).toBeInTheDocument();
    // no end was observed, so no end time and no elapsed time are made up
    expect(within(details).getAllByText('Unknown')).toHaveLength(2);

    fireEvent.click(within(details).getByRole('button', { name: 'Back' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  test('Details of a completed run show its elapsed time', async () => {
    await seedClassSession();
    render(<JobHistoryDialog onClose={onClose} />);
    fireEvent.click(await screen.findByRole('button', { name: /Class badge/ }));
    // newest first: the third run, then Outline, then Engrave
    fireEvent.click(within(screen.getByRole('group')).getAllByRole('button', { name: 'Details' })[2]);

    const details = screen.getByRole('region');

    expect(within(details).getByText('Completed')).toBeInTheDocument();
    expect(within(details).getByText('20:00')).toBeInTheDocument();
    expect(within(details).getByText('Layers: Engrave')).toBeInTheDocument();
  });

  test('Delete from history… asks first; Cancel keeps the run, Delete removes it', async () => {
    await putRecord(makeRecord({ id: 'H-coaster' }));
    render(<JobHistoryDialog onClose={onClose} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Details' }));

    mockConfirm.mockReturnValueOnce(false);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Delete from history…' })));
    expect(mockConfirm).toHaveBeenCalledWith('Delete “Coaster” from history?');
    expect(await listRecords()).toHaveLength(1);

    mockConfirm.mockReturnValueOnce(true);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Delete from history…' })));
    expect(await listRecords()).toHaveLength(0);
    expect(await screen.findByText('No jobs sent from this computer yet.')).toBeInTheDocument();
  });

  test('Resend… opens the saved preview over the list; the route to the limit is there too', async () => {
    await putRecord(makeRecord({ id: 'H-coaster' }));
    render(<JobHistoryDialog onClose={onClose} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Resend…' }));
    expect(mockShowResendPreview).toHaveBeenCalledWith({ fromHistory: true, recordId: 'H-coaster' });

    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finished jobs to keep' }));
    expect(mockOpenRetentionSetting).toHaveBeenCalled();
  });

  test('a machine file explains why it cannot be resent', async () => {
    await putRecord(
      makeRecord({
        blob: undefined,
        id: 'H-file',
        kind: 'machine-file',
        replay: { available: false, reason: 'machine-file' },
      }),
    );
    render(<JobHistoryDialog onClose={onClose} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Details' }));

    expect(screen.getByText('Machine file')).toBeInTheDocument();
    expect(screen.getByText(/The saved job file is unavailable\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resend…' })).toBeDisabled();
  });

  test('history off says so in place of the count', async () => {
    useGlobalPreferenceStore.setState({ work_manager_max_files: 0 });
    render(<JobHistoryDialog onClose={onClose} />);

    expect(await screen.findByText('History is off.')).toBeInTheDocument();
  });
});
