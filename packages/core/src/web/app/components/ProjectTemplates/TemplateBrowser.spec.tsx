import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

const mockGetStarterExampleKey = jest.fn();

// the model → starter mapping itself is covered in exampleFiles.spec
jest.mock('@core/helpers/menubar/exampleFiles', () => ({
  getStarterExampleKey: (...args: unknown[]) => mockGetStarterExampleKey(...args),
}));

const mockLaunchTemplate = jest.fn();

jest.mock('@core/helpers/projectTemplates/launch', () => ({
  launchTemplate: (...args: unknown[]) => mockLaunchTemplate(...args),
}));

const mockRequestExampleThumbnail = jest.fn();

// the store is real, so a test can put a picture in it; reading and drawing are covered in exampleThumbnails.spec
jest.mock('@core/helpers/projectTemplates/exampleThumbnails', () => ({
  ...jest.requireActual('@core/helpers/projectTemplates/exampleThumbnails'),
  requestExampleThumbnail: (...args: unknown[]) => mockRequestExampleThumbnail(...args),
}));

let mockTemplates: any[] = [];

jest.mock('@core/helpers/projectTemplates/catalog', () => {
  const actual = jest.requireActual('@core/helpers/projectTemplates/catalog');

  return { ...actual, getCatalogView: (model: any) => actual.getCatalogView(model, mockTemplates) };
});

import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import i18n from '@core/helpers/i18n';
import { useExampleThumbnailStore } from '@core/helpers/projectTemplates/exampleThumbnails';
import type { AuthoredTemplate } from '@core/helpers/projectTemplates/types';

import TemplateBrowser from './TemplateBrowser';

const starters: Record<string, string> = {
  fbb2: 'IMPORT_EXAMPLE_BEAMBOX_2',
  fbm1: 'IMPORT_EXAMPLE',
};

const giftTag: AuthoredTemplate = {
  content: { maintainer: 'FLUX content design', provenance: 'drawn in house' },
  heightMm: 40,
  id: 'gift-tag',
  kind: 'template',
  operations: ['cut', 'engrave'],
  revision: 1,
  stock: 'plywood',
  thicknessMm: 3,
  thumbnail: 'assets/project-templates/gift-tag.png',
  titleKey: 'gift_tag',
  variants: [
    {
      checksum: 'c0ffee',
      id: 'beambox-2',
      layers: [
        { name: 'Engrave', operation: 'engrave' },
        { name: 'Cut', operation: 'cut' },
      ],
      scene: 'assets/project-templates/gift-tag-beambox-2.bvg',
      status: 'approved',
      workarea: 'fbb2',
    },
  ],
  widthMm: 70,
};

const chooseModel = (getByRole: any, getByTitle: any, label: string) => {
  fireEvent.mouseDown(getByRole('combobox', { name: 'Machine model' }));
  fireEvent.click(getByTitle(label));
};

