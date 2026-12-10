import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import type { IProgressDialog } from '@core/interfaces/IProgress';

import Progress from './Progress';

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
  },
}));

const mockHideById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  hideById: (id: string) => mockHideById(id),
}));

const mockOnCancel = jest.fn();
const mockData = {
  caption: 'Hello World',
  id: 'progress',
  key: 123,
  message: 'message',
  onCancel: mockOnCancel,
  percentage: 0,
  timeout: 1000,
};

describe('test Progress', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render correctly', () => {
    const { baseElement, getByText } = render(<Progress data={mockData as IProgressDialog} />);

    expect(baseElement).toMatchSnapshot();

    const cancelButton = getByText('Cancel');

    expect(mockPopById).not.toHaveBeenCalled();
    expect(mockOnCancel).not.toHaveBeenCalled();
    fireEvent.click(cancelButton);
    expect(mockPopById).toHaveBeenCalledTimes(1);
    expect(mockPopById).toHaveBeenLastCalledWith('progress');
    expect(mockOnCancel).toHaveBeenCalledTimes(1);
  });

  it('should not offer Cancel when the caller cannot cancel the work', () => {
    const { baseElement, queryByText } = render(
      <Progress data={{ ...mockData, onCancel: undefined } as IProgressDialog} />,
    );

    expect(queryByText('Cancel')).not.toBeInTheDocument();
    expect(baseElement.querySelector('.ant-modal-footer')).not.toBeInTheDocument();
    expect(queryByText('message')).toBeInTheDocument();
  });

  describe('Hide Progress', () => {
    const hint = 'Hiding this window lets the operation continue.';
    const noCancel = { caption: 'Calibrating', id: 'camera-cali-task', key: 1, message: 'Drawing', percentage: 10 };
    const pressEsc = (baseElement: HTMLElement) =>
      fireEvent.keyDown(baseElement.querySelector('.ant-modal-wrap')!, { key: 'Escape', keyCode: 27 });

    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('keeps a bar without Cancel on Esc and offers Hide Progress instead', () => {
      const { baseElement, getByRole, getByText } = render(<Progress data={noCancel as IProgressDialog} />);

      pressEsc(baseElement);
      pressEsc(baseElement);
      expect(mockPopById).not.toHaveBeenCalled();
      expect(baseElement.querySelector('.ant-progress')).toBeInTheDocument();
      expect(getByText(hint)).toBeInTheDocument();
      expect(document.activeElement).toBe(getByText(hint));

      fireEvent.click(getByRole('button', { name: 'Hide Progress' }));
      expect(mockHideById).toHaveBeenCalledWith('camera-cali-task');
      expect(mockPopById).not.toHaveBeenCalled();
    });

    it('offers Hide Progress after 30 s without moving focus', () => {
      const { queryByRole } = render(<Progress data={noCancel as IProgressDialog} />);
      const focused = document.activeElement;

      act(() => jest.advanceTimersByTime(29999));
      expect(queryByRole('button', { name: 'Hide Progress' })).not.toBeInTheDocument();
      act(() => jest.advanceTimersByTime(1));
      expect(queryByRole('button', { name: 'Hide Progress' })).toBeInTheDocument();
      expect(document.activeElement).toBe(focused);
    });

    it('with stallRevealMs and revealOnEsc false: ignores Esc and offers Hide only after the percentage stalls', () => {
      const data = { ...noCancel, revealOnEsc: false, stallRevealMs: 60000 } as IProgressDialog;
      const { baseElement, queryByRole, rerender } = render(<Progress data={data} />);
      const hideButton = () => queryByRole('button', { name: 'Hide Progress' });

      pressEsc(baseElement);
      expect(hideButton()).not.toBeInTheDocument();
      expect(mockPopById).not.toHaveBeenCalled();

      act(() => jest.advanceTimersByTime(59000));
      rerender(<Progress data={{ ...data, percentage: '20.00' }} />);
      act(() => jest.advanceTimersByTime(59000));
      expect(hideButton()).not.toBeInTheDocument();
      // the same percentage again is not progress
      rerender(<Progress data={{ ...data, percentage: '20.00' }} />);
      act(() => jest.advanceTimersByTime(1000));
      expect(hideButton()).toBeInTheDocument();

      // once offered it stays
      rerender(<Progress data={{ ...data, percentage: '30.00' }} />);
      expect(hideButton()).toBeInTheDocument();
    });

    it('with stallRevealMs also offers Hide at 100 %', () => {
      const data = { ...noCancel, percentage: 100, revealOnEsc: false, stallRevealMs: 60000 } as IProgressDialog;
      const { queryByRole } = render(<Progress data={data} />);

      act(() => jest.advanceTimersByTime(60000));
      expect(queryByRole('button', { name: 'Hide Progress' })).toBeInTheDocument();
    });

    it('keeps Cancel and Esc of a bar that can cancel: Esc cancels once, no Hide', () => {
      const { baseElement, queryByRole } = render(<Progress data={{ ...mockData, timeout: undefined }} />);

      act(() => jest.advanceTimersByTime(60000));
      expect(queryByRole('button', { name: 'Hide Progress' })).not.toBeInTheDocument();
      pressEsc(baseElement);
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(mockOnCancel).toHaveBeenCalledTimes(1);
    });
  });
});
