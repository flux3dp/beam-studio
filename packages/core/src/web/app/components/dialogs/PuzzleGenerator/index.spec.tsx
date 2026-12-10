import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

jest.mock('@core/app/widgets/DraggableModal', () => ({ children, footer }: any) => (
  <div>
    {children}
    {footer}
  </div>
));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: unknown[]) => mockPopUp(...args),
  popUpError: jest.fn(),
}));

const mockExportToCanvas = jest.fn();

jest.mock('./geometry', () => ({ exportToCanvas: (...args: unknown[]) => mockExportToCanvas(...args) }));
jest.mock('./components/Preview', () => () => null);
jest.mock('./components/TypeSelector', () => () => null);

const mockPanelState = jest.fn();

jest.mock('./components/OptionsPanel', () => ({ onStateChange, state }: any) => {
  mockPanelState(state);

  return (
    <button onClick={() => onStateChange({ rows: state.rows + 1 })} type="button">
      add-row
    </button>
  );
});

import { forgetAllSettings } from '@core/app/components/Generators/rememberedSettings';

import PuzzleGenerator from './index';
import { getDefaultPuzzleStateById, getDefaultPuzzleType } from './puzzleTypes.config';

const defaultRows = getDefaultPuzzleStateById(getDefaultPuzzleType().id).rows;
const lastRows = () => mockPanelState.mock.lastCall[0].rows;

describe('test PuzzleGenerator remembered settings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    forgetAllSettings();
    mockExportToCanvas.mockResolvedValue(undefined);
  });

  it('opens on the defaults the first time', () => {
    render(<PuzzleGenerator onClose={jest.fn()} />);

    expect(lastRows()).toBe(defaultRows);
    expect(screen.getByText('Reset to default').closest('button')).toBeDisabled();
  });

  it('reopens with the last imported settings, not with edits that were cancelled', async () => {
    const first = render(<PuzzleGenerator onClose={jest.fn()} />);

    fireEvent.click(screen.getByText('add-row'));
    await act(async () => {
      fireEvent.click(screen.getByText('Import to Canvas'));
    });
    first.unmount();

    const second = render(<PuzzleGenerator onClose={jest.fn()} />);

    expect(lastRows()).toBe(defaultRows + 1);
    fireEvent.click(screen.getByText('add-row'));
    fireEvent.click(screen.getByText('Cancel'));
    second.unmount();

    render(<PuzzleGenerator onClose={jest.fn()} />);
    expect(lastRows()).toBe(defaultRows + 1);
  });

  it('does not remember a failed import', async () => {
    mockExportToCanvas.mockRejectedValue(new Error('failed'));

    const first = render(<PuzzleGenerator onClose={jest.fn()} />);

    fireEvent.click(screen.getByText('add-row'));
    await act(async () => {
      fireEvent.click(screen.getByText('Import to Canvas'));
    });
    first.unmount();

    render(<PuzzleGenerator onClose={jest.fn()} />);
    expect(lastRows()).toBe(defaultRows);
  });

  it('resets to the defaults of the puzzle type after confirmation, without importing', () => {
    render(<PuzzleGenerator onClose={jest.fn()} />);

    fireEvent.click(screen.getByText('add-row'));
    fireEvent.click(screen.getByText('Reset to default'));

    const [{ buttons }] = mockPopUp.mock.calls[0];

    act(() => buttons[1].onClick());

    expect(lastRows()).toBe(defaultRows);
    expect(mockExportToCanvas).not.toHaveBeenCalled();
    expect(screen.getByText('Reset to default').closest('button')).toBeDisabled();
  });
});