describe('TemplateBrowser', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTemplates = [];
    useExampleThumbnailStore.setState({ thumbnails: {} });
    mockGetStarterExampleKey.mockImplementation((model: string) => starters[model] ?? null);
    mockLaunchTemplate.mockReturnValue('opened');
  });

  test('lists the starter of the model as a machine example and says there is no template yet', () => {
    const { getByRole, getByText } = render(<TemplateBrowser context="welcome" homeModel="fbm1" />);

    expect(getByRole('heading', { name: 'Project templates' })).toBeInTheDocument();
    expect(getByText('No project templates for beamo yet.')).toBeInTheDocument();
    expect(getByRole('heading', { name: 'Machine examples' })).toBeInTheDocument();

    const card = getByRole('button', { name: 'Example of beamo' });

    // named for the project; described by its kind and model, with no stock or result claim
    expect(card).toHaveAccessibleDescription('Machine example · beamo');
  });

  test('a card opens its details in place, and Open example hands the starter to the editor', () => {
    const { getByRole, queryByRole } = render(<TemplateBrowser context="welcome" homeModel="fbm1" />);

    fireEvent.click(getByRole('button', { name: 'Example of beamo' }));

    const title = getByRole('heading', { name: 'Example of beamo' });

    expect(title).toHaveFocus();
    expect(queryByRole('combobox')).toBeNull();
    expect(getByRole('definition')).toHaveTextContent('beamo');
    expect(getByRole('button', { name: 'Open example' })).toBeInTheDocument();
    expect(queryByRole('button', { name: 'Open in new tab' })).toBeNull();

    fireEvent.click(getByRole('button', { name: 'Open example' }));
    expect(mockLaunchTemplate).toHaveBeenCalledTimes(1);
    expect(mockLaunchTemplate).toHaveBeenCalledWith(
      { exampleKey: 'IMPORT_EXAMPLE', kind: 'machine-example', workarea: 'fbm1' },
      { newTab: false },
    );
  });

  test('Back and Esc return to the list with the card focused; Esc does not reach the drawer', () => {
    const onParentKeyDown = jest.fn();
    const { getByRole } = render(
      <div onKeyDown={onParentKeyDown}>
        <TemplateBrowser context="editor" homeModel="fbm1" />
      </div>,
    );

    fireEvent.click(getByRole('button', { name: 'Example of beamo' }));
    fireEvent.click(getByRole('button', { name: 'Back' }));
    expect(getByRole('button', { name: 'Example of beamo' })).toHaveFocus();

    fireEvent.click(getByRole('button', { name: 'Example of beamo' }));
    fireEvent.keyDown(getByRole('heading', { name: 'Example of beamo' }), { key: 'Escape' });
    expect(getByRole('button', { name: 'Example of beamo' })).toHaveFocus();
    expect(onParentKeyDown).not.toHaveBeenCalled();
  });

  test('a project picked outside opens in detail at the top, and its Back leaves the browser', () => {
    const onLeaveInitial = jest.fn();
    // the page it was picked on had been scrolled down
    const renderIn = (initialKey?: string) => (
      <div data-testid="scroller" style={{ overflowY: 'auto' }}>
        <TemplateBrowser
          context="welcome"
          homeModel="fbm1"
          initialKey={initialKey}
          key={initialKey ?? ''}
          onLeaveInitial={onLeaveInitial}
        />
      </div>
    );
    const { getByRole, getByTestId, rerender } = render(renderIn());

    getByTestId('scroller').scrollTop = 300;
    rerender(renderIn('example:IMPORT_EXAMPLE:fbm1'));

    expect(getByRole('heading', { name: 'Example of beamo' })).toHaveFocus();
    expect(getByTestId('scroller').scrollTop).toBe(0);

    fireEvent.click(getByRole('button', { name: 'Back' }));
    expect(onLeaveInitial).toHaveBeenCalledTimes(1);
    expect(getByRole('heading', { name: 'Example of beamo' })).toBeInTheDocument();
  });

  test('once the list was shown, Back from another project returns to the list as usual', () => {
    const onLeaveInitial = jest.fn();
    const { getByRole } = render(
      <TemplateBrowser
        context="welcome"
        homeModel="fbm1"
        initialKey="example:missing:fbm1"
        onLeaveInitial={onLeaveInitial}
      />,
    );

    // an unknown key falls back to the list
    fireEvent.click(getByRole('button', { name: 'Example of beamo' }));
    fireEvent.click(getByRole('button', { name: 'Back' }));
    expect(onLeaveInitial).not.toHaveBeenCalled();
    expect(getByRole('button', { name: 'Example of beamo' })).toHaveFocus();
  });

  test('from the editor, a project always opens in a new tab; a refused tab keeps the details with the reason', () => {
    const { getByRole } = render(<TemplateBrowser context="editor" homeModel="fbm1" />);

    fireEvent.click(getByRole('button', { name: 'Example of beamo' }));

    mockLaunchTemplate.mockReturnValueOnce('blocked');
    fireEvent.click(getByRole('button', { name: 'Open in new tab' }));
    expect(mockLaunchTemplate).toHaveBeenLastCalledWith(expect.anything(), { newTab: true });
    expect(getByRole('status')).toHaveTextContent('Allow a new tab to open this project.');

    mockLaunchTemplate.mockReturnValueOnce('tab-limit');
    fireEvent.click(getByRole('button', { name: 'Open in new tab' }));
    expect(getByRole('status')).toHaveTextContent('Tab count limit reached');
    expect(getByRole('heading', { name: 'Example of beamo' })).toBeInTheDocument();

    fireEvent.click(getByRole('button', { name: 'Open in new tab' }));
    expect(getByRole('status')).toBeEmptyDOMElement();
  });

  test('browsing another model only filters the catalog, and its project opens in that work area', () => {
    useGlobalPreferenceStore.setState({ model: 'fbm1' });
    useDocumentStore.setState({ workarea: 'fbm1' });

    const { getByRole, getByText, getByTitle, queryByText } = render(
      <TemplateBrowser context="editor" homeModel="fbm1" />,
    );

    chooseModel(getByRole, getByTitle, 'Beambox II');

    expect(getByText('No project templates for Beambox II yet.')).toBeInTheDocument();
    expect(useGlobalPreferenceStore.getState().model).toBe('fbm1');
    expect(useDocumentStore.getState().workarea).toBe('fbm1');

    fireEvent.click(getByRole('button', { name: 'Example of Beambox II' }));
    expect(getByText('This project opens in the Beambox II work area.')).toBeInTheDocument();

    fireEvent.click(getByRole('button', { name: 'Open in new tab' }));
    expect(mockLaunchTemplate).toHaveBeenCalledWith(
      { exampleKey: 'IMPORT_EXAMPLE_BEAMBOX_2', kind: 'machine-example', workarea: 'fbb2' },
      { newTab: true },
    );

    // the starting model's own example carries no work-area notice
    fireEvent.click(getByRole('button', { name: 'Back' }));
    chooseModel(getByRole, getByTitle, 'beamo');
    fireEvent.click(getByRole('button', { name: 'Example of beamo' }));
    expect(queryByText(/This project opens in/)).toBeNull();
  });

  test('a model with nothing to offer shows no design and leads back to the model list', () => {
    const { getByRole, getByText, getByTitle, queryByRole } = render(
      <TemplateBrowser context="welcome" homeModel="fbm1" />,
    );

    chooseModel(getByRole, getByTitle, 'Ador');

    expect(getByText('No project templates for Ador yet.')).toBeInTheDocument();
    expect(queryByRole('heading', { name: 'Machine examples' })).toBeNull();
    expect(queryByRole('listitem')).toBeNull();

    act(() => fireEvent.click(getByRole('button', { name: 'Choose another model' })));
    expect(getByRole('combobox', { name: 'Machine model' })).toHaveFocus();
  });

  test('without a known model, asks for one first', () => {
    const { getAllByText, queryByRole } = render(<TemplateBrowser context="welcome" />);

    expect(getAllByText('Choose a machine model').length).toBeGreaterThan(0);
    expect(queryByRole('heading', { name: 'Project templates' })).toBeNull();
  });

  test('an approved template shows its size, stock and layers, and Open project launches that variant', () => {
    mockTemplates = [giftTag];
    i18n.lang.project_templates.items = { gift_tag: 'Geometric gift tag' };

    const { getByRole, getByTitle } = render(<TemplateBrowser context="welcome" homeModel="fbb2" />);
    const card = getByRole('button', { name: 'Geometric gift tag' });

    expect(card).toHaveAccessibleDescription('70 × 40 mm · 3 mm plywood · Cut + Engrave');

    fireEvent.click(card);

    const facts = getByRole('heading', { name: 'Geometric gift tag' }).closest('section')!.querySelector('dl')!;

    expect(facts).toHaveTextContent('Finished size70 × 40 mm');
    expect(facts).toHaveTextContent('Material3 mm plywood');
    expect(facts).toHaveTextContent('Machine modelBeambox II');
    // one chip per operation
    expect([...facts.querySelectorAll('li')].map(({ textContent }) => textContent)).toEqual(['Engrave', 'Cut']);
    expect(getByRole('img', { name: 'Geometric gift tag' })).toHaveAttribute(
      'src',
      'assets/project-templates/gift-tag.png',
    );

    fireEvent.click(getByRole('button', { name: 'Open project' }));
    expect(mockLaunchTemplate).toHaveBeenCalledWith(
      { id: 'gift-tag', kind: 'template', revision: 1, variantId: 'beambox-2' },
      { newTab: false },
    );

    // for beamo it is not offered
    fireEvent.click(getByRole('button', { name: 'Back' }));
    chooseModel(getByRole, getByTitle, 'beamo');
    expect(() => getByRole('button', { name: 'Geometric gift tag' })).toThrow();

    delete i18n.lang.project_templates.items;
  });
  test('a FLUX pick is a photo card in its group, and its detail tells the sheets, with no warning about its settings', () => {
    mockTemplates = [
      {
        ...giftTag,
        group: 'home_storage',
        id: 'drawer',
        operations: ['engrave', 'score', 'cut'],
        otherStocks: ['acrylic'],
        pitchKey: 'drawer',
        sizeOf: 'largest-part',
        thumbnail: 'assets/project-templates/drawer.jpg',
        titleKey: 'drawer',
        variants: [
          {
            ...giftTag.variants[0],
            id: 'beambox-ii',
            layers: [
              { name: 'Engrave', operation: 'engrave' },
              { name: 'Score', operation: 'score' },
              { name: 'Cut', operation: 'cut' },
              { name: "Engrave'", operation: 'engrave' },
              { name: "Cut'", operation: 'cut' },
            ],
            rank: 0,
            sheets: 3,
            status: 'unverified',
          },
        ],
      },
    ];
    i18n.lang.project_templates.items = { drawer: 'Desk drawer' };
    i18n.lang.project_templates.pitches = { drawer: 'Three drawers that slide out' };

    const { getByRole, getByText, queryByText } = render(<TemplateBrowser context="welcome" homeModel="fbb2" />);

    // FLUX's own projects with their tested settings: no caution above the list
    expect(queryByText(/test-cut/)).toBeNull();
    expect(getByRole('heading', { name: 'Home and storage' })).toBeInTheDocument();
    // nothing left over for the plain list of templates
    expect(() => getByRole('heading', { name: 'Project templates' })).toThrow();

    const card = getByRole('button', { name: 'Desk drawer' });

    expect(card).toHaveTextContent('3 sheets');
    expect(card).toHaveTextContent('Three drawers that slide out');
    expect(card).toHaveAccessibleDescription('3 sheets · 3 mm plywood, acrylic · Engrave + Score + Cut');

    fireEvent.click(card);

    const facts = getByRole('heading', { name: 'Desk drawer' }).closest('section')!.querySelector('dl')!;

    expect(facts).toHaveTextContent('Sheets3 sheets, each within 600 × 375 mm');
    expect(facts).toHaveTextContent('Largest piece70 × 40 mm');
    // each operation once, in the order the layers run
    expect([...facts.querySelectorAll('li')].map(({ textContent }) => textContent)).toEqual([
      'Engrave',
      'Score',
      'Cut',
    ]);
    // the action comes before the facts, with what opening does under it; nothing in the detail cautions either
    expect(getByRole('button', { name: 'Open project' })).toBeInTheDocument();
    expect(getByText('Opens as 3 canvases, one for each sheet.')).toBeInTheDocument();
    expect(queryByText(/test-cut|Check the material/)).toBeNull();

    delete i18n.lang.project_templates.items;
    delete i18n.lang.project_templates.pitches;
  });

  test('a section of 13 or more shows its first ten cards; Show all stays open through a detail and back', () => {
    mockTemplates = Array.from({ length: 13 }, (_, i) => ({
      ...giftTag,
      group: 'layered_art' as const,
      id: `layer-${i}`,
      titleKey: `layer_${i}`,
      variants: [{ ...giftTag.variants[0], rank: i, status: 'unverified' as const }],
    }));
    i18n.lang.project_templates.items = Object.fromEntries(mockTemplates.map((_, i) => [`layer_${i}`, `Layer ${i}`]));

    const { getByRole, queryByRole } = render(<TemplateBrowser context="welcome" homeModel="fbb2" />);

    expect(getByRole('heading', { name: 'Layered art' })).toBeInTheDocument();
    expect(getByRole('button', { name: 'Layer 9' })).toBeInTheDocument();
    expect(queryByRole('button', { name: 'Layer 10' })).toBeNull();

    const showAll = getByRole('button', { name: 'Show all 13' });

    expect(showAll).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(showAll);
    fireEvent.click(getByRole('button', { name: 'Layer 12' }));
    fireEvent.click(getByRole('button', { name: 'Back' }));

    // still open, and the card has the focus back
    expect(getByRole('button', { name: 'Layer 12' })).toHaveFocus();
    expect(getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(getByRole('button', { name: 'Show fewer' }));
    expect(queryByRole('button', { name: 'Layer 12' })).toBeNull();

    delete i18n.lang.project_templates.items;
  });

  describe('previews of machine examples', () => {
    const badge = 'examples/badge.bvg';
    const setThumbnail = (state: any) =>
      act(() => useExampleThumbnailStore.setState({ thumbnails: { [badge]: state } }));

    test('a card asks for its example drawn, and shows a soft placeholder until it is ready', () => {
      const { container, getByRole } = render(<TemplateBrowser context="welcome" homeModel="fbm1" />);
      const frame = () => getByRole('button', { name: 'Example of beamo' }).querySelector('.thumbnail')!;

      expect(mockRequestExampleThumbnail).toHaveBeenCalledWith(badge);
      expect(frame()).toHaveClass('pending');
      expect(frame().querySelector('img')).toBeNull();

      setThumbnail({ card: 'blob:card', detail: 'blob:detail', status: 'ready' });
      expect(frame()).not.toHaveClass('pending');
      // decorative on the card: the card names the project in words
      expect(container.querySelector('.thumbnail img')).toHaveAttribute('src', 'blob:card');
      expect(container.querySelector('.thumbnail img')).toHaveAttribute('alt', '');
    });

    test('the detail shows the larger picture, named for the project', () => {
      setThumbnail({ card: 'blob:card', detail: 'blob:detail', status: 'ready' });

      const { getByRole } = render(<TemplateBrowser context="welcome" homeModel="fbm1" />);

      fireEvent.click(getByRole('button', { name: 'Example of beamo' }));
      expect(getByRole('img', { name: 'Example of beamo' })).toHaveAttribute('src', 'blob:detail');
    });

    test('the detail says the preview is loading, then that it is unavailable when it fails', () => {
      setThumbnail({ status: 'loading' });

      const { getByRole, getByText, queryByText } = render(<TemplateBrowser context="editor" homeModel="fbm1" />);

      fireEvent.click(getByRole('button', { name: 'Example of beamo' }));

      const preview = getByText('Loading preview…');

      expect(preview).toHaveAttribute('aria-busy', 'true');
      expect(preview).toHaveClass('pending');

      setThumbnail({ status: 'failed' });
      expect(queryByText('Loading preview…')).toBeNull();
      expect(getByText('Preview unavailable')).not.toHaveClass('pending');

      // the card falls back to the file icon, not a broken picture
      fireEvent.click(getByRole('button', { name: 'Back' }));

      const frame = getByRole('button', { name: 'Example of beamo' }).querySelector('.thumbnail')!;

      expect(frame).not.toHaveClass('pending');
      expect(frame.querySelector('img')).toBeNull();
      expect(frame.querySelector('.anticon-file')).not.toBeNull();
    });

    test('a picture that does not load falls back to the icon instead of a broken image', () => {
      setThumbnail({ card: 'blob:revoked', detail: 'blob:revoked-detail', status: 'ready' });

      const { getByRole } = render(<TemplateBrowser context="welcome" homeModel="fbm1" />);
      const frame = getByRole('button', { name: 'Example of beamo' }).querySelector('.thumbnail')!;

      fireEvent.error(frame.querySelector('img')!);
      expect(frame.querySelector('img')).toBeNull();
      expect(frame).not.toHaveClass('pending');
      expect(frame.querySelector('.anticon-file')).not.toBeNull();
    });

    test('an authored template uses its own preview and asks for nothing to be drawn', () => {
      mockTemplates = [giftTag];
      mockGetStarterExampleKey.mockReturnValue(null);

      const { container } = render(<TemplateBrowser context="welcome" homeModel="fbb2" />);

      expect(container.querySelector('.thumbnail img')).toHaveAttribute('src', 'assets/project-templates/gift-tag.png');
      expect(container.querySelector('.thumbnail')).not.toHaveClass('pending');
      expect(mockRequestExampleThumbnail).not.toHaveBeenCalled();
    });
  });
});
