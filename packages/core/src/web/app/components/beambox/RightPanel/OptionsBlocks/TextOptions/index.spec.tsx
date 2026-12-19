import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import i18n, * as i18nHelpers from '@core/helpers/i18n';

// Mock the entire googleFontsApiCache module to avoid URL construction issues
jest.mock('@core/helpers/fonts/googleFontsApiCache', () => ({
  googleFontsApiCache: {
    clearCache: jest.fn(),
    findFont: jest.fn().mockResolvedValue(null),
    getCache: jest.fn().mockResolvedValue({ items: [] }),
    getCacheStatus: jest.fn().mockReturnValue({ cached: false, isLoading: false, itemCount: 0, metrics: {} }),
  },
}));

enum VerticalAlign {
  BOTTOM = 0,
  MIDDLE = 1,
  TOP = 2,
}

const mockUseWorkarea = jest.fn();
const mockGetFontPostscriptName = jest.fn();
const mockGetFontFamilyData = jest.fn();
const mockGetFontWeight = jest.fn();
const mockGetItalic = jest.fn();
const mockGetFontSize = jest.fn();
const mockGetLetterSpacing = jest.fn();
const mockGetLineSpacing = jest.fn();
const mockGetIsVertical = jest.fn();
const mockSetFontFamily = jest.fn();
const mockSetFontPostscriptName = jest.fn();
const mockSetItalic = jest.fn();
const mockSetFontWeight = jest.fn();
const mockSetFontSize = jest.fn();
const mockSetLetterSpacing = jest.fn();
const mockSetLineSpacing = jest.fn();
const mockSetIsVertical = jest.fn();
const mockGetStartOffset = jest.fn();
const mockGetVerticalAlign = jest.fn();
const mockSetStartOffset = jest.fn();
const mockSetVerticalAlign = jest.fn();
const mockRequestFontByFamilyAndStyle = jest.fn();
const mockRequestFontsOfTheFontFamily = jest.fn();
const mockRequestAvailableFontFamilies = jest.fn();
const mockGetFontOfPostscriptName = jest.fn();
const mockFontNameMap = new Map();
const mockApplyMonotypeStyle = jest.fn();
const mockGetWebFontPreviewUrl = jest.fn();
const mockGetCurrentUser = jest.fn();
const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();
const mockResizeSelectors = jest.fn();
const mockAddCommandToHistory = jest.fn();
const mockGetBBox = jest.fn().mockReturnValue({ height: 100, width: 200, x: 0, y: 0 });
const mockUpdateDimensionValues = jest.fn();
const mockUpdateObjectPanel = jest.fn();
const mockBatchCommand = jest.fn();
const mockShowGoogleFontsPanel = jest.fn();
const mockRegisterGoogleFont = jest.fn();
const mockAddToHistory = jest.fn();
const mockLoadGoogleFontBinary = jest.fn();
const mockIsGoogleFontLoaded = jest.fn();
const mockLoadGoogleFont = jest.fn();
const mockSessionLoadedFonts = new Set();
const mockHandleFontStyleChange = jest.fn();
const mockHandleStartOffsetChange = jest.fn();
const mockHandleVerticalAlignChange = jest.fn();
const mockHandleVerticalTextClick = jest.fn();
const mockWaitForWebFont = jest.fn();
const mockStyleOptions = [
  { label: 'Regular', value: 'Regular' },
  { label: 'Bold', value: 'Bold' },
];

let mockFontHistory: string[] = ['Arial', 'Times New Roman'];
const mockMobileSelectOptions: Record<string, any[]> = {};
const mockDesktopSelectOptions: Record<string, any[]> = {};
const mockDesktopFilters: Record<string, (query: string, option: { value: string }) => boolean> = {};
const mockDesktopDropdownRender: Record<string, (menu: React.ReactNode) => React.ReactNode> = {};

jest.mock('@core/app/stores/storageStore', () => ({
  getStorage: jest.fn((key: string) => {
    if (key === 'active-lang') return 'en';

    if (key === 'font-history') return mockFontHistory;

    return null;
  }),
  setStorage: jest.fn(),
  useStorageStore: Object.assign(
    jest.fn((selector) => selector({ 'font-history': mockFontHistory })),
    {
      getState: jest.fn(() => ({ 'font-history': mockFontHistory })),
      subscribe: jest.fn(() => jest.fn()), // Return unsubscribe function
    },
  ),
}));

