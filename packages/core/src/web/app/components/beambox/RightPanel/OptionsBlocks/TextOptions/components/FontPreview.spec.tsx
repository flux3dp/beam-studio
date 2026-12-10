import React from 'react';

import { render } from '@testing-library/react';

import langEn from '@core/app/lang/en';
import langZhTw from '@core/app/lang/zh-tw';

let mockLang = langEn;

jest.mock('@core/helpers/useI18n', () => () => mockLang);

import FontPreview from './FontPreview';

const makeFont = (variantCount: number, category: string) =>
  ({
    category,
    family: 'Noto Sans',
    subsets: ['latin'],
    variants: Array.from({ length: variantCount }, (_, i) => `${i}`),
  }) as any;

describe('FontPreview', () => {
  afterEach(() => {
    mockLang = langEn;
  });

  it('shows the style count and category in English', () => {
    const { getByText, rerender } = render(
      <FontPreview font={makeFont(18, 'sans-serif')} isSelected={false} onClick={jest.fn()} />,
    );

    expect(getByText('18 styles | Sans-serif')).toBeInTheDocument();

    rerender(<FontPreview font={makeFont(1, 'serif')} isSelected={false} onClick={jest.fn()} />);
    expect(getByText('1 style | Serif')).toBeInTheDocument();
  });

  it('translates the style count and category for Traditional Chinese', () => {
    mockLang = langZhTw;

    const { getByText } = render(
      <FontPreview font={makeFont(18, 'sans-serif')} isSelected={false} onClick={jest.fn()} />,
    );

    expect(getByText('18 種樣式 | 無襯線')).toBeInTheDocument();
  });

  it('falls back to the raw category when it is unknown', () => {
    const { getByText } = render(
      <FontPreview font={makeFont(2, 'blackletter')} isSelected={false} onClick={jest.fn()} />,
    );

    expect(getByText('2 styles | blackletter')).toBeInTheDocument();
  });

  it('shows the preview text instead of the sample sentence and falls back when it is blank', () => {
    const sample = 'Everyone has the right to freedom of thought, conscience and religion; this right includes freedom';
    const { getByText, queryByText, rerender } = render(
      <FontPreview font={makeFont(2, 'serif')} isSelected={false} onClick={jest.fn()} previewText="Hello 雷射" />,
    );

    expect(getByText('Hello 雷射')).toBeInTheDocument();
    expect(queryByText(sample)).toBeNull();

    rerender(<FontPreview font={makeFont(2, 'serif')} isSelected={false} onClick={jest.fn()} previewText="   " />);
    expect(getByText(sample)).toBeInTheDocument();

    rerender(<FontPreview font={makeFont(2, 'serif')} isSelected={false} onClick={jest.fn()} />);
    expect(getByText(sample)).toBeInTheDocument();
  });
});
