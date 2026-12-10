import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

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
    hide_progress: 'Hide Progress',
    hide_progress_hint: 'Hiding this window lets the operation continue.',
    taking_longer_than_usual: 'This is taking longer than usual…',
  },
}));

const mockHideById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  hideById: (id: string) => mockHideById(id),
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

    it('shows a given slowHint at once instead of the generic line, also after 10 seconds', () => {
      const hint = 'Check that the USB cable is connected.';
      const data = { ...mockData, timeout: undefined } as IProgressDialog;
      const { queryByText, rerender } = render(<NonStopProgress data={data} />);

      expect(queryByText(hint)).not.toBeInTheDocument();

      // set later, as progressCaller.update does
      rerender(<NonStopProgress data={{ ...data, slowHint: hint }} />);
      expect(queryByText(hint)).toBeInTheDocument();
      expect(queryByText(hint).parentElement).toHaveAttribute('aria-live', 'polite');

      act(() => jest.advanceTimersByTime(10000));
      expect(queryByText(hint)).toBeInTheDocument();
      expect(queryByText('This is taking longer than usual…')).not.toBeInTheDocument();

      // cleared: the generic line is back once the 10 s have passed
      rerender(<NonStopProgress data={{ ...data, slowHint: undefined }} />);
      expect(queryByText(hint)).not.toBeInTheDocument();
      expect(queryByText('This is taking longer than usual…')).toBeInTheDocument();
    });

    it('should clear the timer on unmount', () => {
      const { unmount } = render(<NonStopProgress data={{ ...mockData, timeout: undefined } as IProgressDialog} />);

      unmount();
      expect(jest.getTimerCount()).toBe(0);
    });
  });

  describe('Hide Progress', () => {
    const hint = 'Hiding this window lets the operation continue.';
    const noCancel = { caption: 'Connecting', id: 'connect', key: 1 } as IProgressDialog;
    const pressEsc = (baseElement: HTMLElement) =>
      fireEvent.keyDown(baseElement.querySelector('.ant-modal-wrap')!, { key: 'Escape', keyCode: 27 });

    beforeEach(() => {
      jest.clearAllMocks();
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('shows the slow hint at 10 s and Hide Progress at 30 s without moving focus', () => {
      const { baseElement, getByRole, queryByRole, queryByText } = render(<NonStopProgress data={noCancel} />);
      const focused = document.activeElement;

      act(() => jest.advanceTimersByTime(10000));
      expect(queryByText('This is taking longer than usual…')).toBeInTheDocument();
      expect(queryByRole('button', { name: 'Hide Progress' })).not.toBeInTheDocument();

      act(() => jest.advanceTimersByTime(19999));
      expect(queryByText(hint)).not.toBeInTheDocument();

      act(() => jest.advanceTimersByTime(1));
      expect(queryByText(hint)).toBeInTheDocument();
      expect(queryByText(hint)).toHaveAttribute('aria-live', 'polite');
      expect(getByRole('button', { name: 'Hide Progress' })).toBeInTheDocument();
      expect(document.activeElement).toBe(focused);
      expect(baseElement.querySelector('.ant-modal')).toBeInTheDocument();
    });

    it('reveals Hide Progress on Esc instead of closing, and a further Esc does nothing', () => {
      const { baseElement, getByRole, getByText } = render(<NonStopProgress data={noCancel} />);

      pressEsc(baseElement);
      expect(mockPopById).not.toHaveBeenCalled();
      expect(getByRole('button', { name: 'Hide Progress' })).toBeInTheDocument();
      expect(document.activeElement).toBe(getByText(hint));

      pressEsc(baseElement);
      expect(mockPopById).not.toHaveBeenCalled();
      expect(mockHideById).not.toHaveBeenCalled();
      expect(baseElement.querySelector('.ant-modal')).toBeInTheDocument();
    });

    it('hides the dialog through progressCaller.hideById and tells the caller', () => {
      const onHide = jest.fn();
      const { baseElement, getByRole } = render(<NonStopProgress data={{ ...noCancel, onHide }} />);

      pressEsc(baseElement);
      fireEvent.click(getByRole('button', { name: 'Hide Progress' }));
      expect(mockHideById).toHaveBeenCalledWith('connect');
      expect(onHide).toHaveBeenCalledTimes(1);
      expect(mockPopById).not.toHaveBeenCalled();
    });

    it("uses the caller's explanation and the caption as the dialog's name", () => {
      const { baseElement, getByRole, getByText } = render(
        <NonStopProgress data={{ ...noCancel, hideHint: 'The job may still be sent.' }} />,
      );

      pressEsc(baseElement);
      expect(getByText('The job may still be sent.')).toBeInTheDocument();
      expect(getByRole('dialog')).toHaveAccessibleName('Connecting');
    });

    it('does not announce under another dialog', () => {
      const { container, getByText } = render(<NonStopProgress data={noCancel} isTopmost={false} />);

      act(() => jest.advanceTimersByTime(30000));
      expect(getByText(hint)).toHaveAttribute('aria-live', 'off');
      expect(container).toBeTruthy();
    });

    it('keeps a caller timeout closing the spinner', () => {
      render(<NonStopProgress data={{ ...noCancel, timeout: 5000 }} />);

      act(() => jest.advanceTimersByTime(5000));
      expect(mockPopById).toHaveBeenCalledWith('connect');
    });

    it('leaves a spinner with a Cancel as it is: Esc cancels once and no Hide appears', () => {
      const { baseElement, queryByRole } = render(<NonStopProgress data={{ ...noCancel, onCancel: mockOnCancel }} />);

      act(() => jest.advanceTimersByTime(60000));
      expect(queryByRole('button', { name: 'Hide Progress' })).not.toBeInTheDocument();
      pressEsc(baseElement);
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(mockOnCancel).toHaveBeenCalledTimes(1);
    });

    it('clears its timer on unmount', () => {
      const { unmount } = render(<NonStopProgress data={noCancel} />);

      unmount();
      expect(jest.getTimerCount()).toBe(0);
    });
  });
});
