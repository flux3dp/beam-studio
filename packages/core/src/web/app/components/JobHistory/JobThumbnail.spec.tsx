import React from 'react';

import { render, screen } from '@testing-library/react';

import { createMemoryBackend } from '@core/helpers/job-history/backend';
import { putRecord, setJobHistoryBackend } from '@core/helpers/job-history/repository';
import { makeRecord } from '@core/helpers/job-history/__fixtures__/makeRecord';

import JobThumbnail from './JobThumbnail';

describe('JobThumbnail', () => {
  beforeEach(() => {
    setJobHistoryBackend(createMemoryBackend());
    URL.createObjectURL = jest.fn(() => 'blob:thumbnail');
    URL.revokeObjectURL = jest.fn();
  });

  afterAll(() => setJobHistoryBackend(undefined));

  test('loads the saved image when shown, and frees it when it goes', async () => {
    const ref = { digest: 'thumb', size: 3, type: 'image/png' };

    await putRecord(makeRecord({ thumbnail: ref }), { assets: [{ blob: new Blob(['png']), ref }] });

    const { rerender, unmount } = render(<JobThumbnail asset={ref} />);

    expect(await screen.findByRole('img', { name: 'Job' })).toHaveAttribute('src', 'blob:thumbnail');

    // a new read of the same record does not load the image again
    rerender(<JobThumbnail asset={{ ...ref }} />);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);

    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:thumbnail');
  });

  test('a missing image is a labeled placeholder', async () => {
    render(<JobThumbnail />);

    expect(screen.getByRole('img', { name: 'Preview unavailable' })).toBeInTheDocument();
    expect(screen.getByText('Preview unavailable')).toBeInTheDocument();
  });
});
