import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

const mockDefaultBoxData = {
  cover: true,
  depth: 80,
  height: 80,
  joint: 'finger',
  sheetThickness: 3,
  teethLength: 40,
  tSlotCount: 0,
  tSlotDiameter: 3,
  tSlotLength: 16,
  volume: 'outer',
  width: 80,
};
const mockDefaultExportOptions = { compRadius: 0.1, joinOutput: false, textLabel: false };
const mockReset = jest.fn();
const mockStoreState = {
  boxData: mockDefaultBoxData,
  exportOptions: mockDefaultExportOptions,
  otherBox: undefined as undefined | { width: number },
  reset: () => mockReset(),
  setBoxData: jest.fn(),
};

jest.mock('@core/app/stores/boxgenStore', () => ({
  DEFAULT_EXPORT_OPTIONS: mockDefaultExportOptions,
  getInitialBoxData: () => mockDefaultBoxData,
  getInitialPrismData: () => ({ width: 40 }),
  useBoxgenStore: jest.fn((selector?: (state: unknown) => unknown) =>
    selector ? selector(mockStoreState) : mockStoreState,
  ),
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

jest.mock('@core/app/widgets/DraggableModal', () => ({ children, footer, maskClosable, onCancel, title }: any) => (
  <div data-mask-closable={String(maskClosable)} data-testid="draggable-modal">
    <div>title: {title}</div>
    <div>{children}</div>
    <div>{footer}</div>
    <button onClick={onCancel} type="button">
      close
    </button>
  </div>
));

jest.mock('./BoxCanvas', () => () => <div data-testid="mock-canvas">mock-canvas</div>);
jest.mock('./BoxSelector', () => () => <div data-testid="mock-box-selector">mock-box-selector</div>);
jest.mock('./Controller', () => () => <div data-testid="mock-box-controller">mock-box-controller</div>);
jest.mock('./ExportButton', () => ({ onClose }: { onClose: () => void }) => (
  <button data-testid="mock-export-button" onClick={onClose} type="button">
    mock-export-button
  </button>
));

const mockOnClose = jest.fn();

import Boxgen from './Boxgen';

describe('test Boxgen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStoreState.boxData = mockDefaultBoxData;
    mockStoreState.otherBox = undefined;
    mockStoreState.exportOptions = mockDefaultExportOptions;
  });

  test('should render correctly', () => {
    const { container } = render(<Boxgen onClose={mockOnClose} />);

    expect(container).toMatchSnapshot();
  });

  test('should not close when the mask is clicked', () => {
    const { getByTestId } = render(<Boxgen onClose={mockOnClose} />);

    expect(getByTestId('draggable-modal')).toHaveAttribute('data-mask-closable', 'false');
  });

  test('should call onClose when close button is clicked', async () => {
    const { getByText } = render(<Boxgen onClose={mockOnClose} />);

    fireEvent.click(getByText('Cancel'));
    await waitFor(() => expect(mockOnClose).toHaveBeenCalledTimes(1));
  });

  test('should call onClose when export button is clicked', async () => {
    const { getByTestId } = render(<Boxgen onClose={mockOnClose} />);

    const exportButton = getByTestId('mock-export-button');

    fireEvent.click(exportButton);
    await waitFor(() => expect(mockOnClose).toHaveBeenCalledTimes(1));
  });

  test('disables Reset to default while the box and layout choices are the defaults', () => {
    const { getByText } = render(<Boxgen onClose={mockOnClose} />);

    expect(getByText('Reset to default').closest('button')).toBeDisabled();
  });

  test('keeps reset available when the hidden prism has edits', () => {
    mockStoreState.otherBox = { width: 31 };

    const { getByText } = render(<Boxgen onClose={mockOnClose} />);

    expect(getByText('Reset to default').closest('button')).toBeEnabled();
  });

  test('resets the box and the layout choices after confirmation', () => {
    mockStoreState.exportOptions = { ...mockDefaultExportOptions, textLabel: true };

    const { getByText } = render(<Boxgen onClose={mockOnClose} />);

    fireEvent.click(getByText('Reset to default'));
    expect(mockPopUp).toHaveBeenCalledTimes(1);

    const [{ buttons, message }] = mockPopUp.mock.calls[0];

    expect(message).toBe('Reset the current settings to their defaults?');
    expect(buttons.map(({ label }) => label)).toEqual(['Cancel', 'Reset to default']);
    expect(buttons[0]).toMatchObject({ autoFocus: true, isDismiss: true });
    buttons[0].onClick();
    expect(mockReset).not.toHaveBeenCalled();
    buttons[1].onClick();
    expect(mockReset).toHaveBeenCalledTimes(1);
    expect(mockOnClose).not.toHaveBeenCalled();
  });
});
