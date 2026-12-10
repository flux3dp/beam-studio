import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockFontNameMap = new Map<string, string>();
const mockGetWebFontPreviewUrl = jest.fn();

jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  fontNameMap: mockFontNameMap,
}));

jest.mock('./fontHelper', () => ({
  getWebFontPreviewUrl: (...args: any[]) => mockGetWebFontPreviewUrl(...args),
}));

jest.mock('@core/app/icons/flux/FluxIcons', () => ({
  FluxPlus: () => <span data-testid="flux-plus" />,
}));

import { renderTextOptions } from './renderTextOptions';

describe('renderTextOptions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFontNameMap.clear();
  });

  test('should render the font name as text when there is no preview image', () => {
    mockGetWebFontPreviewUrl.mockReturnValue(null);
    mockFontNameMap.set('Noto Sans TC', '思源黑體 TC');

    const option = renderTextOptions('Noto Sans TC');
    const { container } = render(<>{option.label}</>);

    expect(option.value).toBe('Noto Sans TC');
    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('思源黑體 TC');
  });

  test('should render the preview image and keep history values', () => {
    mockGetWebFontPreviewUrl.mockReturnValue('https://example.com/preview/Arimo.png');

    const option = renderTextOptions('Arimo', true);
    const { container } = render(<>{option.label}</>);

    expect(option).toMatchObject({ family: 'Arimo', value: 'history-Arimo' });
    expect(container.querySelector('img')).toHaveAttribute('alt', 'Arimo');
    expect(container.querySelector('[data-testid="flux-plus"]')).toBeNull();
  });

  test('should show the display name when the preview image fails and keep the FLUX+ mark', () => {
    mockGetWebFontPreviewUrl.mockReturnValue('https://example.com/monotype/Fancy.png');
    mockFontNameMap.set('Fancy', 'Fancy Display');

    const option = renderTextOptions('Fancy');
    const { container } = render(<>{option.label}</>);

    fireEvent.error(container.querySelector('img')!);

    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('Fancy Display');
    expect(container.querySelector('div[style]')).toHaveStyle({ fontFamily: "'Fancy'" });
    expect(container.querySelector('[data-testid="flux-plus"]')).not.toBeNull();
  });

  test('should try again when the preview image changes', () => {
    mockGetWebFontPreviewUrl.mockReturnValue('https://example.com/preview/A.png');

    const { container, rerender } = render(<>{renderTextOptions('A').label}</>);

    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();

    mockGetWebFontPreviewUrl.mockReturnValue('https://example.com/preview/A-v2.png');
    rerender(<>{renderTextOptions('A').label}</>);

    expect(container.querySelector('img')).toHaveAttribute('src', 'https://example.com/preview/A-v2.png');
  });
});
