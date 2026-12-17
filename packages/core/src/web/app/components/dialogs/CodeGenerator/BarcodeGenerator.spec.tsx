import React from 'react';

import { render, screen } from '@testing-library/react';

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
