import React, { useImperativeHandle } from 'react';

import { act, fireEvent, render } from '@testing-library/react';

jest.mock('@core/app/widgets/DraggableModal', () => ({ children, footer, maskClosable }: any) => (
  <div data-mask-closable={String(maskClosable)} data-testid="draggable-modal">
    {children}
    {footer}
  </div>
));
jest.mock('@core/app/widgets/AntdSelect', () => () => null);
jest.mock('@core/helpers/hooks/useWorkarea', () => () => 'fbm1');

const mockSetVariableCodeData = jest.fn();
const mockSupportsVariable = jest.fn();

jest.mock('@core/app/widgets/UnitInput', () => ({ onChange }: { onChange: (value: number) => void }) => (
  <>
    <button onClick={() => onChange(4)}>offset-four</button>
    <button onClick={() => onChange(0)}>offset-zero</button>
  </>
));

jest.mock('@core/helpers/variableText', () => ({
  isVariableTextSupported: () => mockSupportsVariable(),
  setVariableCodeData: (...args: unknown[]) => mockSetVariableCodeData(...args),
}));
jest.mock('@core/implementations/browser', () => ({ open: jest.fn() }));

const mockLengthUnit = { decimal: 2, unit: 'mm', unitRatio: 1 };

jest.mock('@core/app/components/boxgen/useBoxgenWorkarea', () => () => ({
  lengthUnit: mockLengthUnit,
  workarea: { canvasHeight: 210, canvasWidth: 300, label: 'beamo', value: 'fbm1' },
}));

const mockSetSvgElemSize = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (globalSVG: unknown) => void) =>
    callback({ Canvas: { setSvgElemSize: (...args: unknown[]) => mockSetSvgElemSize(...args) } }),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

const mockBatchCommand = { addSubCommand: jest.fn(), isEmpty: () => false, unapply: jest.fn() };

jest.mock('@core/app/svgedit/history/HistoryCommandFactory', () => ({
  createBatchCommand: () => mockBatchCommand,
}));

const mockSvgElement = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
const mockGeneratorProps = jest.fn();

const MockGenerator = (props: any) => {
  const { onArtworkSizeChange, onSideLengthChange, ref, setText, tabSlot } = props;

  mockGeneratorProps(props);
  useImperativeHandle(ref, () => ({ getElem: () => mockSvgElement, getProps: () => ({}) }));

  return (
    <>
      {tabSlot}
      {props.variableSettings}
      <button onClick={() => setText('hello')}>set-text</button>
      {onSideLengthChange && <button onClick={() => onSideLengthChange(25.4)}>set-one-inch</button>}
      {onSideLengthChange && <button onClick={() => onSideLengthChange(400)}>set-too-long</button>}
      {onArtworkSizeChange && (
        <button onClick={() => onArtworkSizeChange({ height: 50, width: 120 })}>render-barcode</button>
      )}
      {onArtworkSizeChange && (
        <button onClick={() => onArtworkSizeChange({ height: 255, width: 378 })}>large-barcode</button>
      )}
      {onArtworkSizeChange && <button onClick={() => onArtworkSizeChange(null)}>invalid-barcode</button>}
    </>
  );
};

jest.mock('./QRCodeGenerator', () => (props: any) => <MockGenerator {...props} />);
jest.mock('./BarcodeGenerator', () => (props: any) => <MockGenerator {...props} />);

const mockImportQrCodeSvgElement = jest.fn();
const mockImportBarcodeSvgElement = jest.fn();

jest.mock('./svgOperation', () => ({
  importBarcodeSvgElement: (...args: unknown[]) => mockImportBarcodeSvgElement(...args),
  importQrCodeSvgElement: (...args: unknown[]) => mockImportQrCodeSvgElement(...args),
}));

const mockPlaceNewContent = jest.fn();

jest.mock('@core/app/svgedit/operations/placeNewContent', () => ({
  __esModule: true,
  default: (...args: unknown[]) => mockPlaceNewContent(...args),
}));

const mockSelectOnly = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  selectOnly: (...args: unknown[]) => mockSelectOnly(...args),
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

import { forgetAllSettings } from '@core/app/components/Generators/rememberedSettings';

import CodeGenerator from './index';

