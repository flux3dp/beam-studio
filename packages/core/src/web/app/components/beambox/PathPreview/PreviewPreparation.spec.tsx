import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

import PreviewPreparation from './PreviewPreparation';

describe('PreviewPreparation', () => {
  const { alert, beambox, message } = i18n.lang;

  it('keeps the decorative wave separate from status announcements as the job progresses', () => {
    const onCancel = jest.fn();
    const { container, getByRole, rerender } = render(
      <PreviewPreparation onCancel={onCancel} progress={{ stage: 'prepare' }} />,
    );
    const wave = container.querySelector('.wave');
    const status = getByRole('status');
    const meter = getByRole('progressbar');

    expect(wave?.closest('[aria-hidden="true"]')).toBeInTheDocument();
    expect(status).toHaveTextContent(beambox.path_preview.preparing_preview);
    expect(meter).toHaveAttribute('aria-valuetext', '1 / 3');
    expect(meter).not.toHaveAttribute('aria-valuenow');

    rerender(<PreviewPreparation onCancel={onCancel} progress={{ percentage: 42, stage: 'plan' }} />);
    expect(container.querySelector('.wave')).toBe(wave);
    expect(status).toHaveTextContent(beambox.path_preview.calculating_paths);
    expect(meter).toHaveAttribute('aria-valuenow', '42');
    expect(meter).not.toHaveAttribute('aria-valuetext');

    rerender(<PreviewPreparation onCancel={onCancel} progress={{ stage: 'render' }} />);
    expect(status).toHaveTextContent(beambox.path_preview.rendering_paths);
    expect(meter).toHaveAttribute('aria-valuetext', '3 / 3');
  });

  it('prevents repeat cancellation during upload', () => {
    const onCancel = jest.fn();
    const { getByRole, rerender } = render(<PreviewPreparation onCancel={onCancel} progress={{ stage: 'upload' }} />);
    const cancel = getByRole('button', { name: alert.cancel });

    expect(getByRole('status')).toHaveTextContent(beambox.popup.progress.uploading);
    fireEvent.click(cancel);
    rerender(<PreviewPreparation onCancel={onCancel} progress={{ cancelling: true, stage: 'upload' }} />);
    expect(getByRole('status')).toHaveTextContent(message.cancelling);
    expect(cancel).toBeDisabled();
    fireEvent.click(cancel);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
