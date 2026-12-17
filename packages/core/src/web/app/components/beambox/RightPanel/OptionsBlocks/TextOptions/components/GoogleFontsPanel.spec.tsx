import React from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import langEn from '@core/app/lang/en';
import langZhTw from '@core/app/lang/zh-tw';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import { getDocumentFonts } from '../utils/documentFonts';

import GoogleFontsPanel from './GoogleFontsPanel';

const mockGetCache = jest.fn();
const mockPreview = jest.fn();
const mockLoad = jest.fn();
let mockOnline = true;
let mockLocale = 'en';
const mockStore = {
  cssLinks: new Map(),
  failedLoads: new Map(),
  isNetworkAvailableForGoogleFonts: () => mockOnline,
  loadGoogleFont: mockLoad,
  loadGoogleFontForPreview: mockPreview,
  sessionLoadedFonts: new Set(),
};

jest.mock('@core/app/stores/googleFontStore', () => ({
  useGoogleFontStore: Object.assign((selector: (store: typeof mockStore) => unknown) => selector(mockStore), {
    getState: () => mockStore,
  }),
}));
jest.mock('@core/helpers/i18n', () => ({ getActiveLang: () => mockLocale }));
jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  findFontFamilyCaseInsensitive: (family: string) =>
    ['Local', 'lobster', 'Web', 'TW-MOE-Std-Kai'].find((name) => name.toLowerCase() === family.toLowerCase()),
}));
jest.mock('@core/helpers/fonts/fontHelper', () => ({
  getAvailableFonts: () => [
    { family: 'Local', path: '/local.ttf' },
    { family: 'Web', url: '/web.ttf' },
  ],
}));
jest.mock('@core/helpers/useI18n', () => () => (mockLocale === 'en' ? langEn : langZhTw));
jest.mock('@core/helpers/fonts/googleFontsApiCache', () => ({
  googleFontsApiCache: { getCache: () => mockGetCache() },
}));
jest.mock('@core/helpers/fonts/webFontCatalog', () => ({ onCatalogUpdate: jest.fn() }));
jest.mock('@core/helpers/fonts/webFonts', () => ({
  getAvailableFonts: () => [{ family: 'TW-MOE-Std-Kai', style: 'Regular', supportLangs: ['zh-tw'] }],
}));
jest.mock('@core/app/widgets/DraggableModal', () => {
  return function MockModal({
    children,
    onCancel,
    open,
    title,
  }: {
    children: React.ReactNode;
    onCancel: () => void;
    open: boolean;
    title: React.ReactNode;
  }) {
    return open ? (
      <div role="dialog">
        <h1>{title}</h1>
        <button onClick={onCancel}>Close</button>
        {children}
      </div>
    ) : null;
  };
});

const props = { getDocumentFonts, onClose: jest.fn(), onFontSelect: jest.fn(), visible: true };
const makeFont = (family: string, subsets = ['latin'], category = 'sans-serif') => ({
  category,
  family,
  subsets,
  variants: ['regular'],
});
const feed = [
  makeFont('Roboto'),
  makeFont('Huninn', ['chinese-traditional']),
  makeFont('Zen Maru Gothic', ['japanese']),
  makeFont('Noto Serif TC', ['chinese-traditional'], 'serif'),
];

const preview = () => screen.getByLabelText('Preview text');
const search = () => screen.getByPlaceholderText('Search by font name');
const confirm = () => screen.getByRole('button', { name: 'Select' });
const renderLoaded = async (initialPreviewText = '') => {
  const rendered = render(<GoogleFontsPanel {...props} initialPreviewText={initialPreviewText} />);

  await screen.findByText('Roboto');

  return rendered;
};

