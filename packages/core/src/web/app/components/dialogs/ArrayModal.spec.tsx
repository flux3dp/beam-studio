import React from 'react';

import { act, fireEvent, render, within } from '@testing-library/react';

import { useIsMobile } from '@core/app/stores/screenStore';
import { setStorage } from '@core/app/stores/storageStore';

jest.unmock('@core/app/widgets/UnitInput');

const mockGetSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: (...args: any[]) => mockGetSelectedElements(...args),
}));

const mockGetBBoxFromElements = jest.fn();
const mockGetBBox = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBox: (...args: any[]) => mockGetBBox(...args),
  getBBoxFromElements: (...args: any[]) => mockGetBBoxFromElements(...args),
}));

const mockGenerateSelectedElementArray = jest.fn();

jest.mock('@core/app/svgedit/operations/clipboard', () => ({
  generateSelectedElementArray: (...args: any[]) => mockGenerateSelectedElementArray(...args),
}));

const mockGenerateCircularArray = jest.fn();

jest.mock('@core/app/svgedit/operations/clipboard/actions/circularArray', () => ({
  generateSelectedElementCircularArray: (...args: any[]) => mockGenerateCircularArray(...args),
}));

const mockHandlePreview = jest.fn();
const mockCommitPreview = jest.fn();
const mockCancelPreview = jest.fn();
const mockSetPreviewEnabled = jest.fn();
const mockPreviewOptions = jest.fn();

jest.mock('@core/helpers/hooks/usePreviewModal', () => (options: any) => {
  mockPreviewOptions(options);

  return {
    batchCmd: { current: null },
    cancelPreview: mockCancelPreview,
    commitPreview: mockCommitPreview,
    handlePreview: mockHandlePreview,
    previewEnabled: true,
    setPreviewEnabled: mockSetPreviewEnabled,
  };
});

jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => jest.fn());

const mockStartPicking = jest.fn();
const mockStopPicking = jest.fn();
const mockPickerState = { isPicking: false, onPick: (_point: { x: number; y: number }) => {} };

jest.mock('@core/helpers/hooks/useCanvasPointPicker', () => (onPick: (point: { x: number; y: number }) => void) => {
  mockPickerState.onPick = onPick;

  return { isPicking: mockPickerState.isPicking, startPicking: mockStartPicking, stopPicking: mockStopPicking };
});

const mockDraggableModalProps = jest.fn();

jest.mock('@core/app/widgets/DraggableModal', () => (props: any) => {
  mockDraggableModalProps(props);

  return (
    <div>
      <h1>{props.title}</h1>
      {props.children}
      {props.footer}
    </div>
  );
});

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));

const mockOpenSteppingProgress = jest.fn();
const mockUpdateProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openSteppingProgress: (...args: any[]) => mockOpenSteppingProgress(...args),
  popById: (...args: any[]) => mockPopById(...args),
  update: (...args: any[]) => mockUpdateProgress(...args),
}));

jest.mock('@core/app/svgedit/workarea', () => ({
  boundary: { maxX: 3000, maxY: 2100, minX: 0, minY: 0 },
  zoomRatio: 0.5,
}));

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: jest.fn(() => false) }));

jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ setMouseMode: jest.fn() }));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

const mockSetHasUnsavedChanges = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  setHasUnsavedChanges: (...args: any[]) => mockSetHasUnsavedChanges(...args),
}));

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: jest.fn(),
  isIdExist: jest.fn(),
  popDialogById: jest.fn(),
}));

import ArrayModal, { resetArraySessionConfig } from './ArrayModal';

const getValue = (container: HTMLElement, key: string) => within(container).getByTestId<HTMLInputElement>(key).value;

const setValue = (container: HTMLElement, key: string, value: string) =>
  fireEvent.change(within(container).getByTestId(key), { target: { value } });

const getConfirmButton = (getByText: (text: string) => HTMLElement) =>
  getByText('Create').closest('button') as HTMLButtonElement;

const getLatestGeneratePreview = () => mockPreviewOptions.mock.calls.at(-1)[0].generatePreview;