describe('CodeGenerator', () => {
  const imported = document.createElementNS('http://www.w3.org/2000/svg', 'use');

  beforeEach(() => {
    jest.clearAllMocks();
    forgetAllSettings();
    mockSupportsVariable.mockReturnValue(false);
    mockLengthUnit.unit = 'mm';
    mockImportQrCodeSvgElement.mockResolvedValue(imported);
    mockImportBarcodeSvgElement.mockResolvedValue(imported);
    mockSetSvgElemSize.mockImplementation((type: string) => ({ isEmpty: () => false, type }));
  });

  it('imports a QR code only once while an asynchronous import is pending', async () => {
    const { getByText } = render(<CodeGenerator onClose={jest.fn()} />);

    fireEvent.click(getByText('set-text'));
    await act(async () => {
      fireEvent.click(getByText('Import to Canvas'));
      fireEvent.click(getByText('Import to Canvas'));
    });
    expect(mockImportQrCodeSvgElement).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  it('allows a variable QR sequence offset to be reset to zero', async () => {
    mockSupportsVariable.mockReturnValue(true);

    const { getByRole, getByText } = render(<CodeGenerator onClose={jest.fn()} />);

    fireEvent.click(getByText('set-text'));
    fireEvent.click(getByRole('switch'));
    fireEvent.click(getByText('offset-four'));
    fireEvent.click(getByText('offset-zero'));
    await act(async () => {
      fireEvent.click(getByText('Import to Canvas'));
    });
    expect(mockSetVariableCodeData.mock.calls[0][2]).toBe(0);
  });

  it('requires a fresh barcode preview after leaving and returning to its tab', () => {
    const { getByText } = render(<CodeGenerator onClose={jest.fn()} />);

    fireEvent.click(getByText('Barcode'));
    fireEvent.click(getByText('set-text'));
    fireEvent.click(getByText('render-barcode'));
    fireEvent.click(getByText('QR Code'));
    fireEvent.click(getByText('Barcode'));
    expect(getByText('Import to Canvas').closest('button')).toBeDisabled();
  });

  it('keeps the draft and history intact when the SVG import returns no element', async () => {
    mockImportQrCodeSvgElement.mockResolvedValueOnce(undefined);

    const close = jest.fn();
    const { getByText } = render(<CodeGenerator onClose={close} />);

    fireEvent.click(getByText('set-text'));
    await act(async () => {
      fireEvent.click(getByText('Import to Canvas'));
    });
    expect(close).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(getByText('Unable to load SVG data')).toBeVisible();
    await act(async () => {
      fireEvent.click(getByText('Import to Canvas'));
    });
    expect(close).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  it('does not close when the mask is clicked', () => {
    const { getByTestId } = render(<CodeGenerator onClose={jest.fn()} />);

    expect(getByTestId('draggable-modal')).toHaveAttribute('data-mask-closable', 'false');
  });

  it('selects the imported code element before closing', async () => {
    const onClose = jest.fn();

    const { getByText } = render(<CodeGenerator onClose={onClose} />);

    fireEvent.click(getByText('set-text'));
    await act(async () => {
      fireEvent.click(getByText('Import to Canvas'));
    });

    expect(mockImportQrCodeSvgElement).toHaveBeenCalledTimes(1);
    expect(mockSelectOnly).toHaveBeenLastCalledWith([imported], true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('scales a QR code to 30 mm by default, in the same undo step as its import', async () => {
    const { getByText } = render(<CodeGenerator onClose={jest.fn()} />);

    expect(mockGeneratorProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ isInch: false, isSideLengthValid: true, maxSideLength: 210, sideLength: 30 }),
    );
    fireEvent.click(getByText('set-text'));
    await act(async () => {
      fireEvent.click(getByText('Import to Canvas'));
    });

    expect(mockImportQrCodeSvgElement).toHaveBeenCalledWith(mockSvgElement, false, { batchCmd: mockBatchCommand });
    expect(mockSetSvgElemSize).toHaveBeenCalledTimes(2);
    expect(mockSetSvgElemSize).toHaveBeenNthCalledWith(1, 'width', 300);
    expect(mockSetSvgElemSize).toHaveBeenNthCalledWith(2, 'height', 300);
    expect(mockBatchCommand.addSubCommand).toHaveBeenCalledTimes(2);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledWith(mockBatchCommand);
    // placed in view after scaling, in the same undo step, then selected
    expect(mockPlaceNewContent).toHaveBeenCalledTimes(1);
    expect(mockPlaceNewContent).toHaveBeenCalledWith([imported], mockBatchCommand);
    expect(mockSetSvgElemSize.mock.invocationCallOrder[1]).toBeLessThan(
      mockPlaceNewContent.mock.invocationCallOrder[0],
    );
    expect(mockPlaceNewContent.mock.invocationCallOrder[0]).toBeLessThan(
      mockAddCommandToHistory.mock.invocationCallOrder[0],
    );
    expect(mockAddCommandToHistory.mock.invocationCallOrder[0]).toBeLessThan(
      mockSelectOnly.mock.invocationCallOrder.at(-1)!,
    );
  });

  it('places nothing when cancelled', () => {
    const onClose = jest.fn();
    const { getByText } = render(<CodeGenerator onClose={onClose} />);

    fireEvent.click(getByText('set-text'));
    fireEvent.click(getByText('Cancel'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockPlaceNewContent).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  it('scales a QR code to the side length entered in inches', async () => {
    mockLengthUnit.unit = 'inch';

    const { getByText } = render(<CodeGenerator onClose={jest.fn()} />);

    fireEvent.click(getByText('set-text'));
    fireEvent.click(getByText('set-one-inch'));
    await act(async () => {
      fireEvent.click(getByText('Import to Canvas'));
    });

    expect(mockSetSvgElemSize).toHaveBeenNthCalledWith(1, 'width', 254);
    expect(mockSetSvgElemSize).toHaveBeenNthCalledWith(2, 'height', 254);
  });

  it('disables Import while the side length is out of range', () => {
    const { getByText } = render(<CodeGenerator onClose={jest.fn()} />);

    fireEvent.click(getByText('set-text'));
    expect(getByText('Import to Canvas').closest('button')).not.toBeDisabled();
    fireEvent.click(getByText('set-too-long'));
    expect(getByText('Import to Canvas').closest('button')).toBeDisabled();
    expect(mockGeneratorProps).toHaveBeenLastCalledWith(expect.objectContaining({ isSideLengthValid: false }));
  });

  it('warns about oversized artwork while allowing an intentional import', () => {
    const { getByText, queryByText } = render(<CodeGenerator onClose={jest.fn()} />);

    fireEvent.click(getByText('Barcode'));
    fireEvent.click(getByText('set-text'));
    fireEvent.click(getByText('large-barcode'));
    expect(getByText(/outside the work area/)).toBeInTheDocument();
    expect(getByText('Import to Canvas').closest('button')).toBeEnabled();
    fireEvent.click(getByText('render-barcode'));
    expect(queryByText(/outside the work area/)).not.toBeInTheDocument();
  });

  it('imports a barcode unscaled and only while it renders', async () => {
    const { getByText } = render(<CodeGenerator onClose={jest.fn()} />);

    fireEvent.click(getByText('Barcode'));
    fireEvent.click(getByText('set-text'));
    expect(getByText('Import to Canvas').closest('button')).toBeDisabled();
    fireEvent.click(getByText('render-barcode'));
    expect(getByText('Import to Canvas').closest('button')).not.toBeDisabled();
    fireEvent.click(getByText('invalid-barcode'));
    expect(getByText('Import to Canvas').closest('button')).toBeDisabled();
    fireEvent.click(getByText('render-barcode'));
    await act(async () => {
      fireEvent.click(getByText('Import to Canvas'));
    });

    expect(mockImportBarcodeSvgElement).toHaveBeenCalledWith(mockSvgElement, false, { batchCmd: mockBatchCommand });
    expect(mockSetSvgElemSize).not.toHaveBeenCalled();
    expect(mockPlaceNewContent).toHaveBeenCalledWith([imported], mockBatchCommand);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  it('reopens with the settings of the last import, not with cancelled edits', async () => {
    const first = render(<CodeGenerator onClose={jest.fn()} />);

    expect(mockGeneratorProps).toHaveBeenLastCalledWith(expect.objectContaining({ errorLevel: 'M', text: '' }));
    fireEvent.click(first.getByText('set-text'));
    fireEvent.click(first.getByText('set-one-inch'));
    await act(async () => {
      fireEvent.click(first.getByText('Import to Canvas'));
    });
    first.unmount();

    const second = render(<CodeGenerator onClose={jest.fn()} />);

    expect(mockGeneratorProps).toHaveBeenLastCalledWith(expect.objectContaining({ sideLength: 25.4, text: 'hello' }));
    fireEvent.click(second.getByText('set-too-long'));
    fireEvent.click(second.getByText('Cancel'));
    second.unmount();

    render(<CodeGenerator onClose={jest.fn()} />);
    expect(mockGeneratorProps).toHaveBeenLastCalledWith(expect.objectContaining({ sideLength: 25.4, text: 'hello' }));
  });

  it('resets the tab to its factory values after confirmation', () => {
    const { getByText } = render(<CodeGenerator onClose={jest.fn()} />);

    expect(getByText('Reset to default').closest('button')).toBeDisabled();
    fireEvent.click(getByText('set-text'));
    fireEvent.click(getByText('set-one-inch'));
    fireEvent.click(getByText('Reset to default'));

    const [{ buttons }] = mockPopUp.mock.calls[0];

    act(() => buttons[1].onClick());

    expect(mockGeneratorProps).toHaveBeenLastCalledWith(expect.objectContaining({ sideLength: 30, text: '' }));
    expect(getByText('Reset to default').closest('button')).toBeDisabled();
    expect(mockImportQrCodeSvgElement).not.toHaveBeenCalled();
  });
});