describe('Font Manager', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLocale = 'en';
    mockStore.sessionLoadedFonts.clear();
    mockStore.cssLinks.clear();
    mockPreview.mockImplementation(async (family: string) => {
      mockStore.sessionLoadedFonts.add(family);
    });
    mockOnline = true;
    mockGetCache.mockResolvedValue({ items: feed });
  });

  it('does not request fonts for a closed dialog', () => {
    render(<GoogleFontsPanel {...props} visible={false} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mockGetCache).not.toHaveBeenCalled();
  });

  it('opens a searchable comparison list with no selection', async () => {
    const { container } = await renderLoaded();

    expect(screen.getByRole('heading')).toHaveTextContent('Font Manager');
    expect(screen.getByLabelText('Language')).toBeInTheDocument();
    expect(screen.getByText('No font selected')).toBeInTheDocument();
    expect(confirm()).toBeDisabled();
    expect(container.querySelector('[data-font="Roboto"]')).toMatchSnapshot();
  });

  it('uses distinct FLUX Go lettering with readable names and hides Chinese styles outside Chinese locales', async () => {
    const { container } = await renderLoaded();

    expect(container.querySelector('[data-group="chinese"]')).toBeNull();
    await waitFor(() => expect(container.querySelectorAll('[data-group="moods"] svg')).toHaveLength(18));

    const artwork = (name: string) => screen.getByRole('button', { name }).querySelector('path')?.getAttribute('d');

    expect(artwork('Cute')).toBeTruthy();
    expect(artwork('Fancy')).not.toBe(artwork('Cute'));
  });

  it('previews selected text and restores appropriate samples without dropping the selected family', async () => {
    await renderLoaded('Hello 雷射');
    expect(preview()).toHaveValue('Hello 雷射');
    expect(screen.getAllByText('Hello 雷射')).toHaveLength(5);
    expect(preview()).toHaveAttribute(
      'aria-describedby',
      screen.getByText(langEn.google_font_panel.preview_fallback_hint).id,
    );
    fireEvent.click(screen.getByText('Roboto'));
    fireEvent.change(preview(), { target: { value: '' } });
    expect(preview()).not.toHaveAttribute('aria-describedby');
    expect(screen.getAllByText('語言之美')).toHaveLength(4);
    expect(confirm()).toBeEnabled();
  });

  it('keeps IME and text shortcuts away from the editor while allowing Escape', async () => {
    await renderLoaded();

    const onKeyDown = jest.fn();

    document.addEventListener('keydown', onKeyDown);

    try {
      for (const input of [preview(), search()]) {
        fireEvent.keyDown(input, { key: ' ' });
        fireEvent.keyDown(input, { isComposing: true, key: 'Enter' });
        fireEvent.keyDown(input, { isComposing: true, key: 'Escape' });
      }

      expect(onKeyDown).not.toHaveBeenCalled();
      fireEvent.keyDown(search(), { key: 'Escape' });
      expect(onKeyDown).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('keydown', onKeyDown);
    }
  });

  it('keeps the sample editable while loading', async () => {
    mockGetCache.mockReturnValueOnce(new Promise(() => {}));

    const { container } = render(<GoogleFontsPanel {...props} initialPreviewText="Hi" />);

    await waitFor(() => expect(container.querySelector('[data-group="moods"] svg')).toBeInTheDocument());
    expect(preview()).toHaveValue('Hi');
    expect(preview()).toBeEnabled();
    expect(confirm()).toBeDisabled();
  });

  it('searches by Chinese alias or canonical family and preserves preview text on reset', async () => {
    await renderLoaded('文字');
    fireEvent.change(search(), { target: { value: '禪圓黑體' } });
    expect(screen.getByText('Zen Maru Gothic')).toBeInTheDocument();
    expect(screen.queryByText('Roboto')).toBeNull();
    fireEvent.change(search(), { target: { value: '  ZEN MARU  ' } });
    expect(screen.getByText('Zen Maru Gothic')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Zen Maru Gothic'));
    fireEvent.click(screen.getByRole('button', { name: 'Serif' }));
    expect(confirm()).toBeDisabled();
    expect(screen.getByText(langEn.google_font_panel.no_results_message)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Reset filters'));
    expect(search()).toHaveValue('');
    expect(preview()).toHaveValue('文字');
    expect(screen.getByText('Roboto')).toBeInTheDocument();
    expect(mockGetCache).toHaveBeenCalledTimes(1);
  });

  it('combines language and style, and toggles an active style off', async () => {
    mockLocale = 'zh-tw';
    await renderLoaded();
    fireEvent.mouseDown(screen.getByLabelText('語言'));
    fireEvent.click(await screen.findByText('繁體中文'));

    expect(screen.queryByText('Roboto')).toBeNull();
    expect(screen.getByText('Noto Serif TC')).toBeInTheDocument();

    const rounded = screen.getByRole('button', { name: '圓體' });

    fireEvent.click(rounded);
    expect(rounded).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Huninn')).toBeInTheDocument();
    expect(screen.getByText('Zen Maru Gothic')).toBeInTheDocument();
    expect(screen.queryByText('Noto Serif TC')).toBeNull();
    fireEvent.click(rounded);
    expect(rounded).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Noto Serif TC')).toBeInTheDocument();
  });

  it('shows a Chinese title, merged moods and dual names, and applies the canonical family exactly once', async () => {
    mockLocale = 'zh-tw';

    const { container } = await renderLoaded();

    await waitFor(() => expect(container.querySelectorAll('[data-group="chinese"] svg')).toHaveLength(4));
    expect(container.querySelectorAll('[data-group="moods"] svg')).toHaveLength(16);
    expect(screen.getByRole('heading')).toHaveTextContent('字型管理器');
    expect(screen.getByText('可愛')).toBeInTheDocument();
    expect(screen.queryByText('俏皮')).toBeNull();
    expect(screen.queryByText('興奮')).toBeNull();
    fireEvent.click(screen.getByText('圓體'));
    fireEvent.click(screen.getByText('粉圓'));
    expect(screen.getByText('Huninn').closest('button')).toHaveAttribute('aria-pressed', 'true');
    expect(props.onFontSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^選\s*擇$/ }));
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1));
    expect(mockLoad).toHaveBeenCalledWith('Huninn');
    expect(props.onFontSelect).toHaveBeenCalledWith('Huninn');
    expect(props.onFontSelect).toHaveBeenCalledTimes(1);
  });

  it('selects a Beam family without requesting it from Google', async () => {
    await renderLoaded();
    fireEvent.click(screen.getByText('TW-MOE-Std-Kai'));
    fireEvent.click(confirm());
    expect(mockPreview).not.toHaveBeenCalledWith('TW-MOE-Std-Kai');
    expect(mockLoad).not.toHaveBeenCalled();
    expect(props.onFontSelect).toHaveBeenCalledWith('TW-MOE-Std-Kai');
  });

  it.each(['Cancel', 'Close'])('closes without applying on %s', async (action) => {
    await renderLoaded();
    fireEvent.click(screen.getByText('Huninn'));
    fireEvent.click(screen.getByText(action));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onFontSelect).not.toHaveBeenCalled();
  });

  it('only requests visible previews and jumps to a filtered match outside the initial viewport', async () => {
    mockGetCache.mockResolvedValueOnce({ items: Array.from({ length: 200 }, (_, i) => makeFont('Face ' + i)) });
    render(<GoogleFontsPanel {...props} />);
    await screen.findByText('Face 0');
    expect(mockPreview.mock.calls.length).toBeLessThan(10);
    expect(mockPreview).not.toHaveBeenCalledWith('Face 199');
    fireEvent.change(search(), { target: { value: 'Face 199' } });
    expect(mockPreview).toHaveBeenCalledWith('Face 199');
  });

  it('does not loop on an empty feed and allows an explicit retry', async () => {
    mockGetCache.mockResolvedValueOnce({ items: [] });
    render(<GoogleFontsPanel {...props} />);
    await screen.findByText(langEn.google_font_panel.unavailable_message);
    expect(mockGetCache).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('Retry'));
    await screen.findByText('Roboto');
    expect(mockGetCache).toHaveBeenCalledTimes(2);
  });

  it('samples the selected language on a multilingual font', async () => {
    mockGetCache.mockResolvedValueOnce({
      items: [makeFont('Roboto', ['chinese-traditional', 'chinese-simplified', 'latin'])],
    });
    await renderLoaded();
    fireEvent.mouseDown(screen.getByLabelText('Language'));
    fireEvent.click(await screen.findByText('Chinese Simplified'));
    expect(screen.getByText('语言之美')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByLabelText('Language'));
    fireEvent.click(await screen.findByText('Latin'));
    expect(screen.getByText('The quick brown fox jumps over the lazy dog')).toBeInTheDocument();
  });

  it('clears the displayed catalog count when the network disconnects', async () => {
    const { container, rerender } = await renderLoaded();

    expect(container.querySelector('[aria-live="polite"] strong')).toHaveTextContent('5');
    mockOnline = false;
    rerender(<GoogleFontsPanel {...props} />);
    expect(screen.getByText(langEn.google_font_panel.no_internet_connection)).toBeInTheDocument();
    expect(container.querySelector('[aria-live="polite"] strong')).toHaveTextContent('0');
  });

  it('does not fetch or enable selection offline', async () => {
    mockOnline = false;

    const { container } = render(<GoogleFontsPanel {...props} />);

    await waitFor(() => expect(container.querySelector('[data-group="moods"] svg')).toBeInTheDocument());
    expect(screen.getByText(langEn.google_font_panel.no_internet_connection)).toBeInTheDocument();
    expect(mockGetCache).not.toHaveBeenCalled();
    expect(confirm()).toBeDisabled();
  });

  describe('Fonts in this file', () => {
    const toggle = () => fireEvent.click(screen.getByRole('button', { name: 'Fonts in this file' }));
    const scene = (layers: string) => {
      const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

      root.id = 'svgcontent';
      root.innerHTML = layers;
      document.body.append(root);
      useCanvasesStore.setState({
        activeCanvasId: 'b',
        canvases: [
          { id: 'a', name: 'Front' },
          { id: 'b', name: 'Back' },
        ],
      });

      return root;
    };

    afterEach(() => {
      document.getElementById('svgcontent')?.remove();
      useCanvasesStore.setState(useCanvasesStore.getInitialState());
    });

    it('recognizes the primary CSS family before fallbacks without splitting a quoted comma', () => {
      scene(`<g class="layer">
        <text font-family="'Local', sans-serif">Coffee</text>
        <text font-family="'A, B', monospace">Tea</text>
      </g>`);

      const fonts = getDocumentFonts([], 'en', false);

      expect(fonts.map(({ family }) => family)).toEqual(['Local', 'A, B']);
      expect(fonts[0].usage?.available).toBe(true);
    });

    it('distinguishes font usage on two identically named canvases', () => {
      scene(`<g class="layer"><text font-family="Local">One</text></g>
        <g class="layer" data-canvas-id="b"><text font-family="Local">Two</text></g>`);
      useCanvasesStore.setState({
        canvases: [
          { id: 'a', name: 'Proof' },
          { id: 'b', name: 'Proof' },
        ],
      });

      const [font] = getDocumentFonts([], 'en', true);

      expect(font.usage?.sources.map(({ canvas }) => canvas)).toEqual(['(1) Proof', '(2) Proof']);
    });

    it('lists each family once with its sources and never fetches a preview or applies it while browsing', async () => {
      const root = scene(`
        <g class="layer" display="none">
          <text font-family="Lobster"><tspan>Coconut</tspan></text>
          <text font-family="Missing Face">Maple</text>
        </g>
        <g class="layer" data-canvas-id="b">
          <text font-family="'lobster'" font-weight="700">Coffee</text>
          <text font-family="Local">Latte</text>
        </g>
      `);
      const original = root.outerHTML;

      // The file view is usable while the remote catalog is still pending.
      mockGetCache.mockReturnValueOnce(new Promise(() => {}));

      const { container } = render(<GoogleFontsPanel {...props} />);

      await waitFor(() => expect(container.querySelector('[data-group="moods"] svg')).toBeInTheDocument());
      toggle();
      expect(container.querySelectorAll('button[data-font]')).toHaveLength(3);

      const lobster = screen.getByText('Lobster').closest('button');
      const missing = screen.getByText('Missing Face').closest('button');

      expect(lobster).toHaveTextContent(/Front.*Coconut.*Back.*Coffee/);
      expect(lobster?.querySelector('[style*="font-family"]')).toBeNull();
      expect(missing).toHaveTextContent(/Unavailable.*Front.*Maple/);
      expect(missing).toBeDisabled();
      expect(confirm()).toBeDisabled();
      expect(root.outerHTML).toEqual(original);
      expect(mockPreview).not.toHaveBeenCalled();
      expect(mockLoad).not.toHaveBeenCalled();
      fireEvent.click(screen.getByText('Lobster'));
      expect(props.onFontSelect).not.toHaveBeenCalled();
      fireEvent.click(confirm());
      expect(props.onFontSelect).toHaveBeenCalledWith('Lobster');
      expect(props.onClose).toHaveBeenCalledTimes(1);
      expect(mockLoad).not.toHaveBeenCalled();
    });

    it('keeps catalog filters and requires confirmation before loading a Google font for editing', async () => {
      scene(`<g class="layer"><text font-family="roboto">Coffee</text><text font-family="Local">Tea</text></g>`);
      await renderLoaded('Preview');
      fireEvent.click(screen.getByText('Huninn'));
      toggle();
      expect(confirm()).toBeDisabled();
      expect(screen.queryByText('Huninn')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Sans-serif' }));
      expect(screen.queryByText('Local')).toBeNull();
      fireEvent.click(screen.getByText('Reset filters'));
      expect(screen.getByText('Local')).toBeInTheDocument();
      expect(screen.queryByText('Huninn')).toBeNull();
      fireEvent.change(search(), { target: { value: 'ROB' } });
      fireEvent.click(screen.getByText('Roboto'));
      expect(mockLoad).not.toHaveBeenCalled();
      fireEvent.click(confirm());
      await waitFor(() => expect(props.onFontSelect).toHaveBeenCalledWith('Roboto'));
      expect(mockLoad).toHaveBeenCalledWith('Roboto');
    });

    it('rechecks replaced and deleted objects when the filter is opened again', async () => {
      const root = scene('<g class="layer"><text font-family="Roboto">Coffee</text></g>');

      await renderLoaded('Preview');
      toggle();
      fireEvent.click(screen.getByText('Roboto'));
      toggle();
      expect(confirm()).toBeDisabled();
      expect(preview()).toHaveValue('Preview');
      root.querySelector('text')!.setAttribute('font-family', 'Local');
      toggle();
      expect(screen.getByText('Local')).toBeInTheDocument();
      expect(screen.queryByText('Roboto')).toBeNull();
      root.querySelector('text')!.remove();
      toggle();
      toggle();
      expect(screen.getByText(langEn.google_font_panel.document_fonts_empty)).toBeInTheDocument();
    });

    it('keeps installed fonts usable offline without requesting an unloaded web face', async () => {
      mockOnline = false;
      scene('<g class="layer"><text font-family="Local">Tea</text><text font-family="Web">Coffee</text></g>');

      const { container } = render(<GoogleFontsPanel {...props} />);

      await waitFor(() => expect(container.querySelector('[data-group="moods"] svg')).toBeInTheDocument());
      toggle();
      expect(search()).toBeEnabled();
      expect(screen.getByText('Web').closest('button')).toBeDisabled();
      fireEvent.click(screen.getByText('Local'));
      fireEvent.click(confirm());
      expect(props.onFontSelect).toHaveBeenCalledWith('Local');
      expect(mockGetCache).not.toHaveBeenCalled();
      expect(mockPreview).not.toHaveBeenCalled();
      expect(mockLoad).not.toHaveBeenCalled();
    });

    it('does not treat an unloaded stylesheet or a browser fallback as an offline font', () => {
      scene(`
        <g class="layer">
          <text font-family="Lobster">Available</text>
          <text font-family="Web">Not loaded</text>
          <text font-family="Unknown">Not in the editor</text>
        </g>
      `);

      const previous = Object.getOwnPropertyDescriptor(document, 'fonts');

      Object.defineProperty(document, 'fonts', {
        configurable: true,
        value: [
          { family: "'lobster'", status: 'loaded' },
          { family: 'Web', status: 'unloaded' },
          { family: 'Unknown', status: 'loaded' },
        ],
      });

      try {
        expect(getDocumentFonts([], 'en', false).map(({ usage }) => usage?.available)).toEqual([true, false, false]);
      } finally {
        if (previous) Object.defineProperty(document, 'fonts', previous);
        else Reflect.deleteProperty(document, 'fonts');
      }
    });

    it('includes grouped, locked, path and temporarily selected text but skips definitions and generated copies', () => {
      scene(`
        <defs><text font-family="Guide">Guide</text></defs>
        <g class="layer" data-lock="true">
          <g><text font-family="Local"><tspan>Two</tspan><tspan>lines</tspan></text></g>
          <text data-params-label="true" font-family="Generated">Label</text>
          <text data-vt-type="1" font-family="Variable">Name</text>
          <text font-family="Blank"> </text>
          <text>Unknown</text>
          <path font-family="Outlined" d="M0 0 L10 10"/>
          <defs><text font-family="Mask">Mask</text></defs>
          <g data-symbol-instance="1"><text font-family="Copy">Copy</text></g>
          <g data-textpath-g="1"><text font-family="Lobster"><textPath>On a path</textPath></text></g>
        </g>
        <g data-tempgroup="true">
          <text data-font-family="Lobster" font-family="Lobster-Regular">Selected</text>
          <text style="font-family: Lobster">Selected twice</text>
        </g>
      `);

      const fonts = getDocumentFonts([], 'en', true);

      expect(fonts.map(({ family }) => family)).toEqual(['Lobster', 'Local']);
      expect(fonts[0].usage?.sources).toEqual([
        { canvas: 'Front', count: 1, sample: 'On a path' },
        { canvas: 'Back', count: 2, sample: 'Selected' },
      ]);
      expect(fonts[1].usage?.sources).toEqual([{ canvas: 'Front', count: 1, sample: 'Two lines' }]);
    });
  });

  it('does not apply a preview-only family when upgrading its editing stylesheet failed', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await renderLoaded();
      mockStore.cssLinks.set('Roboto', { purpose: 'preview' });
      fireEvent.click(screen.getByText('Roboto'));
      fireEvent.click(confirm());
      expect(await screen.findByRole('alert')).toHaveTextContent(langEn.google_font_panel.load_error);
      expect(props.onFontSelect).not.toHaveBeenCalled();
      expect(props.onClose).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });

  it('keeps the manager open until the editor applies a family and reports a rejected change', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    let reject!: () => void;
    const pending = new Promise<void>((_, fail) => {
      reject = () => fail(new Error('Editor unavailable'));
    });

    void pending.catch(() => undefined);
    props.onFontSelect.mockReturnValueOnce(pending);
    try {
      await renderLoaded();
      fireEvent.click(screen.getByText('Roboto'));
      fireEvent.click(confirm());
      await waitFor(() => expect(props.onFontSelect).toHaveBeenCalledWith('Roboto'));
      reject();
      expect(props.onClose).not.toHaveBeenCalled();
      expect(await screen.findByRole('alert')).toHaveTextContent(langEn.google_font_panel.load_error);
    } finally {
      error.mockRestore();
    }
  });

  it('keeps the dialog open and reports selection errors', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});

    mockLoad.mockRejectedValueOnce(new Error('Offline'));

    try {
      await renderLoaded();
      fireEvent.click(screen.getByText('Roboto'));
      fireEvent.click(confirm());
      await screen.findByText(langEn.google_font_panel.load_error);
      expect(props.onClose).not.toHaveBeenCalled();
      expect(props.onFontSelect).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });
});