describe('ArrayModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetArraySessionConfig();
    setStorage('default-units', 'mm');
    mockGetSelectedElements.mockReturnValue([document.createElementNS('http://www.w3.org/2000/svg', 'rect')]);
    mockGetBBoxFromElements.mockReturnValue({ height: 580, width: 1020, x: 100, y: 100 });
    // the same box as the selection, untransformed (a jsdom rect has no transform list)
    mockGetBBox.mockReturnValue({ height: 580, width: 1020, x: 100, y: 100 });
    mockPickerState.isPicking = false;
  });

  afterAll(() => {
    setStorage('default-units', 'mm');
  });

  it('discards sheet measurements when leaving the calculator with Back', () => {
    const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

    fireEvent.click(getByText('Calculate from sheet size'));
    setValue(container, 'sheet-width', '250');
    setValue(container, 'sheet-height', '120');
    setValue(container, 'sheet-margin', '5');
    fireEvent.click(getByText('Back'));
    fireEvent.click(getByText('Calculate from sheet size'));
    expect(getByText('Apply').closest('button')).toBeDisabled();
    expect(getValue(container, 'sheet-margin')).toBe('0');
  });

  it('shows a negative shortfall for a part narrower than the field precision beyond the sheet', () => {
    mockGetBBoxFromElements.mockReturnValue({ height: 50, width: 100.04, x: 100, y: 100 });

    const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

    fireEvent.click(getByText('Calculate from sheet size'));
    setValue(container, 'sheet-width', '10');
    setValue(container, 'sheet-height', '12');
    expect(getByText(/^Remaining/)).toHaveTextContent(/Remaining -0\.004 × 0 mm/);
  });

  it('uses the exact work area and picked centers in inches even after untouched blur', async () => {
    setStorage('default-units', 'inches');

    const { getByTestId, getByText } = render(<ArrayModal onClose={jest.fn()} />);

    fireEvent.click(getByText('Circular'));

    const checkCenter = async (x: number, y: number) => {
      fireEvent.focus(getByTestId('center-x'));
      fireEvent.blur(getByTestId('center-x'));
      await getLatestGeneratePreview()();

      const { center } = mockGenerateCircularArray.mock.lastCall![0];

      expect(center.x).toBeCloseTo(x, 6);
      expect(center.y).toBeCloseTo(y, 6);
    };

    await checkCenter(1500, 1050);
    act(() => mockPickerState.onPick({ x: 1234.567, y: 89 }));
    await checkCenter(1234.567, 89);
  });

  it('requires a real pitch instead of treating a cleared pitch as deliberate overlap', async () => {
    const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

    setValue(container, 'dx', '');
    expect(getConfirmButton(getByText)).toBeDisabled();
    expect(await getLatestGeneratePreview()()).toBeNull();
    setValue(container, 'dx', '0');
    expect(getConfirmButton(getByText)).toBeEnabled();
  });

  it.each(['12..5', '3mm', '2,0,1'])('rejects malformed pitch %s until corrected', async (pitch) => {
    const { container, getByTestId, getByText } = render(<ArrayModal onClose={jest.fn()} />);

    setValue(container, 'dx', pitch);
    fireEvent.blur(getByTestId('dx'));
    expect(getConfirmButton(getByText)).toBeDisabled();
    expect(await getLatestGeneratePreview()()).toBeNull();
    setValue(container, 'dx', '12,5');
    expect(getConfirmButton(getByText)).toBeEnabled();
  });

  describe('manual spacing', () => {
    it.each([1.9921 * 254, 506])('keeps a quarter-inch gap for a %f px selection through Create', async (width) => {
      setStorage('default-units', 'inches');
      mockGetSelectedElements.mockReturnValue([document.createElement('div'), document.createElement('div')]);
      mockGetBBoxFromElements.mockReturnValue({ height: 252, width, x: 100, y: 100 });

      const { container, getByTestId, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      setValue(container, 'row', '1');
      fireEvent.click(getByText('Gap'));
      setValue(container, 'dx', '');

      for (const value of ['0', '0.', '0.2', '0.25']) {
        fireEvent.keyDown(getByTestId('dx'), { key: value.at(-1) });
        setValue(container, 'dx', value);
        expect(getValue(container, 'dx')).toBe(value);
      }
      fireEvent.blur(getByTestId('dx'));
      expect(getValue(container, 'dx')).toBe('0.2500');
      mockHandlePreview.mockClear();
      fireEvent.click(getByText('Array Interval'));
      expect(getValue(container, 'dx')).toBe('2.2421');
      fireEvent.focus(getByTestId('dx'));
      fireEvent.keyDown(getByTestId('dx'), { key: 'Enter' });
      fireEvent.blur(getByTestId('dx'));
      fireEvent.click(getByText('Gap'));
      expect(getValue(container, 'dx')).toBe('0.2500');
      expect(mockHandlePreview).not.toHaveBeenCalled();
      await getLatestGeneratePreview()();
      expect(mockGenerateSelectedElementArray.mock.lastCall![0].dx).toBeCloseTo(width + 63.5, 8);
      expect(mockGenerateSelectedElementArray.mock.lastCall![1]).toEqual({ column: 3, row: 1 });

      const cmd = { isEmpty: () => false };

      mockCommitPreview.mockImplementationOnce(() => getLatestGeneratePreview()());
      mockGenerateSelectedElementArray.mockResolvedValueOnce(cmd);
      await act(async () => {
        fireEvent.click(getByText('Create'));
      });
      expect(mockGenerateSelectedElementArray.mock.lastCall![0].dx).toBeCloseTo(width + 63.5, 8);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(mockAddCommandToHistory).toHaveBeenCalledWith(cmd);
    });

    it.each(['', '-', '.'])(
      'keeps an incomplete gap "%s" empty through switches and allows a true zero',
      async (raw) => {
        const { container, getByTestId, getByText } = render(<ArrayModal onClose={jest.fn()} />);

        fireEvent.click(getByText('Gap'));
        setValue(container, 'dy', raw);
        fireEvent.blur(getByTestId('dy'));
        fireEvent.click(getByText('Array Interval'));
        expect(getValue(container, 'dy')).toBe('');
        expect(getConfirmButton(getByText)).toBeDisabled();
        expect(await getLatestGeneratePreview()()).toBeNull();
        fireEvent.click(getByText('Gap'));
        expect(getValue(container, 'dy')).toBe('');
        setValue(container, 'dy', '0');
        setValue(container, 'dx', '1.25');
        expect(getConfirmButton(getByText)).toBeEnabled();
        await getLatestGeneratePreview()();
        expect(mockGenerateSelectedElementArray.mock.lastCall![0]).toEqual({ dx: 1032.5, dy: 580 });
        fireEvent.click(getByText('Cancel'));
        expect(mockCancelPreview).toHaveBeenCalledTimes(1);
        expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      },
    );

    it('keeps gap editing available in the narrow scrollable dialog', () => {
      jest.mocked(useIsMobile).mockReturnValueOnce(true);

      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      expect(mockDraggableModalProps).toHaveBeenLastCalledWith(
        expect.objectContaining({ scrollableContent: true, width: 280 }),
      );
      fireEvent.click(getByText('Gap'));
      setValue(container, 'dx', '2,25');
      fireEvent.click(getByText('Array Interval'));
      expect(getValue(container, 'dx')).toBe('104.250');
    });

    it('preserves overlapping pitches and recalculates gaps for the next selection', async () => {
      const first = render(<ArrayModal onClose={jest.fn()} />);

      setValue(first.container, 'dx', '0');
      setValue(first.container, 'dy', '50');
      fireEvent.click(first.getByText('Gap'));
      expect(getValue(first.container, 'dx')).toBe('-102.000');
      expect(getValue(first.container, 'dy')).toBe('-8.000');
      fireEvent.click(first.getByText('Array Interval'));
      await getLatestGeneratePreview()();
      expect(mockGenerateSelectedElementArray.mock.lastCall![0]).toEqual({ dx: 0, dy: 500 });
      first.unmount();
      mockGetBBoxFromElements.mockReturnValue({ height: 300, width: 0, x: 0, y: 0 });

      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      fireEvent.click(getByText('Gap'));
      expect(getValue(container, 'dx')).toBe('0.000');
      expect(getValue(container, 'dy')).toBe('20.000');
    });

    it('keeps gap mode across Circular and displays the pitch supplied by Fit as a gap', () => {
      const { container, getByText, queryByTestId } = render(<ArrayModal onClose={jest.fn()} />);

      fireEvent.click(getByText('Gap'));
      setValue(container, 'dx', '1.25');
      fireEvent.click(getByText('Circular'));
      expect(queryByTestId('array-spacing')).toBeNull();
      fireEvent.click(getByText('Rectangular'));
      expect(getValue(container, 'dx')).toBe('1.250');
      fireEvent.click(getByText('Calculate from sheet size'));
      expect(queryByTestId('array-spacing')).toBeNull();
      setValue(container, 'sheet-width', '300');
      setValue(container, 'sheet-height', '180');
      setValue(container, 'sheet-gap', '3');
      fireEvent.click(getByText('Apply'));
      expect(getValue(container, 'dx')).toBe('3.000');
      expect(getValue(container, 'dy')).toBe('3.000');
      fireEvent.click(getByText('Array Interval'));
      expect(getValue(container, 'dx')).toBe('105.000');
    });
  });

  describe('sheet fit', () => {
    it('fills the existing fields for an exact fit without creating anything', () => {
      mockGetBBoxFromElements.mockReturnValue({ height: 150, width: 280, x: 100, y: 100 });

      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      fireEvent.click(getByText('Calculate from sheet size'));

      const apply = getByText('Apply').closest('button')!;

      expect(apply.disabled).toBe(true);
      setValue(container, 'sheet-width', '100');
      setValue(container, 'sheet-height', '60');
      setValue(container, 'sheet-margin', '5');
      setValue(container, 'sheet-gap', '3');
      expect(getByText(/3 × 2 · 6 incl. original/)).toBeTruthy();
      expect(getByText('Remaining 0 × 17 mm')).toBeTruthy();
      setValue(container, 'sheet-width', '99.99');
      expect(getByText(/2 × 2 · 4 incl. original/)).toBeTruthy();
      setValue(container, 'sheet-width', '100');
      fireEvent.click(apply);
      expect(['column', 'row', 'dx', 'dy'].map((k) => getValue(container, k))).toEqual(['3', '2', '31.000', '18.000']);
      expect(mockCommitPreview).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    it('leaves manual settings intact on Back and disallows one, zero or excessive results', () => {
      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      setValue(container, 'column', '4');
      fireEvent.click(getByText('Calculate from sheet size'));

      const apply = getByText('Apply').closest('button')!;

      setValue(container, 'sheet-width', '102');
      setValue(container, 'sheet-height', '58');
      expect(apply.disabled).toBe(true);
      setValue(container, 'sheet-width', '99');
      expect(apply.disabled).toBe(true);
      setValue(container, 'sheet-width', '50000');
      setValue(container, 'sheet-height', '50000');
      expect(apply.disabled).toBe(true);
      fireEvent.click(getByText('Back'));
      expect(getValue(container, 'column')).toBe('4');
    });

    it('only offers the calculation for a single eligible vector', () => {
      mockGetSelectedElements.mockReturnValue([document.createElementNS('http://www.w3.org/2000/svg', 'image')]);

      const { queryByText } = render(<ArrayModal onClose={jest.fn()} />);

      expect(queryByText('Calculate from sheet size')).toBeNull();
    });
  });

  it.each([
    [5, 0, 60, '15', '60'],
    [5, 0, 360, '72', '288'],
    [5, 30, -30, '-15', '-30'],
    [7, 0, 360, '51.4286', '308.5714'],
  ] as const)('summarizes %d positions from %d to %d', (count, start, end, step, last) => {
    const { container, getByTestId, getByText } = render(<ArrayModal onClose={jest.fn()} />);

    fireEvent.click(getByText('Circular'));
    setValue(container, 'count', String(count));
    setValue(container, 'start-angle', String(start));
    setValue(container, 'end-angle', String(end));
    expect(getByTestId('array-step').textContent).toBe(`Step ${step}° · Last ${last}° · Includes original`);
    setValue(container, 'end-angle', String(start));
    expect(container.querySelector('[data-testid="array-step"]')).toBeNull();
  });

  it('prevents a no-op 1 × 1 grid while allowing single rows and columns', async () => {
    const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

    setValue(container, 'column', '1');
    expect(getConfirmButton(getByText)).toBeEnabled();
    setValue(container, 'row', '1');
    expect(getConfirmButton(getByText)).toBeDisabled();
    expect(await getLatestGeneratePreview()()).toBeNull();
    setValue(container, 'column', '2');
    expect(getConfirmButton(getByText)).toBeEnabled();
  });

  it('rejects a zero-radius orbit only when the copies cannot rotate', () => {
    mockGetBBoxFromElements.mockReturnValue({ height: 300, width: 300, x: 1350, y: 900 });

    const { container, getByTestId, getByText } = render(<ArrayModal onClose={jest.fn()} />);

    fireEvent.click(getByText('Circular'));
    expect(getConfirmButton(getByText)).toBeEnabled();
    fireEvent.click(getByTestId('array-rotate-copies'));
    expect(getConfirmButton(getByText)).toBeDisabled();
    setValue(container, 'center-x', '160');
    expect(getConfirmButton(getByText)).toBeEnabled();
  });

  it('keeps remembered pitch but shows overlap on axes with actual copies only', () => {
    mockGetBBoxFromElements.mockReturnValue({ height: 100, width: 200, x: 0, y: 0 });

    const first = render(<ArrayModal onClose={jest.fn()} />);

    expect(getValue(first.container, 'dx')).toBe('22.000');
    expect(first.queryByTestId('array-overlap')).toBeNull();
    first.unmount();
    mockGetBBoxFromElements.mockReturnValue({ height: 100, width: 300, x: 0, y: 0 });

    const { container, getByTestId, getByText, queryByTestId } = render(<ArrayModal onClose={jest.fn()} />);

    expect(getByTestId('array-overlap')).toHaveTextContent('Bounding box overlap X 8 mm');
    expect(getValue(container, 'dx')).toBe('22.000');
    expect(getConfirmButton(getByText)).toBeEnabled();
    setValue(container, 'column', '1');
    expect(queryByTestId('array-overlap')).toBeNull();
    setValue(container, 'dy', '0');
    expect(getByTestId('array-overlap')).toHaveTextContent('Y 10 mm');
    fireEvent.click(getByText('Circular'));
    expect(queryByTestId('array-overlap')).toBeNull();
  });

  describe('default spacing', () => {
    test('starts at the selection size plus 2 mm', () => {
      const { container } = render(<ArrayModal onClose={jest.fn()} />);

      expect(mockGetSelectedElements).toHaveBeenCalledWith(true);
      expect(mockGetBBoxFromElements).toHaveBeenCalledWith(expect.any(Array), {
        ignoreRotation: false,
        useShapeBounds: true,
      });
      expect(getValue(container, 'column')).toBe('3');
      expect(getValue(container, 'row')).toBe('3');
      expect(getValue(container, 'dx')).toBe('104.000');
      expect(getValue(container, 'dy')).toBe('60.000');
    });

    test('converts to inch and rounds up to two decimals', () => {
      setStorage('default-units', 'inches');

      const { container } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(container, 'dx')).toBe('4.1000');
      expect(getValue(container, 'dy')).toBe('2.3700');
    });

    test('follows the rotated bbox', () => {
      mockGetBBoxFromElements.mockReturnValue({ height: 1020, width: 580, x: 100, y: 100 });

      const { container } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(container, 'dx')).toBe('60.000');
      expect(getValue(container, 'dy')).toBe('104.000');
    });

    test('gives a zero-width line just the 2 mm gap on that axis', () => {
      mockGetBBoxFromElements.mockReturnValue({ height: 300, width: 0, x: 100, y: 100 });

      const { container } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(container, 'dx')).toBe('2.000');
      expect(getValue(container, 'dy')).toBe('32.000');
    });

    test('falls back to 20 mm when the bbox cannot be measured', () => {
      mockGetBBoxFromElements.mockReturnValue({ height: Number.NaN, width: Number.NaN, x: 0, y: 0 });

      const { container, getByRole } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getByRole('radio', { name: 'Gap' })).toBeDisabled();
      expect(getValue(container, 'dx')).toBe('20.000');
      expect(getValue(container, 'dy')).toBe('20.000');
    });

    test.each(['column', 'row'])('retains the last complete settings after clearing %s', (field) => {
      const { container, unmount } = render(<ArrayModal onClose={jest.fn()} />);

      setValue(container, field, '4');
      setValue(container, field, '');
      unmount();

      const { container: reopened } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(reopened, field)).toBe('4');
    });

    test('keeps values typed earlier in the session, including 0', () => {
      const { container, unmount } = render(<ArrayModal onClose={jest.fn()} />);

      setValue(container, 'dx', '0');
      setValue(container, 'dy', '10');
      unmount();

      mockGetBBoxFromElements.mockReturnValue({ height: 50, width: 50, x: 0, y: 0 });

      const { container: reopened } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(reopened, 'dx')).toBe('0.000');
      expect(getValue(reopened, 'dy')).toBe('10.000');
    });

    test('derives fresh values when the unit changed since', () => {
      const { container, unmount } = render(<ArrayModal onClose={jest.fn()} />);

      setValue(container, 'dx', '0');
      unmount();
      setStorage('default-units', 'inches');

      const { container: reopened } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(reopened, 'dx')).toBe('4.1000');
    });
  });

  test.each(['column', 'row'])('the %s stepper and arrow keys change the preview by one', async (key) => {
    const { container, getByTestId } = render(<ArrayModal onClose={jest.fn()} />);
    const input = getByTestId(key);
    const field = input.closest<HTMLElement>('.ant-input-number')!;
    const increase = within(field).getByRole('button', { name: 'Increase Value' });
    const decrease = within(field).getByRole('button', { name: 'Decrease Value' });

    fireEvent.mouseDown(increase);
    fireEvent.mouseUp(increase);
    expect(getValue(container, key)).toBe('4');
    await getLatestGeneratePreview()();
    expect(mockGenerateSelectedElementArray).toHaveBeenLastCalledWith(
      expect.anything(),
      key === 'column' ? { column: 4, row: 3 } : { column: 3, row: 4 },
      expect.anything(),
    );
    fireEvent.mouseDown(decrease);
    fireEvent.mouseUp(decrease);
    expect(getValue(container, key)).toBe('3');
    fireEvent.keyDown(input, { key: 'ArrowDown', keyCode: 40 });
    expect(getValue(container, key)).toBe('2');
    fireEvent.keyDown(input, { key: 'ArrowUp', keyCode: 38 });
    expect(getValue(container, key)).toBe('3');
  });

  test('labels the spacing inputs', () => {
    const { getByLabelText } = render(<ArrayModal onClose={jest.fn()} />);

    expect(getByLabelText('X')).toHaveAttribute('data-testid', 'dx');
    expect(getByLabelText('Y')).toHaveAttribute('data-testid', 'dy');
  });

  test('passes the spacing to the array in canvas units', async () => {
    render(<ArrayModal onClose={jest.fn()} />);

    const { generatePreview } = mockPreviewOptions.mock.calls.at(-1)[0];

    await generatePreview();
    expect(mockGenerateSelectedElementArray).toHaveBeenCalledWith(
      { dx: 1040, dy: 600 },
      { column: 3, row: 3 },
      { addToHistory: false, onProgress: undefined },
    );
  });

  describe('total size and limits', () => {
    beforeEach(() => {
      // a 66 x 20 mm selection at (10 mm, 10 mm)
      mockGetBBoxFromElements.mockReturnValue({ height: 200, width: 660, x: 100, y: 100 });
    });

    test('shows the total size of the default array', () => {
      const { getByTestId, queryByText } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getByTestId('array-status')).toHaveTextContent('Total size 202.00 × 64.00 mm');
      expect(getByTestId('array-status')).toHaveAttribute('aria-live', 'polite');
      expect(queryByText('Part of the array is outside the work area.')).not.toBeInTheDocument();
    });

    test('updates the total size with the counts and spacing', () => {
      const { container, getByTestId } = render(<ArrayModal onClose={jest.fn()} />);

      setValue(container, 'column', '2');
      setValue(container, 'dx', '100');

      expect(getByTestId('array-status')).toHaveTextContent('Total size 166.00 × 64.00 mm');
    });

    test('warns when the array leaves the work area but keeps Confirm enabled', () => {
      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      setValue(container, 'column', '5');
      setValue(container, 'dx', '80');

      expect(getByText('Part of the array is outside the work area.')).toHaveClass('error');
      expect(getByText(/^Total size/)).not.toHaveClass('error');
      expect(getConfirmButton(getByText)).not.toBeDisabled();
    });

    test('pauses the preview for an invalid count and disables Confirm', async () => {
      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      setValue(container, 'row', '');

      expect(getByText('Enter a whole number of 1 or more.')).toBeInTheDocument();
      expect(container.querySelector('#array-row-error')).toBeInTheDocument();
      expect(getConfirmButton(getByText)).toBeDisabled();
      expect(await getLatestGeneratePreview()()).toBeNull();
      expect(mockGenerateSelectedElementArray).not.toHaveBeenCalled();
    });

    test('pauses the preview and asks before creating more than 500 new objects', async () => {
      const cmd = { isEmpty: () => false };

      mockCommitPreview.mockImplementation(() => getLatestGeneratePreview()());
      mockGenerateSelectedElementArray.mockResolvedValue(cmd);

      const onClose = jest.fn();
      const { container, getByText } = render(<ArrayModal onClose={onClose} />);

      setValue(container, 'column', '502');
      setValue(container, 'row', '1');

      expect(getByText('Preview is paused for large arrays.')).toBeInTheDocument();
      expect(await getLatestGeneratePreview()()).toBeNull();
      expect(mockGenerateSelectedElementArray).not.toHaveBeenCalled();

      await act(async () => {
        fireEvent.click(getByText('Create'));
      });
      expect(mockPopUp).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Create 501 copies? This may take a while.' }),
      );
      // Confirm then Cancel, as CONFIRM_CANCEL; Cancel has focus and is what Esc presses
      expect(mockPopUp.mock.calls[0][0].buttons).toMatchObject([
        { className: 'btn-default primary', label: 'Confirm' },
        { autoFocus: true, isDismiss: true, label: 'Cancel' },
      ]);
      expect(mockPopUp.mock.calls[0][0].buttons[0].autoFocus).toBeUndefined();
      expect(mockCommitPreview).not.toHaveBeenCalled();

      await act(async () => {
        mockPopUp.mock.calls[0][0].buttons[0].onClick();
      });
      expect(mockOpenSteppingProgress).toHaveBeenCalledWith(expect.objectContaining({ id: 'array-progress' }));
      expect(mockGenerateSelectedElementArray).toHaveBeenCalledWith(
        { dx: 680, dy: 220 },
        { column: 502, row: 1 },
        { addToHistory: false, onProgress: expect.any(Function) },
      );

      mockGenerateSelectedElementArray.mock.calls[0][2].onProgress(250, 501);
      expect(mockUpdateProgress).toHaveBeenCalledWith('array-progress', { percentage: 50 });
      expect(mockAddCommandToHistory).toHaveBeenCalledWith(cmd);
      expect(mockPopById).toHaveBeenCalledWith('array-progress');
      expect(onClose).toHaveBeenCalled();
    });

    test('creates nothing when the large-array question is cancelled', async () => {
      const onClose = jest.fn();
      const { container, getByText } = render(<ArrayModal onClose={onClose} />);

      setValue(container, 'column', '502');
      setValue(container, 'row', '1');

      await act(async () => {
        fireEvent.click(getByText('Create'));
      });
      await act(async () => {
        mockPopUp.mock.calls[0][0].buttons[1].onClick();
      });

      expect(mockCommitPreview).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      expect(getConfirmButton(getByText)).not.toBeDisabled();
    });

    test('counts every selected object', () => {
      mockGetSelectedElements.mockReturnValue([1, 2, 3].map(() => document.createElement('div')));

      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      // 3 objects x (13 x 13 - 1) = 504 new objects
      setValue(container, 'column', '13');
      setValue(container, 'row', '13');

      expect(getByText('Preview is paused for large arrays.')).toBeInTheDocument();
    });

    test('disables Confirm above 10,000 new objects and restores it below', () => {
      const { container, getByText, queryByText } = render(<ArrayModal onClose={jest.fn()} />);

      setValue(container, 'column', '300');
      setValue(container, 'row', '300');

      expect(getByText('Reduce the array to 10,000 new objects or fewer.')).toBeInTheDocument();
      expect(getConfirmButton(getByText)).toBeDisabled();

      setValue(container, 'column', '3');
      setValue(container, 'row', '3');

      expect(queryByText('Reduce the array to 10,000 new objects or fewer.')).not.toBeInTheDocument();
      expect(getConfirmButton(getByText)).not.toBeDisabled();
    });

    test('checks remembered values on reopen', () => {
      const { container, unmount } = render(<ArrayModal onClose={jest.fn()} />);

      setValue(container, 'column', '300');
      setValue(container, 'row', '300');
      unmount();

      const { getByText } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getConfirmButton(getByText)).toBeDisabled();
    });
  });

  test('commits with the Create button', async () => {
    const cmd = { isEmpty: () => false };
    const onClose = jest.fn();

    mockCommitPreview.mockResolvedValue(cmd);

    const { getByText } = render(<ArrayModal onClose={onClose} />);

    expect(getByText('Create').closest('button')).toHaveClass('ant-btn-primary');
    await act(async () => {
      fireEvent.click(getByText('Create'));
    });
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockCommitPreview).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledWith(cmd);
    expect(mockSetHasUnsavedChanges).toHaveBeenCalledWith(true);
    expect(onClose).toHaveBeenCalled();
  });

  test('keeps the canvas visible behind a click-blocking backdrop', () => {
    render(<ArrayModal onClose={jest.fn()} />);

    expect(mockDraggableModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ mask: true, maskClosable: false, styles: { mask: { background: 'transparent' } } }),
    );
  });

  describe('circular array', () => {
    const switchToCircular = (getByText: (text: string) => HTMLElement) => {
      fireEvent.click(getByText('Circular'));
    };

    test('opens on the rectangular form and switches with the segmented control', () => {
      const { container, getByText, queryByTestId } = render(<ArrayModal onClose={jest.fn()} />);

      expect(container.querySelector('.ant-segmented-item-selected')).toHaveTextContent('Rectangular');
      expect(queryByTestId('column')).toBeInTheDocument();
      expect(queryByTestId('count')).not.toBeInTheDocument();

      switchToCircular(getByText);

      expect(container.querySelector('.ant-segmented-item-selected')).toHaveTextContent('Circular');
      expect(queryByTestId('column')).not.toBeInTheDocument();
      expect(Array.from(container.querySelectorAll('label[for^="array-"]')).map((label) => label.textContent)).toEqual([
        'Count',
        'Center X',
        'Center Y',
        'Start Angle',
        'End Angle',
      ]);
      expect(getByText('Rotate Copies')).toBeInTheDocument();
      expect(getByText('Pick on Canvas')).toBeInTheDocument();
    });

    test('defaults to 8 objects over a full turn around the centre of the work area', () => {
      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);

      expect(getValue(container, 'count')).toBe('8');
      // work area 3000 × 2100 px = 300 × 210 mm
      expect(getValue(container, 'center-x')).toBe('150');
      expect(getValue(container, 'center-y')).toBe('105');
      expect(getValue(container, 'start-angle')).toBe('0');
      expect(getValue(container, 'end-angle')).toBe('360');
      expect(within(container).getByTestId('array-rotate-copies')).toBeChecked();
    });

    test('marks the circular preview centre in the selector overlay and removes it with the preview', () => {
      const { container, getByText, unmount } = render(
        <>
          <svg>
            <g id="selectorParentGroup" />
          </svg>
          <ArrayModal onClose={jest.fn()} />
        </>,
      );
      const marker = () => container.querySelector('#selectorParentGroup > circle');

      expect(marker()).toBeNull();
      switchToCircular(getByText);
      expect(marker()).toHaveAttribute('cx', '750');
      expect(marker()).toHaveAttribute('cy', '525');
      expect(marker()).toHaveAttribute('pointer-events', 'none');
      act(() => mockPickerState.onPick({ x: 600, y: 400 }));
      expect(marker()).toHaveAttribute('cx', '300');
      expect(marker()).toHaveAttribute('cy', '200');
      setValue(container, 'end-angle', '0');
      expect(marker()).toBeNull();
      setValue(container, 'end-angle', '90');
      expect(marker()).not.toBeNull();
      fireEvent.click(getByText('Rectangular'));
      expect(marker()).toBeNull();
      unmount();
    });

    test('commits the whole expression in the end angle field', () => {
      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      setValue(container, 'end-angle', '90+90');
      fireEvent.blur(within(container).getByTestId('end-angle'));
      expect(Number(getValue(container, 'end-angle'))).toBe(180);
    });

    test('blocks repeated angles but allows distinct multi-turn placements', () => {
      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      setValue(container, 'end-angle', '1440');
      expect(getByText('Create').closest('button')).toBeDisabled();
      setValue(container, 'count', '7');
      expect(getByText('Create').closest('button')).toBeEnabled();
    });

    test('does not remember the mode between openings', () => {
      const { getByText, unmount } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      unmount();

      const { queryByTestId } = render(<ArrayModal onClose={jest.fn()} />);

      expect(queryByTestId('column')).toBeInTheDocument();
    });

    test('passes the angles, centre and selection centre to the circular generator in canvas units', async () => {
      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      setValue(container, 'count', '5');
      setValue(container, 'end-angle', '180');
      fireEvent.click(within(container).getByTestId('array-rotate-copies'));

      await act(async () => {
        await getLatestGeneratePreview()();
      });

      expect(mockGenerateSelectedElementArray).not.toHaveBeenCalled();
      expect(mockGenerateCircularArray).toHaveBeenLastCalledWith(
        {
          angles: [45, 90, 135, 180],
          center: { x: 1500, y: 1050 },
          rotateCopies: false,
          selectionCenter: { x: 610, y: 390 },
        },
        { addToHistory: false, onProgress: undefined },
      );
    });

    test('restores the last valid center when leaving an unfinished coordinate', () => {
      const { container, getByTestId, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      setValue(container, 'center-x', '-');
      fireEvent.blur(getByTestId('center-x'));
      expect(getValue(container, 'center-x')).toBe('150');
    });

    test('shows the size of the whole circular array and warns outside the work area', () => {
      const { container, getByTestId, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      // a full turn of 2 about the selection's own centre: the box turned 180° is the same box
      setValue(container, 'count', '2');
      setValue(container, 'center-x', '61');
      setValue(container, 'center-y', '39');

      expect(getByTestId('array-status')).toHaveTextContent('Total size 102.00 × 58.00 mm');
      expect(getByTestId('array-status')).not.toHaveTextContent('outside');

      setValue(container, 'center-x', '0');

      expect(getByTestId('array-status')).toHaveTextContent('Total size 224.00 × 58.00 mm');
      expect(getByTestId('array-status')).toHaveTextContent('Part of the array is outside the work area.');
    });

    test.each(['1', '361', '3.5', 'oops'])('rejects an invalid typed circular count %s', async (count) => {
      const { container, getByTestId, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      setValue(container, 'count', count);
      expect(getConfirmButton(getByText)).toBeDisabled();
      expect(await getLatestGeneratePreview()()).toBeNull();
      fireEvent.blur(getByTestId('count'));
      expect(getConfirmButton(getByText)).toBeDisabled();
      setValue(container, 'count', '3');
      expect(getConfirmButton(getByText)).toBeEnabled();
    });

    test('keeps the first digit of a two-digit count while editing', () => {
      const { container, getByTestId, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      fireEvent.keyDown(getByTestId('count'), { key: '1' });
      setValue(container, 'count', '1');
      expect(getValue(container, 'count')).toBe('1');
      expect(getConfirmButton(getByText)).toBeDisabled();
      setValue(container, 'count', '12');
      expect(getValue(container, 'count')).toBe('12');
      expect(getConfirmButton(getByText)).toBeEnabled();
    });

    test('rejects an empty count and equal start and end angles', () => {
      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      setValue(container, 'count', '');

      expect(getByText('Enter a whole number from 2 to 360.')).toBeInTheDocument();
      expect(getConfirmButton(getByText)).toBeDisabled();

      setValue(container, 'count', '6');
      expect(getConfirmButton(getByText)).not.toBeDisabled();

      setValue(container, 'end-angle', '0');

      expect(getByText('The start and end angles must differ.')).toBeInTheDocument();
      expect(getConfirmButton(getByText)).toBeDisabled();
    });

    test('can recover from exceeding the circular copy limit with a large selection', () => {
      mockGetSelectedElements.mockReturnValue(
        Array.from({ length: 150 }, () => document.createElementNS('http://www.w3.org/2000/svg', 'rect')),
      );

      const { container, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      setValue(container, 'count', '360');
      expect(getByText('Reduce the array to 10,000 new objects or fewer.')).toBeInTheDocument();
      expect(getConfirmButton(getByText)).toBeDisabled();

      setValue(container, 'count', '3');
      expect(getConfirmButton(getByText)).toBeEnabled();
    });

    test('counts the new objects of a circular array for the large-array guard', () => {
      mockGetSelectedElements.mockReturnValue(
        Array.from({ length: 2 }, () => document.createElementNS('http://www.w3.org/2000/svg', 'rect')),
      );

      const { container, getByTestId, getByText } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      setValue(container, 'count', '251');

      // 2 objects × 250 copies = 500: not paused yet
      expect(getByTestId('array-status')).not.toHaveTextContent('Preview is paused');

      setValue(container, 'count', '252');

      expect(getByTestId('array-status')).toHaveTextContent('Preview is paused for large arrays.');
    });

    test('Pick on Canvas starts picking and a picked point fills the centre in the display unit', () => {
      const { container, getByText, rerender } = render(<ArrayModal onClose={jest.fn()} />);

      switchToCircular(getByText);
      fireEvent.click(getByText('Pick on Canvas'));

      expect(mockStartPicking).toHaveBeenCalledTimes(1);

      act(() => mockPickerState.onPick({ x: 1234.567, y: 89 }));

      expect(getValue(container, 'center-x')).toBe('123.46');
      expect(getValue(container, 'center-y')).toBe('8.9');

      mockPickerState.isPicking = true;
      rerender(<ArrayModal onClose={jest.fn()} />);

      expect(getByText('Click the canvas to set the center. Press Esc to stop.')).toBeInTheDocument();
      expect(mockDraggableModalProps).toHaveBeenLastCalledWith(
        expect.objectContaining({ wrapClassName: expect.stringContaining('picking') }),
      );
    });
  });
});
