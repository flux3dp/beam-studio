import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  requestAvailableFontFamilies: () => ['Noto Sans'],
  requestFontsOfTheFontFamily: () => [{ style: 'Regular' }],
}));
jest.mock('@core/app/widgets/AntdSelect', () => () => null);
jest.mock('@core/helpers/fonts/renderTextOptions', () => ({
  fontFamilySelectFilterOption: jest.fn(),
  renderTextOptions: (value: string) => ({ label: value, value }),
}));

import BarcodeGenerator from './BarcodeGenerator';
import { defaultOptions } from './BarcodePreview';

const renderGenerator = (props: Partial<React.ComponentProps<typeof BarcodeGenerator>> = {}) =>
  render(<BarcodeGenerator isInvert={false} setIsInvert={jest.fn()} setText={jest.fn()} text="" {...props} />);

describe('test BarcodeGenerator', () => {
  it('starts 30 mm tall and reports the rendered artwork size', () => {
    const onArtworkSizeChange = jest.fn();

    renderGenerator({ onArtworkSizeChange, text: '12345' });

    // 30 mm bars plus the 10 mm margin above and below
    expect(document.querySelector('#barcode')).toHaveAttribute('height', '50px');
    expect(onArtworkSizeChange).toHaveBeenLastCalledWith({
      height: 50,
      width: Number.parseFloat(document.querySelector('#barcode')!.getAttribute('width')!),
    });
  });

  it('reports no artwork for empty or invalid content', () => {
    const onArtworkSizeChange = jest.fn();
    const { rerender } = renderGenerator({ onArtworkSizeChange });

    expect(onArtworkSizeChange).toHaveBeenLastCalledWith(null);
    rerender(
      <BarcodeGenerator
        isInvert={false}
        onArtworkSizeChange={onArtworkSizeChange}
        setIsInvert={jest.fn()}
        setText={jest.fn()}
        text="12345"
      />,
    );
    expect(onArtworkSizeChange).toHaveBeenLastCalledWith(expect.objectContaining({ height: 50 }));
    // CODE128 cannot encode characters outside ASCII
    rerender(
      <BarcodeGenerator
        isInvert={false}
        onArtworkSizeChange={onArtworkSizeChange}
        setIsInvert={jest.fn()}
        setText={jest.fn()}
        text="中文"
      />,
    );
    expect(onArtworkSizeChange).toHaveBeenLastCalledWith(null);
  });

  it('shows the artwork size under the preview in the document unit', () => {
    const { rerender } = renderGenerator({ artworkSize: { height: 50, width: 127 }, text: '12345' });

    expect(screen.getByText('Artwork size: 127 × 50 mm')).toHaveAttribute('aria-live', 'polite');
    rerender(
      <BarcodeGenerator
        artworkSize={{ height: 50.8, width: 127 }}
        isInch
        isInvert={false}
        setIsInvert={jest.fn()}
        setText={jest.fn()}
        text="12345"
      />,
    );
    expect(screen.getByText('Artwork size: 5 × 2 in')).toBeInTheDocument();
  });

  it('asks for numbers or text', () => {
    renderGenerator();

    expect(screen.getByPlaceholderText('Enter numbers or text')).toBeInTheDocument();
  });

  it('rejects a zero-height preview and identifies the negative text margin', () => {
    const onArtworkSizeChange = jest.fn();

    renderGenerator({
      onArtworkSizeChange,
      options: { ...defaultOptions, displayValue: true, textMargin: -80 },
      text: 'ABC',
    });

    expect(onArtworkSizeChange).toHaveBeenLastCalledWith(null);
    expect(screen.getByText(/Text Margin .*Enter a size greater than zero/)).toBeVisible();
  });
});

