import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import en from '@core/app/lang/en';
import { captureEvent } from '@core/helpers/error/supportEvent';
import i18n from '@core/helpers/i18n';

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: mockOpen }));

import { EmailPreview } from './Copy';

describe('EmailPreview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['en', 'en-us'],
    ['zh-tw', 'zh-tw'],
    ['de', 'en-us'],
  ])('opens a blank support form only on request for %s', (language, locale) => {
    jest.spyOn(i18n, 'getActiveLang').mockReturnValue(language);

    const event = captureEvent({ message: '#804' }, en, () => 'fbb2')!;

    expect(event.model).toBe('fbb2');
    render(<EmailPreview event={event} />);
    fireEvent.click(screen.getByText(en.recent_errors.preview));
    expect(screen.getByText('support@flux3dp.com')).toBeVisible();
    expect(mockOpen).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: en.welcome_page.help_center.submit_request }));
    expect(mockOpen.mock.calls).toEqual([[`https://support.flux3dp.com/hc/${locale}/requests/new`]]);
  });
});
