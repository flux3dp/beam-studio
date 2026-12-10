import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { LaserType } from '@core/app/constants/promark-constants';

import SelectPromarkLaserSource from './SelectPromarkLaserSource';

const mockSetPromarkInfo = jest.fn();

jest.mock('@core/helpers/device/promark/promark-info', () => ({
  setPromarkInfo: (...args) => mockSetPromarkInfo(...args),
}));

jest.mock('@core/helpers/checkFeature', () => ({ checkFpm1UV: () => true }));

const mockSet = jest.fn();
const mockDocumentState = {
  'customized-dimension': { fpm1: { height: 110, width: 110 } },
  set: (...args) => mockSet(...args),
  'workarea-annotation': {},
};

jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: Object.assign((selector) => selector(mockDocumentState), { getState: () => mockDocumentState }),
}));

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: jest.fn(),
  isFirstRun: () => true,
}));

describe('test SelectPromarkLaserSource', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.location.hash = '';
  });

  test('is the Promark stage of setup, with Back in its usual place', () => {
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => {});
    const { container, getByText } = render(<SelectPromarkLaserSource />);

    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('Promark Settings');

    fireEvent.click(getByText('Back'));
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  test('keeps Next disabled until a laser source is picked, then saves it and moves on', () => {
    const { getByRole } = render(<SelectPromarkLaserSource />);
    const next = getByRole('button', { name: 'Next' });

    expect(next).toBeDisabled();
    fireEvent.click(next);
    expect(window.location.hash).toBe('');

    fireEvent.click(getByRole('radio', { name: 'Desktop - 20W' }));
    expect(next).toBeEnabled();
    fireEvent.click(next);

    expect(mockSetPromarkInfo).toHaveBeenCalledWith({ laserType: LaserType.Desktop, watt: 20 });
    expect(mockSet).toHaveBeenCalledWith(
      'customized-dimension',
      expect.objectContaining({ fpm1: { height: expect.any(Number), width: expect.any(Number) } }),
    );
    expect(window.location.hash).toBe('#/initialize/connect/promark-settings');
  });
});