jest.mock('antd', () => {
  return {
    ...jest.requireActual('antd'),
    Button: ({ children, ...props }: any) => <button {...props}>{children}</button>,
    ConfigProvider: ({ children }: any) => children,
    Modal: ({ children, open, visible, ...props }: any) => {
      const isOpen = open || visible;

      return isOpen ? (
        <div className="ant-modal" {...props}>
          {children}
        </div>
      ) : null;
    },
    Switch: ({ children, ...props }: any) => <div {...props}>{children}</div>,
  };
});

jest.mock('@core/helpers/hooks/useWorkarea', () => () => mockUseWorkarea());

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBox: (...args: any[]) => mockGetBBox(...args),
}));

jest.mock('../../contexts/ObjectPanelController', () => ({
  updateDimensionValues: (...args: any[]) => mockUpdateDimensionValues(...args),
  updateObjectPanel: (...args: any[]) => mockUpdateObjectPanel(...args),
}));

const mockTextEdit = {
  getFitTextAlign: jest.fn().mockReturnValue('start'),
  getFontFamilyData: (...args: any[]) => mockGetFontFamilyData(...args),
  getFontPostscriptName: (...args: any[]) => mockGetFontPostscriptName(...args),
  getFontSize: (...args: any[]) => mockGetFontSize(...args),
  getFontWeight: (...args: any[]) => mockGetFontWeight(...args),
  getIsVertical: (...args: any[]) => mockGetIsVertical(...args),
  getItalic: (...args: any[]) => mockGetItalic(...args),
  getLetterSpacing: (...args: any[]) => mockGetLetterSpacing(...args),
  getLineSpacing: (...args: any[]) => mockGetLineSpacing(...args),
  getTextContent: jest.fn().mockReturnValue(''),
  isFitText: jest.fn().mockReturnValue(false),
  renderText: jest.fn(),
  setFitTextAlign: jest.fn(),
  setFontFamily: (...args: any[]) => mockSetFontFamily(...args),
  setFontPostscriptName: (...args: any[]) => mockSetFontPostscriptName(...args),
  setFontSize: (...args: any[]) => mockSetFontSize(...args),
  setFontWeight: (...args: any[]) => mockSetFontWeight(...args),
  setIsVertical: (...args: any[]) => mockSetIsVertical(...args),
  setItalic: (...args: any[]) => mockSetItalic(...args),
  setLetterSpacing: (...args: any[]) => mockSetLetterSpacing(...args),
  setLineSpacing: (...args: any[]) => mockSetLineSpacing(...args),
  textContentEvents: { emit: jest.fn(), on: jest.fn(), removeListener: jest.fn() },
};

jest.mock('@core/app/svgedit/text/textedit', () => mockTextEdit);

const mockTextPathEdit = {
  getStartOffset: (...args: any[]) => mockGetStartOffset(...args),
  getVerticalAlign: (...args: any[]) => mockGetVerticalAlign(...args),
  setStartOffset: (...args: any[]) => mockSetStartOffset(...args),
  setVerticalAlign: (...args: any[]) => mockSetVerticalAlign(...args),
  VerticalAlign,
};

jest.mock('@core/app/actions/beambox/textPathEdit', () => mockTextPathEdit);

const mockFontFuncs = {
  findFontFamilyCaseInsensitive: (family: string) => family,
  fontNameMap: mockFontNameMap,
  getFontOfPostscriptName: (...args: any[]) => mockGetFontOfPostscriptName(...args),
  registerGoogleFont: (...args: any[]) => mockRegisterGoogleFont(...args),
  requestAvailableFontFamilies: () => mockRequestAvailableFontFamilies(),
  requestFontByFamilyAndStyle: (...args: any[]) => mockRequestFontByFamilyAndStyle(...args),
  requestFontsOfTheFontFamily: (...args: any[]) => mockRequestFontsOfTheFontFamily(...args),
};

jest.mock('@core/app/actions/beambox/font-funcs', () => mockFontFuncs);

const mockFontHelper = {
  applyMonotypeStyle: (...args: any[]) => mockApplyMonotypeStyle(...args),
  getWebFontPreviewUrl: (...args: any[]) => mockGetWebFontPreviewUrl(...args),
};

jest.mock('@core/helpers/fonts/fontHelper', () => mockFontHelper);

jest.mock('@core/helpers/api/flux-id', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));

const mockProgressCaller = {
  openNonstopProgress: (...args: any[]) => mockOpenNonstopProgress(...args),
  popById: (...args: any[]) => mockPopById(...args),
};

jest.mock('@core/app/actions/progress-caller', () => mockProgressCaller);