test('ordinary imports measure the groups without the quiet zone and restore the preview background', () => {
  const prototype = SVGSVGElement.prototype;
  const original = Object.getOwnPropertyDescriptor(prototype, 'getBBox');
  const onArtworkSizeChange = jest.fn();

  Object.defineProperty(prototype, 'getBBox', {
    configurable: true,
    value(this: SVGSVGElement) {
      return this.firstElementChild?.tagName === 'g' ? { height: 12.5, width: 85 } : { height: 0, width: 0 };
    },
  });
  try {
    const options = { ...defaultOptions, height: 12.5, width: 1.25 };
    const { unmount } = renderGenerator({ onArtworkSizeChange, options, text: 'ABC' });

    expect(onArtworkSizeChange).toHaveBeenLastCalledWith({ height: 12.5, width: 85 });
    expect(document.querySelector('#barcode')?.firstElementChild?.tagName).toBe('rect');
    unmount();
    renderGenerator({ isInvert: true, onArtworkSizeChange, options, text: 'ABC' });
    expect(onArtworkSizeChange).toHaveBeenLastCalledWith({ height: 32.5, width: 105 });
  } finally {
    if (original) Object.defineProperty(prototype, 'getBBox', original);
    else Reflect.deleteProperty(prototype, 'getBBox');
  }
});

test('a cleared caption size never sends null to JsBarcode', () => {
  const onOptionsChange = jest.fn();

  renderGenerator({ onOptionsChange, options: { ...defaultOptions, displayValue: true, fontSize: 24 }, text: 'ABC' });

  const input = screen.getByDisplayValue('24');

  fireEvent.change(input, { target: { value: '' } });
  fireEvent.blur(input);
  expect(input).toHaveValue('24');
  expect(onOptionsChange).not.toHaveBeenCalled();
});

test('rejects a positive-height inverted preview when caption spacing cuts into the bars', () => {
  const onArtworkSizeChange = jest.fn();

  renderGenerator({
    isInvert: true,
    onArtworkSizeChange,
    options: { ...defaultOptions, displayValue: true, textMargin: -40 },
    text: '123456',
  });
  expect(document.querySelector('#barcode')).toHaveAttribute('height', '30px');
  expect(onArtworkSizeChange).toHaveBeenLastCalledWith(null);
});

test.each([
  ['EAN13', '5901234123457'],
  ['EAN8', '12345670'],
  ['UPC', '123456789012'],
])('shows the effective %s caption size when the bar width limits it', (format, text) => {
  const { container } = renderGenerator({
    options: { ...defaultOptions, displayValue: true, fontSize: 35, format, width: 2 },
    text,
  });
  const captions = Array.from(container.querySelectorAll('#barcode text')).filter((el) => el.textContent);

  expect(captions.length).toBeGreaterThan(0);
  expect(screen.getByDisplayValue('20')).toHaveAttribute('aria-valuemax', '20');
  for (const caption of captions) expect(caption.getAttribute('style')).toContain('20px');
});

test.each([
  ['pharmacode', '45.2'],
  ['pharmacode', '45x'],
  ['CODE128', 'CAFÉ'],
  ['CODE128B', 'É'],
])('rejects unsupported literal %s content %s without leaving a stale preview', (format, value) => {
  const onArtworkSizeChange = jest.fn();
  const options = { ...defaultOptions, format };
  const generator = (text: string) => (
    <BarcodeGenerator
      isInvert={false}
      onArtworkSizeChange={onArtworkSizeChange}
      options={options}
      setIsInvert={jest.fn()}
      setText={jest.fn()}
      text={text}
    />
  );
  const { container, rerender } = render(generator('45'));

  expect(container.querySelector('#barcode g rect')).not.toBeNull();
  rerender(generator(value));
  expect(onArtworkSizeChange).toHaveBeenLastCalledWith(null);
  expect(container.querySelector('#barcode g rect')).toBeNull();
  rerender(generator('45'));
  expect(onArtworkSizeChange).toHaveBeenLastCalledWith(expect.objectContaining({ height: 50 }));
});
