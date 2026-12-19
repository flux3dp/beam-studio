import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { saveProfile } from '@core/helpers/gradient-calibration/library';
import { analyzeGradient } from '@core/helpers/swiftray-gradient';
import type { GradientResult } from '@core/helpers/swiftray-gradient';

import { useAnalysis } from './Analyze';
import { readPhoto } from './photo';

jest.mock('@core/helpers/i18n', () => ({ getActiveLang: () => 'en' }));
jest.mock('@core/helpers/gradient-calibration/library', () => ({ saveProfile: jest.fn() }));
jest.mock('@core/helpers/swiftray-gradient', () => ({ analyzeGradient: jest.fn() }));
jest.mock('./ChartPanel', () => ({ Artwork: () => null }));
jest.mock('./photo', () => ({ hasPreview: () => false, readPhoto: jest.fn() }));

const chart = { columns: 32, material: 'Beech', settings: [{ power: 35, speed: 100 }], size: 4 };
const response = Array.from({ length: 256 }, (_, i) => i / 255);
const result: GradientResult = {
  corners: [],
  rows: [{ contrast: 1, lut: response.map((_, i) => i), raw: response, response }],
};

const Panel = () => {
  const analysis = useAnalysis(chart, jest.fn(), jest.fn());

  return (
    <>
      {analysis.preview}
      {analysis.settings}
      {analysis.actions}
      <button onClick={analysis.clear}>Invalidate</button>
    </>
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(readPhoto)
    .mockResolvedValue({ getContext: () => ({ getImageData: () => ({}) }) } as unknown as HTMLCanvasElement);
});

it('requires review and preserves simulated provenance when saving', async () => {
  jest.mocked(analyzeGradient).mockResolvedValue(result);
  render(<Panel />);
  expect(screen.getByText('Camera preview').closest('button')).toBeDisabled();
  fireEvent.click(screen.getByText('Simulation'));

  const save = await screen.findByRole('button', { name: 'Save profile' });

  expect(save).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(save);
  expect(saveProfile).toHaveBeenCalledWith('Beech · Simulation', chart, 'demo', result.rows);
  expect(screen.queryByRole('checkbox')).toBeNull();
});

it('aborts measurements on invalidation and ignores a late response', async () => {
  let finish!: (data: GradientResult) => void;

  jest.mocked(analyzeGradient).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  render(<Panel />);
  fireEvent.click(screen.getByText('Simulation'));
  await waitFor(() => expect(analyzeGradient).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByText('Invalidate'));
  expect(jest.mocked(analyzeGradient).mock.calls[0][2]?.aborted).toBe(true);
  await act(async () => finish(result));
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.getByText('Simulation')).toBeVisible();
});