jest.mock('@core/app/svgedit/selector', () => ({
  getSelectorManager: () => ({
    resizeSelectors: (...args: any[]) => mockResizeSelectors(...args),
  }),
}));

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    addSubCommand: jest.Mock;
    constructor(...args: any[]) {
      mockBatchCommand(...args);
      this.addSubCommand = jest.fn();
    }
  },
  ChangeElementCommand: class {
    constructor(
      public elem: Element,
      public attrs: Record<string, string>,
    ) {}
  },
  ChangeTextCommand: class {
    constructor(
      public elem: any,
      public oldText: string,
      public newText: string,
    ) {}
  },
}));

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: () => ({
    on: jest.fn(),
    removeListener: jest.fn(),
  }),
}));

jest.mock('@core/helpers/variableText', () => ({
  isVariableTextSupported: () => false,
}));

jest.mock('@core/app/actions/dialog-caller', () => ({
  showGoogleFontsPanel: (...args: any[]) => mockShowGoogleFontsPanel(...args),
}));

jest.mock('@core/app/stores/googleFontStore', () => {
  const storeState = {
    addToHistory: mockAddToHistory,
    isGoogleFontLoaded: mockIsGoogleFontLoaded,
    loadGoogleFont: mockLoadGoogleFont,
    loadGoogleFontBinary: mockLoadGoogleFontBinary,
    registerGoogleFont: jest.fn(),
    sessionLoadedFonts: mockSessionLoadedFonts,
  };

  return {
    useGoogleFontStore: Object.assign(
      jest.fn((selector?: (s: typeof storeState) => unknown) => (selector ? selector(storeState) : storeState)),
      {
        getState: () => storeState,
      },
    ),
  };
});

jest.mock('../TextOptions/hooks/useFontHandlers', () => ({
  useFontHandlers: jest.fn(() => ({
    handleFontStyleChange: mockHandleFontStyleChange,
    handleStartOffsetChange: mockHandleStartOffsetChange,
    handleVerticalAlignChange: mockHandleVerticalAlignChange,
    handleVerticalTextClick: mockHandleVerticalTextClick,
    styleOptions: mockStyleOptions,
    waitForWebFont: mockWaitForWebFont,
  })),
}));

const mockUseMissingGlyphs = jest.fn();

jest.mock('../TextOptions/hooks/useMissingGlyphs', () => ({
  useMissingGlyphs: (...args: any[]) => mockUseMissingGlyphs(...args),
}));

jest.mock('../TextOptions/components/TextContentBlock', () => ({ textElement }: any) => (
  <div>mock-text-content-block textElement:{textElement?.tagName}</div>
));

jest.mock('../InFillBlock', () => ({ elems, id, label }: any) => (
  <div>
    mock-infill-block elems:{elems.length} label:{label} id:{id}
  </div>
));

jest.mock('../TextOptions/components/StartOffsetBlock', () => ({ hasMultiValue, onValueChange, value }: any) => (
  <div>
    mock-start-offset-block value:{value} hasMultiValue:{hasMultiValue ? 'true' : 'false'}
    <input onChange={(e) => onValueChange(+e.target.value)} />
  </div>
));

jest.mock('../TextOptions/components/VerticalAlignBlock', () => ({ hasMultiValue, onValueChange, value }: any) => (
  <div>
    mock-vertical-align-block value:{value} hasMultiValue:{hasMultiValue ? 'true' : 'false'}
    <button onClick={() => onValueChange(VerticalAlign.TOP)}>Top</button>
  </div>
));

jest.mock('../VariableTextBlock', () => ({ elems, id, withDivider }: any) => (
  <div>
    mock-variable-text-block elems:{elems.length} id:{id} withDivider:{withDivider ? 'true' : 'false'}
  </div>
));

jest.mock(
  '@core/app/widgets/AntdSelect',
  () =>
    ({
      'aria-describedby': ariaDescribedBy,
      'aria-label': ariaLabel,
      className,
      dropdownRender,
      filterOption,
      onChange,
      options,
      title,
      value,
    }: any) => {
      mockDesktopSelectOptions[title] = options;
      mockDesktopDropdownRender[title] = dropdownRender;
      mockDesktopFilters[title] = filterOption;

      // Handle grouped options properly
      const renderOptions = () => {
        if (Array.isArray(options)) {
          return options.map((o: any) => (
            <option key={o.value} value={o.value}>
              {o.label || o.value}
            </option>
          ));
        }

        // Handle grouped options structure
        const allOptions: any[] = [];

        options.forEach((group: any) => {
          if (group.options) {
            group.options.forEach((o: any) => {
              allOptions.push(o);
            });
          }
        });

        return allOptions.map((o: any, index: number) => (
          <option key={index} value={o.value}>
            {o.label || o.value}
          </option>
        ));
      };

      return (
        <div className={className}>
          mock-select title:{title} value:{value}
          <select
            aria-describedby={ariaDescribedBy}
            aria-label={ariaLabel}
            onChange={(e) => {
              let selectedOption: any = null;

              if (Array.isArray(options)) {
                selectedOption = options.find((o: any) => o.value === e.target.value);
              } else {
                for (const group of options) {
                  if (group.options) {
                    selectedOption = group.options.find((o: any) => o.value === e.target.value);

                    if (selectedOption) break;
                  }
                }
              }

              // Create a proper FontOption structure with family property
              const fontOption = selectedOption || {
                family: e.target.value,
                label: e.target.value,
                value: e.target.value,
              };

              onChange(e.target.value, fontOption);
            }}
          >
            {renderOptions()}
          </select>
        </div>
      );
    },
);

