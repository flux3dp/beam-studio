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
jest.mock('@core/helpers/variableText', () => ({
  isVariableTextSupported: () => false,
  setVariableCodeData: jest.fn(),
}));
jest.mock('@core/implementations/browser', () => ({ open: jest.fn() }));

const mockSvgElement = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

const MockGenerator = ({ ref, setText }: any) => {
  useImperativeHandle(ref, () => ({ getElem: () => mockSvgElement, getProps: () => ({}) }));

  return <button onClick={() => setText('hello')}>set-text</button>;
};

jest.mock('./QRCodeGenerator', () => (props: any) => <MockGenerator {...props} />);
jest.mock('./BarcodeGenerator', () => (props: any) => <MockGenerator {...props} />);

const mockImportQrCodeSvgElement = jest.fn();

jest.mock('./svgOperation', () => ({
  importBarcodeSvgElement: jest.fn(),
  importQrCodeSvgElement: (...args: unknown[]) => mockImportQrCodeSvgElement(...args),
}));

const mockSelectOnly = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  selectOnly: (...args: unknown[]) => mockSelectOnly(...args),
}));

import CodeGenerator from './index';

describe('CodeGenerator', () => {
  it('does not close when the mask is clicked', () => {
    const { getByTestId } = render(<CodeGenerator onClose={jest.fn()} />);

    expect(getByTestId('draggable-modal')).toHaveAttribute('data-mask-closable', 'false');
  });

  it('selects the imported code element before closing', async () => {
    const imported = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    const onClose = jest.fn();

    mockImportQrCodeSvgElement.mockResolvedValue(imported);

    const { getByText } = render(<CodeGenerator onClose={onClose} />);

    fireEvent.click(getByText('set-text'));
    await act(async () => {
      fireEvent.click(getByText('Import to Canvas'));
    });

    expect(mockImportQrCodeSvgElement).toHaveBeenCalledTimes(1);
    expect(mockSelectOnly).toHaveBeenCalledTimes(1);
    expect(mockSelectOnly).toHaveBeenCalledWith([imported], true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
