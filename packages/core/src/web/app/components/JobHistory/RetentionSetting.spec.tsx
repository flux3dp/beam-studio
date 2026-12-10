import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { makeRecord } from '@core/helpers/job-history/__fixtures__/makeRecord';
import { createMemoryBackend } from '@core/helpers/job-history/backend';
import { putRecord, setJobHistoryBackend } from '@core/helpers/job-history/repository';

const mockGetPreference = jest.fn();
const mockSetPreference = jest.fn();

jest.mock('@core/app/components/settings/shared', () => ({
  getSettingDescriptionId: (id: string) => `${id}-description`,
  getSettingLabelId: (id: string) => `${id}-text`,
  SettingFormItem: ({ children, description, id, label }: any) => (
    <div id={id}>
      <span id={`${id}-text`}>{label}</span>
      <span id={`${id}-description`}>{description}</span>
      {children}
    </div>
  ),
  useSettingStore: () => ({ getPreference: mockGetPreference, setPreference: mockSetPreference }),
}));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import RetentionSetting from './RetentionSetting';

describe('RetentionSetting', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setJobHistoryBackend(createMemoryBackend());
    mockGetPreference.mockReturnValue(30);
    mockIsWeb.mockReturnValue(false);
  });

  afterAll(() => setJobHistoryBackend(undefined));

  test('shows the limit, its range and what this computer keeps', async () => {
    await putRecord(makeRecord({ blob: { digest: 'a', size: 3 * 1024 * 1024, type: '' }, id: 'H-1' }));
    render(<RetentionSetting />);

    const input = screen.getByRole('spinbutton', { name: 'Finished jobs to keep' });

    expect(input).toHaveValue('30');
    expect(screen.getByText('(0–1000)')).toBeInTheDocument();
    expect(await screen.findByText('Saved on this computer · 1 job · 3 MB')).toBeInTheDocument();
    expect(mockGetPreference).toHaveBeenCalledWith('work_manager_max_files');
  });

  test('stages a new limit as a preference; Apply in Preferences saves it', () => {
    mockIsWeb.mockReturnValue(true);
    render(<RetentionSetting />);

    const input = screen.getByRole('spinbutton', { name: 'Finished jobs to keep' });

    fireEvent.change(input, { target: { value: '5' } });
    expect(mockSetPreference).toHaveBeenLastCalledWith('work_manager_max_files', 5);
    expect(screen.getByText(/^Saved in this browser/)).toBeInTheDocument();
  });
});