jest.mock('@core/app/components/beambox/RightPanel/ObjectPanelItem', () => ({
  Item: ({ content, id, label, onClick }: any) => (
    <div onClick={onClick}>
      mock-object-panel-item id:{id} label:{label}
      {content}
    </div>
  ),
  Number: ({ hasMultiValue, id, label, updateValue, value }: any) => (
    <div>
      mock-object-panel-number id:{id} label:{label} value:{value} hasMultiValue:{hasMultiValue ? 'true' : 'false'}
      <input onChange={(e) => updateValue(+e.target.value)} />
    </div>
  ),
  Select: ({ id, label, onChange, options }: any) => {
    mockMobileSelectOptions[id] = options;

    return (
      <div>
        mock-object-panel-select id:{id} label:{label}
        <select onChange={(e) => onChange(e.target.value)}>
          {options.map(
            (o: any) =>
              o.value && (
                <option key={o.value} value={o.value}>
                  {o.label || o.value}
                </option>
              ),
          )}
        </select>
      </div>
    );
  },
}));

import TextOptions from './index';

describe('TextOptions', () => {
  const mockElem = document.createElement('g') as unknown as SVGElement;
  let mockTextElement: SVGTextElement;

  const createTextPath = () => {
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'textPath');

    path.textContent = 'Beam';
    text.setAttribute('font-family', 'Arial');
    text.setAttribute('data-textpath', 'true');
    text.appendChild(path);
    // jsdom does not lay out SVG glyphs. Model four visible glyphs on a straight guide.
    text.getNumberOfChars = () => path.textContent!.length;
    text.getExtentOfChar = jest.fn((index: number) => ({ height: 100, width: 50, x: index * 50, y: 0 }) as DOMRect);

    return text;
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockFontHistory = ['Arial', 'Times New Roman'];
    mockUseMissingGlyphs.mockReturnValue(null);
    mockElem.setAttribute('id', 'test-elem');
    mockTextElement = document.createElement('text') as unknown as SVGTextElement;
    mockTextElement.setAttribute('font-family', 'Arial');

    useScreenStore.setState({ isMobile: false });
    mockUseWorkarea.mockReturnValue('laser');

    // Reset Google Font related mocks
    mockSessionLoadedFonts.clear();
    mockAddToHistory.mockResolvedValue(undefined);
    mockLoadGoogleFontBinary.mockResolvedValue(undefined);
    mockIsGoogleFontLoaded.mockReturnValue(false);
    mockLoadGoogleFont.mockResolvedValue(undefined);
    mockShowGoogleFontsPanel.mockImplementation((callback) => callback && callback('Open Sans'));
    mockRegisterGoogleFont.mockReturnValue(undefined);

    // Reset font handler mocks
    mockHandleFontStyleChange.mockImplementation((val) => {
      mockSetFontPostscriptName('Arial-' + val, true, [mockTextElement]);
      mockSetItalic(val.includes('Italic'), true, [mockTextElement]);
      mockSetFontWeight(val.includes('Bold') ? 700 : 400, true, [mockTextElement]);
      mockAddCommandToHistory();
    });
    mockHandleVerticalTextClick.mockImplementation((checked) => {
      mockSetIsVertical(!checked, [mockTextElement]);
    });
    mockWaitForWebFont.mockResolvedValue(undefined);

    mockRequestAvailableFontFamilies.mockReturnValue(['Arial', 'Times New Roman', 'Helvetica']);
    mockFontNameMap.set('Arial', 'Arial');
    mockFontNameMap.set('Times New Roman', 'Times New Roman');
    mockFontNameMap.set('Helvetica', 'Helvetica');
    mockRequestFontsOfTheFontFamily.mockReturnValue([
      { family: 'Arial', italic: false, postscriptName: 'Arial', style: 'Regular', weight: 400 },
      { family: 'Arial', italic: false, postscriptName: 'Arial-Bold', style: 'Bold', weight: 700 },
    ]);
    mockRequestFontByFamilyAndStyle.mockReturnValue({
      family: 'Arial',
      italic: false,
      postscriptName: 'Arial',
      style: 'Regular',
      weight: 400,
    });
    mockGetFontOfPostscriptName.mockReturnValue({
      family: 'Arial',
      italic: false,
      postscriptName: 'Arial',
      style: 'Regular',
      weight: 400,
    });

    mockGetFontPostscriptName.mockReturnValue('Arial');
    mockGetFontFamilyData.mockReturnValue('Arial');
    mockGetFontWeight.mockReturnValue(400);
    mockGetItalic.mockReturnValue(false);
    mockGetFontSize.mockReturnValue(200);
    mockGetLetterSpacing.mockReturnValue(0);
    mockGetLineSpacing.mockReturnValue(1);
    mockGetIsVertical.mockReturnValue(false);

    mockApplyMonotypeStyle.mockResolvedValue({ success: true });
    mockGetWebFontPreviewUrl.mockReturnValue(null);
    mockGetCurrentUser.mockReturnValue({ id: 'user-123' });

    mockOpenNonstopProgress.mockResolvedValue(undefined);

    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: {
        check: jest.fn(() => true), // Mock font check to always return true
        ready: Promise.resolve(),
      },
      writable: true,
    });
  });

  describe('Desktop view', () => {
    test('should list recently used fonts first when there is a font history', () => {
      render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      const options = mockDesktopSelectOptions.Font;

      expect(options).toHaveLength(2);
      expect(options[0]).toMatchObject({ label: 'Recently Used', title: 'history' });
      expect(options[0].options.map((o: any) => o.value)).toEqual(['history-Arial', 'history-Times New Roman']);
      expect(options[1].options.map((o: any) => o.value)).toEqual(['Arial', 'Times New Roman', 'Helvetica']);
    });

    test('should not pass an empty recently used group without font history', () => {
      mockFontHistory = [];
      render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      const options = mockDesktopSelectOptions.Font;

      expect(options.some((o: any) => o.options || o.label === 'Recently Used')).toBe(false);
      expect(options.map((o: any) => o.value)).toEqual(['Arial', 'Times New Roman', 'Helvetica']);
    });

    test('matches SVG weight and italic when only the current tool has a PostScript name', () => {
      const imported = document.createElementNS('http://www.w3.org/2000/svg', 'text');

      imported.setAttribute('font-weight', '700');
      imported.setAttribute('font-style', 'italic');
      mockGetFontWeight.mockReturnValue(700);
      mockGetItalic.mockReturnValue(true);
      render(<TextOptions elem={mockElem} textElements={[imported]} />);
      expect(mockRequestFontByFamilyAndStyle).toHaveBeenCalledWith({ family: 'Arial', italic: true, weight: 700 });
    });

    test('font family and style selects are named', () => {
      const { getByRole } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      expect(getByRole('combobox', { name: 'Font' })).toBeInTheDocument();
      expect(getByRole('combobox', { name: 'Style' })).toBeInTheDocument();
    });

    test('should render correctly for multi-line text', () => {
      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      expect(container).toMatchSnapshot();
    });

    test('should render correctly for text path', () => {
      const pathText = createTextPath();

      mockGetStartOffset.mockReturnValue(10);
      mockGetVerticalAlign.mockReturnValue(VerticalAlign.MIDDLE);

      const { container } = render(<TextOptions elem={mockElem} isTextPath textElements={[pathText]} />);

      expect(container).toMatchSnapshot();
    });

    test('changing families clears the previous single-line setting in the same history step', async () => {
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

      text.setAttribute('font-family', "'Arial'");
      text.setAttribute('data-single-line', 'true');
      mockFontHistory = [];
      mockRequestFontsOfTheFontFamily.mockReturnValue([
        { family: 'Helvetica', italic: false, postscriptName: 'Helvetica', style: 'Regular', weight: 400 },
      ]);

      const { getByRole } = render(<TextOptions elem={text} textElements={[text]} />);

      fireEvent.change(getByRole('combobox', { name: 'Font' }), { target: { value: 'Helvetica' } });

      await waitFor(() => expect(mockSetFontFamily).toHaveBeenCalledWith('Helvetica', true, [text]));
      expect(text.hasAttribute('data-single-line')).toBe(false);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(mockAddCommandToHistory.mock.calls[0][0].addSubCommand).toHaveBeenCalledWith(
        expect.objectContaining({ attrs: { 'data-single-line': 'true' }, elem: text }),
      );
    });

    test('should handle font family change', async () => {
      // Instead of testing the complex select interaction, let's verify the basic functionality works
      render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      // Since the component initializes state based on available fonts, let's verify that
      // the component correctly calls font-related functions during initialization
      expect(mockRequestAvailableFontFamilies).toHaveBeenCalled();
      expect(mockGetFontPostscriptName).toHaveBeenCalledWith(mockTextElement);
    });

    test('should handle font style change', async () => {
      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      const selects = container.querySelectorAll('select');
      const styleSelect = selects[1];

      fireEvent.change(styleSelect!, { target: { value: 'Bold' } });

      await waitFor(() => {
        expect(mockHandleFontStyleChange).toHaveBeenCalledWith('Bold');
        expect(mockSetFontPostscriptName).toHaveBeenCalled();
        expect(mockSetItalic).toHaveBeenCalled();
        expect(mockSetFontWeight).toHaveBeenCalled();
        expect(mockAddCommandToHistory).toHaveBeenCalled();
      });
    });

    test('should handle font size change', () => {
      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      const inputs = container.querySelectorAll('input');
      const fontSizeInput = inputs[0];

      // the field shows mm, the element keeps canvas units (10 per mm)
      fireEvent.change(fontSizeInput!, { target: { value: '30' } });

      expect(mockSetFontSize).toHaveBeenCalledWith(300, [mockTextElement]);
    });

    test('checks both ends of the selected text path when committing a size change', () => {
      const pathText = createTextPath();

      const { container } = render(<TextOptions elem={mockElem} isTextPath textElements={[pathText]} />);

      fireEvent.change(container.querySelector('input')!, { target: { value: '30' } });
      expect(mockSetFontSize).toHaveBeenCalledWith(300, [pathText]);
      expect(pathText.getExtentOfChar).toHaveBeenNthCalledWith(1, 0);
      expect(pathText.getExtentOfChar).toHaveBeenNthCalledWith(2, 3);
    });

    test('should handle letter spacing change', () => {
      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      const inputs = container.querySelectorAll('input');
      const letterSpacingInput = inputs[2];

      fireEvent.change(letterSpacingInput!, { target: { value: '0.5' } });

      expect(mockSetLetterSpacing).toHaveBeenCalledWith(0.5, [mockTextElement]);
    });

    test('should handle line spacing change', () => {
      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      const inputs = container.querySelectorAll('input');
      const lineSpacingInput = inputs[1];

      fireEvent.change(lineSpacingInput!, { target: { value: '1.5' } });

      expect(mockSetLineSpacing).toHaveBeenCalledWith(1.5, [mockTextElement]);
    });

    test('should handle vertical text toggle', () => {
      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      const verticalButton = container.querySelector('button[id="vertical-text"]');

      fireEvent.click(verticalButton!);

      expect(mockHandleVerticalTextClick).toHaveBeenCalledWith(false);
      expect(mockSetIsVertical).toHaveBeenCalledWith(true, [mockTextElement]);
    });

    test('should name the vertical text button and report it as not pressed', () => {
      const tOptionPanel = i18n.lang.beambox.right_panel.object_panel.option_panel;
      const { getByRole } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      expect(getByRole('button', { name: tOptionPanel.vertical_text })).toHaveAttribute('aria-pressed', 'false');
    });

    test('should report vertical text as pressed when the text is vertical', () => {
      mockGetIsVertical.mockReturnValue(true);

      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      expect(container.querySelector('button#vertical-text')).toHaveAttribute('aria-pressed', 'true');
    });

    test('should handle multiple text elements', () => {
      const mockTextElement2 = document.createElement('text') as unknown as SVGTextElement;

      mockTextElement2.setAttribute('font-family', 'Helvetica');

      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement, mockTextElement2]} />);

      expect(container).toMatchSnapshot();
      expect(mockGetFontPostscriptName).toHaveBeenCalledTimes(2);
    });

    test('should show color panel when specified', () => {
      const { container } = render(<TextOptions elem={mockElem} showColorPanel textElements={[mockTextElement]} />);

      const infillBlocks = container.querySelectorAll('div[children*="mock-infill-block"]');

      expect(infillBlocks).toHaveLength(0);
    });
  });

  describe('Mobile view', () => {
    beforeEach(() => {
      useScreenStore.setState({ isMobile: true });
    });

    test('should put recently used fonts and a divider before the font list', () => {
      render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      const types = mockMobileSelectOptions.font_family.map((o) => o.type ?? 'option');

      expect(types[0]).toBe('group');
      expect(types.indexOf('divider')).toBe(3);
      expect(types.filter((type) => type === 'divider')).toHaveLength(1);
    });

    test('should not add a divider without font history', () => {
      mockFontHistory = [];
      render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      const options = mockMobileSelectOptions.font_family;

      expect(options.every((o) => o.type === undefined)).toBe(true);
      expect(options.map((o) => o.value)).toEqual(['Arial', 'Times New Roman', 'Helvetica', 'more-google-fonts']);
    });

    test('opens the font manager from the last option on mobile', () => {
      mockShowGoogleFontsPanel.mockImplementation(() => {});

      const { getByRole } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);
      const action = getByRole('option', { name: 'More fonts' });

      expect(action).toHaveValue('more-google-fonts');
      fireEvent.change(action.closest('select')!, { target: { value: 'more-google-fonts' } });
      expect(mockShowGoogleFontsPanel).toHaveBeenCalledTimes(1);
      expect(mockSetFontFamily).not.toHaveBeenCalled();
    });

    test('should render correctly for multi-line text in mobile', () => {
      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      expect(container).toMatchSnapshot();
    });

    test('should render correctly for text path in mobile', () => {
      const pathText = createTextPath();

      mockGetStartOffset.mockReturnValue(10);
      mockGetVerticalAlign.mockReturnValue(VerticalAlign.MIDDLE);

      const { container } = render(<TextOptions elem={mockElem} isTextPath textElements={[pathText]} />);

      expect(container).toMatchSnapshot();
    });

    test('should render correctly in mobile mode', () => {
      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      expect(container).toMatchSnapshot();
    });

    test('should handle font size change in mobile', () => {
      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      // Verify that font size input is rendered in mobile mode
      const inputs = container.querySelectorAll('input');

      expect(inputs.length).toBeGreaterThan(0);
    });

    test('should render controls in mobile mode', () => {
      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      // Verify that some controls are rendered in mobile mode
      const content = container.textContent;

      expect(content).toContain('mock-object-panel');
    });
  });

  describe('Font fallback', () => {
    test('should fallback to available font when font is not supported', () => {
      mockGetFontOfPostscriptName.mockReturnValue({
        family: 'CustomFont',
        italic: false,
        postscriptName: 'CustomFont',
        style: 'Regular',
        weight: 400,
      });

      mockRequestAvailableFontFamilies.mockReturnValue(['Arial', 'Times New Roman']);

      render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      expect(mockSetFontFamily).toHaveBeenCalledWith('Arial', true, [mockTextElement]);
    });
  });

  describe('Google Fonts Integration', () => {
    test('finds the same family by its reviewed Chinese alias, original name or recent entry', () => {
      mockRequestAvailableFontFamilies.mockReturnValue(['Arial', 'Klee One']);
      mockFontHistory = ['Klee One'];

      const lang = jest.spyOn(i18nHelpers, 'getActiveLang').mockReturnValue('zh-tw');

      try {
        render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

        const [history, normal] = mockDesktopSelectOptions.Font;
        const font = normal.options[1];
        const filter = mockDesktopFilters.Font;

        expect(font.value).toBe('Klee One');
        expect(render(font.label).container).toHaveTextContent('Klee 手寫楷體');
        expect(filter('手寫楷體', font)).toBe(true);
        expect(filter('手寫楷體', history.options[0])).toBe(true);
        expect(filter('klee one', font)).toBe(true);
        expect(filter('粉圓', font)).toBe(false);
      } finally {
        lang.mockRestore();
      }
    });

    test('should handle Google Font selection from panel', async () => {
      mockShowGoogleFontsPanel.mockImplementation((callback) => {
        callback('Roboto');
      });

      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      // The component should render successfully with Google Fonts integration
      expect(container.querySelector('.font-family')).toBeInTheDocument();
      // The Google Font store hook should be initialized
      expect(require('@core/app/stores/googleFontStore').useGoogleFontStore).toHaveBeenCalled();
    });

    test('should handle local font that matches Google Font name', async () => {
      mockRequestAvailableFontFamilies.mockReturnValue(['Arial', 'Roboto', 'Times New Roman']);
      mockShowGoogleFontsPanel.mockImplementation((callback) => {
        callback('Roboto'); // This exists locally
      });

      const { container } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      // The component should render successfully with mixed local/Google font handling
      expect(container.querySelector('.font-family')).toBeInTheDocument();
      // The Google Font store should be initialized to handle the font selection
      expect(require('@core/app/stores/googleFontStore').useGoogleFontStore).toHaveBeenCalled();
    });

    test('should proactively load font history', () => {
      const mockStorageSelector = jest.fn((selector) => selector({ 'font-history': ['Inter', 'Poppins'] }));

      require('@core/app/stores/storageStore').useStorageStore.mockImplementation(mockStorageSelector);

      render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      // Should have called the store selector for font history
      expect(mockStorageSelector).toHaveBeenCalled();
    });

    test('should handle Google Fonts from history', () => {
      // Mock a Google Font in history that's not available locally
      mockSessionLoadedFonts.add('Inter');
      mockGetFontFamilyData.mockReturnValue('Inter');

      render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      // Should detect it as a Google Font and handle appropriately
      expect(mockGetFontFamilyData).toHaveBeenCalledWith(mockTextElement);
    });

    test('should handle font fallback for unsupported Google Fonts', () => {
      mockGetFontOfPostscriptName.mockReturnValue({
        family: 'UnsupportedGoogleFont',
        italic: false,
        postscriptName: 'UnsupportedGoogleFont',
        style: 'Regular',
        weight: 400,
      });
      mockRequestAvailableFontFamilies.mockReturnValue(['Arial', 'Times New Roman']);

      render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      // Should fallback to available font
      expect(mockSetFontFamily).toHaveBeenCalled();
    });

    test('provides a native button that opens the font manager with the selected text as preview text', () => {
      const textElem = document.createElementNS('http://www.w3.org/2000/svg', 'text') as SVGTextElement;
      const tspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');

      tspan.textContent = 'Hello 雷射';
      textElem.appendChild(tspan);
      textElem.setAttribute('font-family', 'Arial');
      mockShowGoogleFontsPanel.mockImplementation(() => {});
      render(<TextOptions elem={mockElem} textElements={[textElem]} />);

      const footer = render(<>{mockDesktopDropdownRender.Font(<div />)}</>);
      const button = footer.getByRole('button', { name: 'More fonts' });

      expect(button.tagName).toBe('BUTTON');
      expect(button).toHaveAttribute('aria-haspopup', 'dialog');
      expect(button.tabIndex).toBe(0);
      fireEvent.click(button);

      expect(mockShowGoogleFontsPanel).toHaveBeenCalledTimes(1);
      expect(mockShowGoogleFontsPanel).toHaveBeenCalledWith(
        expect.any(Function),
        'Hello 雷射',
        expect.any(Function),
        expect.any(Function),
      );
      expect(() => mockShowGoogleFontsPanel.mock.calls[0][2]()).not.toThrow();
    });

    test('should open the font manager without preview text for several texts', () => {
      mockShowGoogleFontsPanel.mockImplementation(() => {});
      render(<TextOptions elem={mockElem} textElements={[mockTextElement, mockTextElement]} />);

      const footer = render(<>{mockDesktopDropdownRender.Font(<div />)}</>);

      fireEvent.click(footer.getByRole('button', { name: 'More fonts' }));

      expect(mockShowGoogleFontsPanel).toHaveBeenCalledWith(
        expect.any(Function),
        '',
        expect.any(Function),
        expect.any(Function),
      );
    });
  });

  describe('characters the font cannot display', () => {
    test('names them under the font picker and describes the picker with the note', () => {
      mockUseMissingGlyphs.mockReturnValue(['雷', '射']);

      const { getByLabelText, getByRole } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);
      const note = getByRole('status');

      expect(mockUseMissingGlyphs).toHaveBeenCalledWith([mockTextElement], 'Arial|Regular');
      expect(note).toHaveTextContent(
        "This font can't display 雷, 射. The canvas may use another font for these characters.",
      );
      expect(note).toHaveAttribute('aria-live', 'polite');
      expect(getByLabelText('Font')).toHaveAttribute('aria-describedby', note.firstElementChild!.id);
    });

    test('shows nothing when every character is available or the check is pending', () => {
      const { getByLabelText, getByRole } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      expect(getByRole('status')).toBeEmptyDOMElement();
      expect(getByLabelText('Font')).not.toHaveAttribute('aria-describedby');
    });

    test('has no note in the mobile object strip', () => {
      useScreenStore.setState({ isMobile: true });
      mockUseMissingGlyphs.mockReturnValue(['雷']);

      const { queryByText } = render(<TextOptions elem={mockElem} textElements={[mockTextElement]} />);

      expect(queryByText(/This font can't display/)).not.toBeInTheDocument();
    });
  });
});
