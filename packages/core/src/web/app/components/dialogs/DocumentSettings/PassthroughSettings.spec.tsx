import React from 'react';

import { render } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

import { PassthroughSettings } from './PassthroughSettings';

describe('Auto Feeder panel guidance', () => {
  test('follows the draft work area and hides the reminder in manual mode', () => {
    const onClose = jest.fn();
    const hint = i18n.lang.support.connection.feeder_mode;
    const { getByText, queryByText, rerender } = render(<PassthroughSettings onClose={onClose} workarea="fbm1" />);

    expect(getByText(hint)).toBeInTheDocument();
    expect(getByText(i18n.lang.beambox.document_panel.scale)).toBeInTheDocument();

    rerender(<PassthroughSettings onClose={onClose} workarea="fbm2" />);
    expect(queryByText(hint)).not.toBeInTheDocument();

    rerender(<PassthroughSettings isManualMode onClose={onClose} workarea="fbm1" />);
    expect(queryByText(hint)).not.toBeInTheDocument();
  });
});
