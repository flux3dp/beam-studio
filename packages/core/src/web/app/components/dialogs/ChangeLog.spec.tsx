import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import ChangeLog from './ChangeLog';

const mockOpen = jest.fn();
const mockGetActiveLang = jest.fn();

jest.mock('@core/helpers/i18n', () => {
  const langEn = jest.requireActual('@core/app/lang/en').default;

  return {
    __esModule: true,
    default: { getActiveLang: () => mockGetActiveLang(), lang: langEn },
    getActiveLang: () => mockGetActiveLang(),
  };
});

jest.mock('@core/implementations/browser', () => ({
  open: (...args) => mockOpen(...args),
}));

jest.mock('@core/implementations/changelog', () => ({
  CHANGES_EN: {
    added: [
      'Enhance the "Sharpen" function. High-quality photo engraving and make photos engrave result more detailed.',
      'Added "Rate for Beam Studio" function.',
    ],
    changed: ['changed: 1', 'changed: 2'],
    fixed: [
      'Increase the speed of import the SVG file.',
      'Increase the speed of the "Disassemble" function.',
      { desktopOnly: true, text: 'Fixed the installer on Windows.' },
    ],
  },
  CHANGES_TW: {
    added: ['提升「銳化」功能，高品質照片雕刻，讓照片更細緻與立體感。', '新增 為 Beam Studio 評分功能。'],
    changed: [
      '移除偏好設定內「文字路徑計算優化」設定，並且預設開啟。',
      '更改物件群組後圖層歸屬邏輯。\n- 當選取物件圖層一致時，群組後的新物件會在原圖層。\n- 當選取物件圖層不一致時，群組後的新物件會建立在選取物件中的最上層。',
    ],
    fixed: [
      '提升匯入 SVG 檔案的速度。',
      '提升「解散圖檔」的速度。',
      { desktopOnly: true, text: '修正 Windows 安裝程式。' },
    ],
  },
}));

window.FLUX.version = '1.2.3';

describe('test ChangeLog', () => {
  beforeEach(() => {
    mockGetActiveLang.mockReturnValue('en');
  });

  it('should render correctly', () => {
    const onClose = jest.fn();
    const { baseElement, getByText } = render(<ChangeLog onClose={onClose} />);

    expect(baseElement).toMatchSnapshot();

    fireEvent.click(getByText('OK'));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('See Older Versions'));
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenLastCalledWith('https://support.flux3dp.com/hc/en-us/sections/360000421876');
  });

  it('should show the Traditional Chinese log when the active language is zh-tw but not saved in storage', () => {
    mockGetActiveLang.mockReturnValue('zh-tw');

    const { queryByText } = render(<ChangeLog onClose={jest.fn()} />);

    expect(queryByText('提升匯入 SVG 檔案的速度。')).toBeInTheDocument();
    expect(queryByText('Increase the speed of import the SVG file.')).not.toBeInTheDocument();
  });

  it('should show the English log when the active language is en', () => {
    const { queryByText } = render(<ChangeLog onClose={jest.fn()} />);

    expect(queryByText('Increase the speed of import the SVG file.')).toBeInTheDocument();
    expect(queryByText('提升匯入 SVG 檔案的速度。')).not.toBeInTheDocument();
  });

  describe('title and note language', () => {
    afterEach(() => {
      window.FLUX.version = '1.2.3';
    });

    it('should title the dialog "What\'s New" on web', () => {
      window.FLUX.version = 'web';

      const { baseElement } = render(<ChangeLog onClose={jest.fn()} />);

      expect(baseElement.querySelector('.ant-modal-title')).toHaveTextContent(/^What's New$/);
    });

    it('should keep the versioned title on desktop', () => {
      const { baseElement } = render(<ChangeLog onClose={jest.fn()} />);

      expect(baseElement.querySelector('.ant-modal-title')).toHaveTextContent('📖 Beam Studio 1.2.3 Change Log');
    });

    it('should show the Traditional Chinese notes marked as zh-Hant for zh-cn', () => {
      mockGetActiveLang.mockReturnValue('zh-cn');

      const { getByText } = render(<ChangeLog onClose={jest.fn()} />);

      expect(getByText('提升匯入 SVG 檔案的速度。')).toHaveAttribute('lang', 'zh-Hant');
    });

    it('should show the English notes marked as en for de', () => {
      mockGetActiveLang.mockReturnValue('de');

      const { getByText } = render(<ChangeLog onClose={jest.fn()} />);

      expect(getByText('Increase the speed of import the SVG file.')).toHaveAttribute('lang', 'en');
    });
  });

  // 63-5: the web shows the desktop app's list without the entries that only concern the desktop app
  describe('desktop-only entries', () => {
    afterEach(() => {
      window.FLUX.version = '1.2.3';
    });

    it('are shown, numbered with the rest, on desktop', () => {
      const { getByText } = render(<ChangeLog onClose={jest.fn()} />);

      expect(getByText('Fixed the installer on Windows.').previousSibling).toHaveTextContent('3.');
    });

    it('are left out on the web, in both languages', () => {
      window.FLUX.version = 'web';

      const { getByText, queryByText, unmount } = render(<ChangeLog onClose={jest.fn()} />);

      expect(getByText('Increase the speed of import the SVG file.')).toBeInTheDocument();
      expect(queryByText('Fixed the installer on Windows.')).not.toBeInTheDocument();
      unmount();

      mockGetActiveLang.mockReturnValue('zh-tw');

      const zh = render(<ChangeLog onClose={jest.fn()} />);

      expect(zh.getByText('提升匯入 SVG 檔案的速度。')).toBeInTheDocument();
      expect(zh.queryByText('修正 Windows 安裝程式。')).not.toBeInTheDocument();
    });
  });
});
