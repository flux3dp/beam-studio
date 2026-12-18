import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import {
  TimeEstimationButtonContext,
  TimeEstimationButtonContextProvider,
} from '@core/app/contexts/TimeEstimationButtonContext';
import { KerfError } from '@core/app/svgedit/kerf/error';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import TimeEstimationButton from './TimeEstimationButton';

const mockEstimateTime = jest.fn();

jest.mock('@core/app/actions/beambox/export-funcs', () => ({
  estimateTime: (...args: any[]) => mockEstimateTime(...args),
}));

const mockWebNeedConnectionWrapper = jest.fn((fn: () => unknown) => fn());

jest.mock('@core/helpers/web-need-connection-helper', () => (fn: () => unknown) => mockWebNeedConnectionWrapper(fn));

jest.mock('@core/helpers/duration-formatter', () => (seconds: number) => `${seconds}s`);

const mockIsCanvasEmpty = jest.fn();
const mockSelection = {
  getSelectedElements: jest.fn(),
  isMultiSelecting: false,
  multiSelect: jest.fn(),
};

jest.mock('@core/app/svgedit/selection', () => ({
  __esModule: true,
  get default() {
    return mockSelection;
  },
}));

jest.mock('@core/helpers/layer/checkContent', () => ({
  isCanvasEmpty: (...args: any[]) => mockIsCanvasEmpty(...args),
}));

const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUpError: (...args: any[]) => mockPopUpError(...args),
}));

const emitter = eventEmitterFactory.createEventEmitter('time-estimation-button');

const renderWithProvider = () =>
  render(
    <TimeEstimationButtonContextProvider>
      <TimeEstimationButton />
    </TimeEstimationButtonContextProvider>,
  );

const deferred = <T,>() => {
  let resolve: (value: T) => void = () => {};
  let reject: (reason?: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, reject, resolve };
};

