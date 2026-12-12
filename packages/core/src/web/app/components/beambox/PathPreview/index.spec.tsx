import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

let mockLocal = true;

jest.mock('./useLocalPreview', () => ({ useLocalPreview: () => mockLocal }));
jest.mock(
  './PathPreview',
  () =>
    ({
      localOnly,
      onLocalError,
      onPrepareTask,
    }: {
      localOnly?: boolean;
      onLocalError?: () => void;
      onPrepareTask?: () => void;
    }) =>
      localOnly ? (
        <div data-testid="local">
          <button onClick={onLocalError} type="button">
            fail
          </button>
          {onPrepareTask && (
            <button onClick={onPrepareTask} type="button">
              prepare
            </button>
          )}
        </div>
      ) : (
        <div data-testid="task" />
      ),
);

import Preview from './index';
import { usePreviewMachine } from './previewMachine';

describe('web path preview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLocal = true;
    useCanvasStore.getState().setMode(CanvasMode.PathPreview);
    usePreviewMachine.setState(false);
  });

  it('keeps the local player mounted on discovery and starts a new player only on request', () => {
    render(<Preview />);

    const player = screen.getByTestId('local');

    expect(screen.queryByText('prepare')).not.toBeInTheDocument();
    act(() => usePreviewMachine.setState(true));
    expect(screen.getByTestId('local')).toBe(player);
    fireEvent.click(screen.getByText('prepare'));
    expect(screen.queryByTestId('local')).not.toBeInTheDocument();
    expect(screen.getByTestId('task')).toBeVisible();
    act(() => usePreviewMachine.setState(false));
    expect(screen.getByTestId('task')).toBeVisible();
  });

  it('immediately offers the native route for an existing connection and removes it on disconnect', () => {
    usePreviewMachine.setState(true);
    render(<Preview />);
    expect(screen.getByText('prepare')).toBeVisible();
    act(() => usePreviewMachine.setState(false));
    expect(screen.queryByText('prepare')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('fail'));
    expect(useCanvasStore.getState().mode).toBe(CanvasMode.Draw);
  });

  it('returns to the editor on opt-out without converting the simulation to a job', () => {
    const { rerender } = render(<Preview />);

    mockLocal = false;
    rerender(<Preview />);
    expect(screen.queryByTestId('task')).not.toBeInTheDocument();
    expect(useCanvasStore.getState().mode).toBe(CanvasMode.Draw);
  });

  it('keeps the native entry point when local preview is unavailable', () => {
    mockLocal = false;
    render(<Preview />);
    expect(screen.getByTestId('task')).toBeVisible();
  });
});
