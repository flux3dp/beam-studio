import React from 'react';

import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { makeRecord } from '@core/helpers/job-history/__fixtures__/makeRecord';
import { createMemoryBackend } from '@core/helpers/job-history/backend';
import { listRecords, putRecord, setJobHistoryBackend } from '@core/helpers/job-history/repository';
import { resetJobHistorySubscription, useJobHistoryStore } from '@core/helpers/job-history/useJobHistoryStore';

jest.mock('@core/helpers/is-web', () => () => false);

const mockShowResendPreview = jest.fn();

jest.mock('./show', () => ({ showResendPreview: (...args: unknown[]) => mockShowResendPreview(...args) }));

const mockOpenJobHistory = jest.fn();
const mockOpenRetentionSetting = jest.fn();

jest.mock('./open', () => ({
  openJobHistory: (...args: unknown[]) => mockOpenJobHistory(...args),
  openRetentionSetting: () => mockOpenRetentionSetting(),
}));

const mockConfirm = jest.fn();

jest.mock('./confirmJobHistoryDelete', () => ({
  confirmJobHistoryDelete: async (describe: () => Promise<null | string>) => mockConfirm(await describe()),
}));

import JobHistoryPanel from './JobHistoryPanel';

const labBeamo = { model: 'fbm2', name: 'Lab beamo', serial: 'FAKESERIAL02', uuid: 'fake-uuid-02', version: '5.0.0' };
// makeRecord's machine
const benchB = { key: 'FAKESERIAL01', name: 'Bench B' };

describe('JobHistoryPanel in a Dashboard’s History tab', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetJobHistorySubscription();
    useJobHistoryStore.setState({ loadState: 'idle', pointers: {}, records: [] });
    setJobHistoryBackend(createMemoryBackend());
    useGlobalPreferenceStore.setState({ work_manager_max_files: 30 });
  });

  afterAll(() => setJobHistoryBackend(undefined));

  const seed = async () => {
    await putRecord(makeRecord({ id: 'H-coaster' }));
    await putRecord(makeRecord({ id: 'H-badge', machine: labBeamo, name: 'Class badge.beam' }));
  };

  test('lists this machine’s jobs only, with no machine picker or column, and leaves the focus alone', async () => {
    await seed();

    const elsewhere = document.createElement('button');

    document.body.appendChild(elsewhere);
    elsewhere.focus();
    render(<JobHistoryPanel dashboardMachine={benchB} />);

    expect(await screen.findByText('Coaster')).toBeInTheDocument();
    expect(screen.queryByText('Class badge')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByText('Machine')).not.toBeInTheDocument();
    expect(screen.queryByText('Bench B')).not.toBeInTheDocument();
    expect(screen.getByText('Saved on this computer · 2/30')).toBeInTheDocument();
    expect(elsewhere).toHaveFocus();
    elsewhere.remove();
  });

  test('Work Manager… opens the list of every machine', async () => {
    render(<JobHistoryPanel dashboardMachine={benchB} />);

    fireEvent.click(screen.getByRole('button', { name: 'Work Manager…' }));
    expect(mockOpenJobHistory).toHaveBeenCalledWith();
  });

  test('a machine with no jobs says so, and how jobs get here', async () => {
    render(<JobHistoryPanel dashboardMachine={benchB} />);

    expect(await screen.findByText('No jobs for this machine.')).toBeInTheDocument();
    expect(screen.getByText('Jobs appear here after you send them.')).toBeInTheDocument();
  });

  test('with history off, it offers the limit instead of promising jobs will appear', async () => {
    useGlobalPreferenceStore.setState({ work_manager_max_files: 0 });
    render(<JobHistoryPanel dashboardMachine={benchB} />);

    expect(await screen.findByText('No jobs for this machine.')).toBeInTheDocument();
    expect(screen.getByText('History is off.')).toBeInTheDocument();
    expect(screen.queryByText('Jobs appear here after you send them.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Finished jobs to keep' }));
    expect(mockOpenRetentionSetting).toHaveBeenCalled();
  });

  test('a read failure offers Retry, never an empty history', async () => {
    setJobHistoryBackend({ destroy: jest.fn(), run: () => Promise.reject(new Error('read failed')) });
    render(<JobHistoryPanel dashboardMachine={benchB} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load job history.');
    expect(screen.queryByText('No jobs for this machine.')).not.toBeInTheDocument();
  });

  test('Details, Resend… and Delete work from the tab', async () => {
    await seed();
    render(<JobHistoryPanel dashboardMachine={benchB} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Resend…' }));
    expect(mockShowResendPreview).toHaveBeenCalledWith({ fromHistory: true, recordId: 'H-coaster' });

    fireEvent.click(screen.getByRole('button', { name: 'Details' }));

    const details = screen.getByRole('region');

    expect(within(details).getByRole('heading')).toHaveFocus();
    mockConfirm.mockReturnValueOnce(true);
    await act(async () => fireEvent.click(within(details).getByRole('button', { name: 'Delete from history…' })));
    expect(await listRecords()).toHaveLength(1);
    expect(await screen.findByText('No jobs for this machine.')).toBeInTheDocument();
  });

  test('with the Work Manager open over the tab, Back returns the focus to the row in its own list', async () => {
    await putRecord(makeRecord({ id: 'H-coaster' }));
    render(
      <>
        <JobHistoryPanel dashboardMachine={benchB} />
        <JobHistoryPanel />
      </>,
    );

    await screen.findAllByText('Coaster');
    // the Work Manager's row, after the tab's in the document
    fireEvent.click(screen.getAllByRole('button', { name: 'Details' })[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    const [tabRow, managerRow] = screen.getAllByRole('button', { name: 'Details' });

    expect(managerRow).toHaveFocus();
    expect(tabRow.id).not.toBe(managerRow.id);
  });
});