describe('TimeEstimationButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSelection.isMultiSelecting = false;
    mockIsCanvasEmpty.mockReturnValue(false);
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('should render correctly with estimatedTime', () => {
    const { container } = render(
      <TimeEstimationButtonContext value={{ estimatedTime: 60, getGeneration: () => 0, setEstimatedTime: () => {} }}>
        <TimeEstimationButton />
      </TimeEstimationButtonContext>,
    );

    expect(container).toMatchSnapshot();
    expect(screen.getByRole('button', { name: 'About 60s, Estimate time' })).toHaveTextContent('About 60s');
  });

  it('should render a native button named Estimate time when idle', () => {
    const { container } = renderWithProvider();
    const button = screen.getByRole('button', { name: 'Estimate time' });

    expect(button.tagName).toBe('BUTTON');
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveAttribute('aria-busy', 'false');
    expect(container).toMatchSnapshot();
  });

  test('calculates once even when activated twice while pending, then shows the result', async () => {
    const { promise, resolve } = deferred<{ fileTimeCost: number }>();

    mockEstimateTime.mockReturnValue(promise);
    renderWithProvider();

    const button = screen.getByRole('button', { name: 'Estimate time' });

    await act(async () => {
      fireEvent.click(button);
    });
    expect(button).toHaveTextContent('Calculating');
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(mockIsCanvasEmpty).toHaveBeenCalledWith({ clearSelection: false });

    await act(async () => {
      fireEvent.click(button);
    });
    expect(mockEstimateTime).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolve({ fileTimeCost: 88 });
    });
    expect(button).toHaveTextContent('About 88s');
    expect(button).toHaveAttribute('aria-busy', 'false');
    expect(screen.getByRole('button', { name: 'About 88s, Estimate time' })).toBe(button);
    // announced once through the live region
    expect(button.nextElementSibling).toHaveAttribute('aria-live', 'polite');
    expect(button.nextElementSibling).toHaveTextContent('About 88s');

    // activating the result recalculates
    mockEstimateTime.mockResolvedValue({ fileTimeCost: 30 });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(mockEstimateTime).toHaveBeenCalledTimes(2);
    expect(button).toHaveTextContent('About 30s');
  });

  test('reveals the computed layers on hover, then dismisses without reaching canvas shortcuts', async () => {
    mockEstimateTime.mockResolvedValue({
      fileTimeCost: 90,
      layerTimes: [
        { color: '#da0020', name: 'Detail', seconds: 61 },
        { name: 'Outline', seconds: 26 },
      ],
    });
    renderWithProvider();

    const button = screen.getByRole('button', { name: 'Estimate time' });

    await act(async () => fireEvent.click(button));
    fireEvent.mouseOver(button);

    const list = await screen.findByRole('list', { name: 'Time by layer' });
    const toggle = screen.getByRole('button', { name: 'Time by layer' });

    expect(list).toHaveTextContent('Detail1:01Outline0:26');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(mockEstimateTime).toHaveBeenCalledTimes(1);

    const onCanvasKey = jest.fn();

    window.addEventListener('keydown', onCanvasKey);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    window.removeEventListener('keydown', onCanvasKey);
    expect(onCanvasKey).not.toHaveBeenCalled();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(mockEstimateTime).toHaveBeenCalledTimes(1);
    act(() => emitter.emit('SET_ESTIMATED_TIME', null));
    expect(button).toHaveTextContent('Estimate time');
    expect(toggle).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Detail')).toBeNull());
  });

  test('keyboard focus shows details and recalculating replaces them even when the total is unchanged', async () => {
    mockEstimateTime
      .mockResolvedValueOnce({ fileTimeCost: 60, layerTimes: [{ name: 'Back', seconds: 58 }] })
      .mockResolvedValueOnce({ fileTimeCost: 60, layerTimes: [{ name: 'Front', seconds: 59 }] });
    renderWithProvider();

    const button = screen.getByRole('button');

    await act(async () => fireEvent.click(button));
    act(() => {
      button.blur();
      button.focus();
    });
    await waitFor(() => expect(screen.getByText('Back')).toBeVisible());
    await act(async () => fireEvent.click(button));
    fireEvent.click(screen.getByRole('button', { name: 'Time by layer' }));
    await waitFor(() => expect(screen.getByText('Front')).toBeVisible());
    expect(screen.queryByText('Back')).toBeNull();
    expect(mockEstimateTime).toHaveBeenCalledTimes(2);
  });

  test('an edit clears the result back to Estimate time', async () => {
    mockEstimateTime.mockResolvedValue({ fileTimeCost: 88 });
    renderWithProvider();

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });
    expect(screen.getByRole('button')).toHaveTextContent('About 88s');

    act(() => emitter.emit('SET_ESTIMATED_TIME', null));
    expect(screen.getByRole('button', { name: 'Estimate time' })).toHaveTextContent('Estimate time');
    expect(screen.getByRole('button').nextElementSibling).toBeEmptyDOMElement();
  });

  test('drops a result that resolves after an invalidating edit', async () => {
    const { promise, resolve } = deferred<{ fileTimeCost: number }>();

    mockEstimateTime.mockReturnValue(promise);
    renderWithProvider();

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });
    act(() => emitter.emit('SET_ESTIMATED_TIME', null));
    await act(async () => {
      resolve({ fileTimeCost: 88 });
    });

    const button = screen.getByRole('button', { name: 'Estimate time' });

    expect(button).toHaveTextContent('Estimate time');
    expect(button).toHaveAttribute('aria-busy', 'false');
  });

  test('checks the original layers of a multiple selection and regroups them after estimating', async () => {
    renderWithProvider();

    const selected = [document.createElementNS('http://www.w3.org/2000/svg', 'rect')];

    document.body.append(...selected);
    mockSelection.isMultiSelecting = true;
    mockSelection.getSelectedElements.mockReturnValue(selected);
    mockEstimateTime.mockResolvedValue({ fileTimeCost: 88 });
    try {
      await act(async () => fireEvent.click(screen.getByRole('button')));
      expect(mockSelection.getSelectedElements).toHaveBeenCalledWith(true);
      expect(mockSelection.getSelectedElements.mock.invocationCallOrder[0]).toBeLessThan(
        mockIsCanvasEmpty.mock.invocationCallOrder[0],
      );
      expect(mockSelection.multiSelect).toHaveBeenCalledWith(selected);
      mockSelection.getSelectedElements.mockReturnValueOnce(selected).mockReturnValue([]);
      await act(async () => fireEvent.click(screen.getByRole('button')));
      expect(mockSelection.multiSelect).toHaveBeenCalledTimes(1);
    } finally {
      selected[0].remove();
    }
  });

  test('empty canvas shows the message and does not calculate', async () => {
    mockIsCanvasEmpty.mockReturnValue(true);
    renderWithProvider();

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });
    expect(mockIsCanvasEmpty).toHaveBeenCalledWith({ clearSelection: false });
    expect(mockWebNeedConnectionWrapper).not.toHaveBeenCalled();
    expect(mockEstimateTime).not.toHaveBeenCalled();
    expect(screen.getByRole('button')).toHaveTextContent('Estimate time');
  });

  test('cancel or an already reported error returns to idle without another alert', async () => {
    mockEstimateTime.mockRejectedValue(new Error('estimateTime: No task code blob'));
    renderWithProvider();

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });
    expect(mockPopUpError).not.toHaveBeenCalled();
    expect(screen.getByRole('button')).toHaveTextContent('Estimate time');
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'false');
  });

  test('a kerf rejection keeps the export warning and restores the idle button', async () => {
    const error = new KerfError();

    error.reportOnce((message) => mockPopUpError({ message }));
    mockEstimateTime.mockRejectedValueOnce(error);
    renderWithProvider();

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });
    expect(mockPopUpError).toHaveBeenCalledTimes(1);
    expect(mockPopUpError).toHaveBeenCalledWith({ message: error.message });
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'false');
  });

  test('an unexpected failure shows estimate_failed once', async () => {
    mockEstimateTime.mockRejectedValue(new Error('boom'));
    renderWithProvider();

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });
    expect(mockPopUpError).toHaveBeenCalledTimes(1);
    expect(mockPopUpError).toHaveBeenCalledWith({ message: 'Unable to estimate the time.' });
    expect(screen.getByRole('button')).toHaveTextContent('Estimate time');
  });

  test('returns focus to the button when the progress dialog dropped it', async () => {
    mockEstimateTime.mockImplementation(async () => {
      (document.activeElement as HTMLElement)?.blur();

      return { fileTimeCost: 10 };
    });
    renderWithProvider();

    const button = screen.getByRole('button');

    button.focus();
    await act(async () => {
      fireEvent.click(button);
    });
    expect(button).toHaveFocus();
  });
});
