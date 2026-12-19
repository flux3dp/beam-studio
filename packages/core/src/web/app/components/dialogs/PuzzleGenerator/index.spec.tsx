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

jest.mock('@core/app/components/boxgen/useBoxgenWorkarea', () => () => ({
  workarea: { canvasHeight: 210, canvasWidth: 300 },
}));
jest.mock('./geometry', () => ({
  computeExportLayout: ({ frameHeight, frameWidth }: any) => ({ totalHeight: frameHeight, totalWidth: frameWidth }),
  exportToCanvas: (...args: unknown[]) => mockExportToCanvas(...args),
}));
jest.mock('./components/Preview', () => ({ onGeometryComputed, onViewModeChange }: any) => (
  <>
    <button onClick={() => onGeometryComputed({ frameHeight: 300, frameWidth: 300 })} type="button">
      large
    </button>
    <button onClick={() => onGeometryComputed({ frameHeight: 210, frameWidth: 300 })} type="button">
      fits
    </button>
    <button onClick={() => onViewModeChange('exploded')} type="button">
      explode
    </button>
  </>
));
jest.mock('./components/TypeSelector', () => ({ onTypeChange }: any) => (
  <button onClick={() => onTypeChange('circle')} type="button">
    circle
  </button>
));

const mockPanelState = jest.fn();

jest.mock('./components/OptionsPanel', () => ({ onStateChange, state }: any) => {
  mockPanelState(state);

  return (
    <>
      <button
        onClick={() => onStateChange({ border: { ...state.border, enabled: true, radius: 50, width: 1 } })}
        type="button"
      >
        thin-board
      </button>
      <button onClick={() => onStateChange({ border: { ...state.border, radius: 3 } })} type="button">
        reduce-radius
      </button>
      <button
        onClick={() => onStateChange({ border: { ...state.border, enabled: true, radius: 17.5, width: 5.2 } })}
        type="button"
      >
        fractional-board
      </button>
      <button onClick={() => onStateChange({ radius: 50 })} type="button">
        large-radius
      </button>
      <button onClick={() => onStateChange({ rows: state.rows + 1 })} type="button">
        add-row
      </button>
    </>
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

  it('prevents a rectangular board corner from cutting through the puzzle', () => {
    render(<PuzzleGenerator onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('thin-board'));
    expect(screen.getByRole('alert')).toHaveTextContent('Board Radius ≤ 3.41 mm');
    expect(screen.getByText('Import to Canvas').closest('button')).toBeDisabled();
    fireEvent.click(screen.getByText('reduce-radius'));
    expect(screen.getByText('Import to Canvas').closest('button')).toBeEnabled();
  });

  it('accepts fractional radii with clearance and warns about clamped puzzle corners', () => {
    render(<PuzzleGenerator onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('fractional-board'));
    expect(screen.getByText('Import to Canvas').closest('button')).toBeEnabled();
    fireEvent.click(screen.getByText('large-radius'));
    expect(screen.getByRole('alert')).toHaveTextContent('Radius ≤ 37.5 mm');
    expect(screen.getByText('Import to Canvas').closest('button')).toBeDisabled();
  });

  it('warns on design changes but ignores preview-only changes', () => {
    render(<PuzzleGenerator onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('explode'));
    fireEvent.click(screen.getByText('circle'));
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockPanelState.mock.lastCall[0].typeId).toBe('circle');
  });

  it('keeps pending changes when changing the view', () => {
    render(<PuzzleGenerator onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('add-row'));
    fireEvent.click(screen.getByText('explode'));
    fireEvent.click(screen.getByText('circle'));
    expect(mockPopUp).toHaveBeenCalledTimes(1);
  });

  it('rejects an oversized puzzle and still accepts an exact fit', () => {
    render(<PuzzleGenerator onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('large'));
    expect(screen.getByRole('alert')).toHaveTextContent(/outside the work area/);
    expect(screen.getByText('Import to Canvas').closest('button')).toBeDisabled();
    fireEvent.click(screen.getByText('fits'));
    expect(screen.getByText('Import to Canvas').closest('button')).toBeEnabled();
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
