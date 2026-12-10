import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { setStorage } from '@core/app/stores/storageStore';

const mockGetSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: (...args: any[]) => mockGetSelectedElements(...args),
}));

const mockGetBBoxFromElements = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBoxFromElements: (...args: any[]) => mockGetBBoxFromElements(...args),
}));

const mockGenerateSelectedElementArray = jest.fn();

jest.mock('@core/app/svgedit/operations/clipboard', () => ({
  generateSelectedElementArray: (...args: any[]) => mockGenerateSelectedElementArray(...args),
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

jest.mock('@core/app/widgets/DraggableModal', () => ({ children, footer, title }: any) => (
  <div>
    <h1>{title}</h1>
    {children}
    {footer}
  </div>
));

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => false }));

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

const getValue = (container: HTMLElement, key: string) =>
  (container.querySelector(`[data-testid="${key}"]`) as HTMLInputElement).value;

describe('ArrayModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetArraySessionConfig();
    setStorage('default-units', 'mm');
    mockGetSelectedElements.mockReturnValue([document.createElementNS('http://www.w3.org/2000/svg', 'rect')]);
    mockGetBBoxFromElements.mockReturnValue({ height: 580, width: 1020, x: 100, y: 100 });
  });

  afterAll(() => {
    setStorage('default-units', 'mm');
  });

  describe('default spacing', () => {
    test('starts at the selection size plus 2 mm', () => {
      const { container } = render(<ArrayModal onClose={jest.fn()} />);

      expect(mockGetSelectedElements).toHaveBeenCalledWith(true);
      expect(mockGetBBoxFromElements).toHaveBeenCalledWith(expect.any(Array), { ignoreRotation: false });
      expect(getValue(container, 'column')).toBe('3');
      expect(getValue(container, 'row')).toBe('3');
      expect(getValue(container, 'dx')).toBe('104');
      expect(getValue(container, 'dy')).toBe('60');
    });

    test('converts to inch and rounds up to two decimals', () => {
      setStorage('default-units', 'inches');

      const { container } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(container, 'dx')).toBe('4.1');
      expect(getValue(container, 'dy')).toBe('2.37');
    });

    test('follows the rotated bbox', () => {
      mockGetBBoxFromElements.mockReturnValue({ height: 1020, width: 580, x: 100, y: 100 });

      const { container } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(container, 'dx')).toBe('60');
      expect(getValue(container, 'dy')).toBe('104');
    });

    test('gives a zero-width line just the 2 mm gap on that axis', () => {
      mockGetBBoxFromElements.mockReturnValue({ height: 300, width: 0, x: 100, y: 100 });

      const { container } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(container, 'dx')).toBe('2');
      expect(getValue(container, 'dy')).toBe('32');
    });

    test('falls back to 20 mm when the bbox cannot be measured', () => {
      mockGetBBoxFromElements.mockReturnValue({ height: Number.NaN, width: Number.NaN, x: 0, y: 0 });

      const { container } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(container, 'dx')).toBe('20');
      expect(getValue(container, 'dy')).toBe('20');
    });

    test('keeps values typed earlier in the session, including 0', () => {
      const { container, unmount } = render(<ArrayModal onClose={jest.fn()} />);

      fireEvent.change(container.querySelector('[data-testid="dx"]'), { target: { value: '0' } });
      fireEvent.change(container.querySelector('[data-testid="dy"]'), { target: { value: '10' } });
      unmount();

      mockGetBBoxFromElements.mockReturnValue({ height: 50, width: 50, x: 0, y: 0 });

      const { container: reopened } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(reopened, 'dx')).toBe('0');
      expect(getValue(reopened, 'dy')).toBe('10');
    });

    test('derives fresh values when the unit changed since', () => {
      const { container, unmount } = render(<ArrayModal onClose={jest.fn()} />);

      fireEvent.change(container.querySelector('[data-testid="dx"]'), { target: { value: '0' } });
      unmount();
      setStorage('default-units', 'inches');

      const { container: reopened } = render(<ArrayModal onClose={jest.fn()} />);

      expect(getValue(reopened, 'dx')).toBe('4.1');
    });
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
      { addToHistory: false },
    );
  });
});
