import React from 'react';

import { act, render } from '@testing-library/react';

import langEn from '@core/app/lang/en';
import langZhTw from '@core/app/lang/zh-tw';

let mockLang = langEn;

jest.mock('@core/helpers/useI18n', () => () => mockLang);

import FontPreview from './FontPreview';

const loaded = async () => {};
const makeFont = (variantCount: number, category: string) => ({
  category,
  family: 'Noto Sans',
  subsets: ['latin'],
  variants: Array.from({ length: variantCount }, (_, i) => `${i}`),
});

describe('FontPreview', () => {
  afterEach(() => {
    mockLang = langEn;
  });

  it('keeps a slow preview busy until the current sample has loaded, even if an earlier sample finishes', async () => {
    const previous = Object.getOwnPropertyDescriptor(document, 'fonts');
    const complete: Array<() => void> = [];
    const load = jest.fn(() => new Promise<void>((resolve) => complete.push(resolve)));
    const font = makeFont(1, 'serif');
    const view = (sample: string) => (
      <FontPreview font={font} isSelected loadFont={loaded} onClick={jest.fn()} previewText={sample} />
    );

    Object.defineProperty(document, 'fonts', { configurable: true, value: { load } });

    try {
      const { findByText, getByRole, getByText, queryByText, rerender } = render(view('First'));

      expect(queryByText(langEn.google_font_panel.loading_font)).toBeNull();
      await findByText(langEn.google_font_panel.loading_font);
      expect(getByRole('button')).toHaveAttribute('aria-busy', 'true');
      expect(getByRole('button')).toHaveAttribute('aria-pressed', 'true');
      expect(getByText(font.family)).toBeInTheDocument();

      rerender(view('中文'));
      await act(async () => complete[0]());
      expect(load).toHaveBeenLastCalledWith('32px "Noto Sans"', '中文');
      expect(getByRole('button')).toHaveAttribute('aria-busy', 'true');

      await act(async () => complete[1]());
      expect(getByRole('button')).not.toHaveAttribute('aria-busy');
      expect(getByText('中文')).toBeInTheDocument();
      expect(queryByText(langEn.google_font_panel.loading_font)).toBeNull();
    } finally {
      if (previous) Object.defineProperty(document, 'fonts', previous);
      else Reflect.deleteProperty(document, 'fonts');
    }
  });

  it('reports a failed stylesheet and lets the next preview recover', async () => {
    const load = jest.fn().mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValue(undefined);
    const font = makeFont(1, 'serif');
    const { findByText, getByRole, rerender } = render(
      <FontPreview font={font} isSelected={false} loadFont={load} onClick={jest.fn()} />,
    );

    await findByText(langEn.google_font_panel.load_error);
    expect(getByRole('button')).not.toHaveAttribute('aria-busy');
    rerender(<FontPreview font={font} isSelected={false} loadFont={load} onClick={jest.fn()} previewText="Retry" />);
    await findByText('Retry');
  });

  it('shows the style count and category in English', () => {
    const { getByText, rerender } = render(
      <FontPreview font={makeFont(18, 'sans-serif')} isSelected={false} loadFont={loaded} onClick={jest.fn()} />,
    );

    expect(getByText('18 styles · Sans-serif')).toBeInTheDocument();

    rerender(<FontPreview font={makeFont(1, 'serif')} isSelected={false} loadFont={loaded} onClick={jest.fn()} />);
    expect(getByText('1 style · Serif')).toBeInTheDocument();
  });

  it('translates the style count and category for Traditional Chinese', () => {
    mockLang = langZhTw;

    const { getByText } = render(
      <FontPreview font={makeFont(18, 'sans-serif')} isSelected={false} loadFont={loaded} onClick={jest.fn()} />,
    );

    expect(getByText('18 種樣式 · 無襯線')).toBeInTheDocument();
  });

  it('falls back to the raw category when it is unknown', () => {
    const { getByText } = render(
      <FontPreview font={makeFont(2, 'blackletter')} isSelected={false} loadFont={loaded} onClick={jest.fn()} />,
    );

    expect(getByText('2 styles · blackletter')).toBeInTheDocument();
  });

  it('shows the preview text instead of the sample sentence and falls back when it is blank', () => {
    const sample = 'The quick brown fox jumps over the lazy dog';
    const { getByText, queryByText, rerender } = render(
      <FontPreview
        font={makeFont(2, 'serif')}
        isSelected={false}
        loadFont={loaded}
        onClick={jest.fn()}
        previewText="Hello 雷射"
      />,
    );

    expect(getByText('Hello 雷射')).toBeInTheDocument();
    expect(queryByText(sample)).toBeNull();

    rerender(
      <FontPreview
        font={makeFont(2, 'serif')}
        isSelected={false}
        loadFont={loaded}
        onClick={jest.fn()}
        previewText="   "
      />,
    );
    expect(getByText(sample)).toBeInTheDocument();

    rerender(<FontPreview font={makeFont(2, 'serif')} isSelected={false} loadFont={loaded} onClick={jest.fn()} />);
    expect(getByText(sample)).toBeInTheDocument();
  });
});
