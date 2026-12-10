import React from 'react';

import { act, render } from '@testing-library/react';

import type { IProgressDialog } from '@core/interfaces/IProgress';

import NonStopProgress from './NonStopProgress';

const mockPopById = jest.fn();

jest.mock('@core/app/contexts/AlertProgressContext', () => ({
  AlertProgressContext: React.createContext({
    popById: (id: string) => mockPopById(id),
  }),
}));

jest.mock('@core/helpers/useI18n', () => () => ({
  alert: {
    cancel: 'Cancel',
    taking_longer_than_usual: 'This is taking longer than usual…',
  },
}));

jest.mock('antd-mobile', () => ({
  SpinLoading: () => <div>SpinLoading</div>,
}));

const mockOnCancel = jest.fn();
const mockData = {
  caption: 'Hello World',
  id: 'progress',
  key: 123,
  onCancel: mockOnCancel,
  percentage: 0,
  timeout: 1000,
};

describe('test NonStopProgress', () => {
  it('should render correctly', () => {
    const { baseElement } = render(<NonStopProgress data={mockData as IProgressDialog} />);

    expect(baseElement).toMatchSnapshot();
  });

  describe('slow hint', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should show the hint after 10 seconds', () => {
      const { queryByText } = render(<NonStopProgress data={{ ...mockData, timeout: undefined } as IProgressDialog} />);

      act(() => jest.advanceTimersByTime(9999));
      expect(queryByText('This is taking longer than usual…')).not.toBeInTheDocument();

      act(() => jest.advanceTimersByTime(1));
      expect(queryByText('This is taking longer than usual…')).toBeInTheDocument();
      expect(queryByText('This is taking longer than usual…').parentElement).toHaveAttribute('aria-live', 'polite');
    });

    it('should clear the timer on unmount', () => {
      const { unmount } = render(<NonStopProgress data={{ ...mockData, timeout: undefined } as IProgressDialog} />);

      unmount();
      expect(jest.getTimerCount()).toBe(0);
    });
  });
});
