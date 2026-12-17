import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { layerPaletteColors } from '@core/app/constants/layerColorPalette';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import type { Layer } from '@core/app/svgedit/layer/layer';

const mockCanvasState = { mode: CanvasMode.Draw as number, mouseMode: 'select' };

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: (selector: (state: typeof mockCanvasState) => unknown) => selector(mockCanvasState),
}));
jest.mock('@core/app/svgedit/history/historyStore', () => ({
  useHistoryStore: (selector: (state: { version: number }) => unknown) => selector({ version: 0 }),
}));

const mockSelectionState = { selectedElement: null as Element | null };

jest.mock('@core/app/stores/selectedElementStore', () => ({
  useSelectedElementStore: (selector: (state: typeof mockSelectionState) => unknown) => selector(mockSelectionState),
}));

const mockGetAllLayers = jest.fn();
const mockGetCurrentLayerName = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () => mockGetAllLayers(),
  getCurrentLayerName: () => mockGetCurrentLayerName(),
}));
// the central mock is a stub; this reads the same attributes the real getData does
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (group: Element, key: string) => {
    if (key === 'color') return group.getAttribute('data-color') || '#333333';

    if (key === 'fullcolor') return group.getAttribute('data-fullcolor') === '1';

    // LayerModule.LASER_UNIVERSAL
    return Number(group.getAttribute('data-module') || 15);
  },
}));

const mockApplySwatch = jest.fn();

jest.mock('./utils/applySwatch', () => ({ applySwatch: (...args: unknown[]) => mockApplySwatch(...args) }));

import LayerColorBar from './index';

const makeLayer = (name: string, color: string, attrs: Record<string, string> = {}): Layer => {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  group.setAttribute('data-color', color);
  Object.entries(attrs).forEach(([key, value]) => group.setAttribute(key, value));

  return {
    getGroup: () => group,
    getName: () => name,
    isVisible: () => group.getAttribute('display') !== 'none',
  } as unknown as Layer;
};

/** Puts the document in both places the pill reads: the store for drawing, layerManager at click time */
const setDocument = (layers: Layer[], currentLayerName: string) => {
  useLayerStore.setState({ currentLayerName, layers } as Parameters<typeof useLayerStore.setState>[0]);
  mockGetAllLayers.mockReturnValue(layers);
  mockGetCurrentLayerName.mockReturnValue(currentLayerName);
};
const pillSwatches = () => [...document.querySelectorAll<HTMLButtonElement>('#layer-color-bar button[data-color]')];
const pillSwatch = (color: string) =>
  document.querySelector<HTMLButtonElement>(`#layer-color-bar button[data-color="${color}"]`)!;
const moveButton = () => screen.getByRole('button', { name: /^(Move to|All colors)…$/ });
const listSwatches = () => [
  ...document.querySelectorAll<HTMLButtonElement>('#layer-color-bar-list button[data-color]'),
];
const listSwatch = (color: string) =>
  document.querySelector<HTMLButtonElement>(`#layer-color-bar-list button[data-color="${color}"]`)!;
/** antd aligns and animates a popup over a few microtasks and timers: let them finish inside act */
const settle = () =>
  act(async () => {
    for (let step = 0; step < 4; step += 1) {
      await Promise.resolve();
      jest.runOnlyPendingTimers();
    }
  });
const openList = async () => {
  fireEvent.click(moveButton());
  await settle();
};

describe('LayerColorBar', () => {
  // tooltips open on a delay: fake timers keep them from firing after a test has ended
  beforeAll(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] }));
  afterAll(() => jest.useRealTimers());

  beforeEach(() => {
    jest.clearAllMocks();
    mockCanvasState.mode = CanvasMode.Draw;
    mockCanvasState.mouseMode = 'select';
    mockSelectionState.selectedElement = null;
    useGlobalPreferenceStore.setState({ layer_color_bar: true });
    setDocument([makeLayer('Layer 1', '#333333')], 'Layer 1');
  });

  afterEach(() => {
    act(() => jest.runOnlyPendingTimers());
    jest.restoreAllMocks();
  });

  describe('the pill', () => {
    test('a new document: a toolbar with black 1, the current layer, and the Move to button', () => {
      render(<LayerColorBar />);

      expect(screen.getByRole('toolbar', { name: 'Layer Color Bar' })).toBeInTheDocument();
      expect(pillSwatches().map((button) => button.dataset.color)).toEqual(['#333333']);
      expect(pillSwatch('#333333')).toHaveAccessibleName('Black 1: Layer 1 (current layer)');
      expect(pillSwatch('#333333')).toHaveAttribute('aria-current', 'true');
      expect(pillSwatch('#333333')).toHaveClass('current');
      expect(pillSwatch('#333333')).toHaveTextContent('1');
      expect(moveButton()).toBeInTheDocument();
    });

    test('only the colours in use, in palette order with their numbers; the current one is marked', () => {
      setDocument(
        [
          makeLayer('Teal', '#267D81'),
          makeLayer('Engrave', '#333333'),
          makeLayer('Cut', '#b53031'),
          makeLayer('Cut 2', '#B53031'),
        ],
        'Cut',
      );
      render(<LayerColorBar />);

      expect(pillSwatches().map((button) => button.dataset.color)).toEqual(['#333333', '#B53031', '#267D81']);
      expect(pillSwatches().map((button) => button.textContent)).toEqual(['1', '3', '20']);
      expect(pillSwatch('#B53031')).toHaveAccessibleName('Red 3: Cut, Cut 2 (current layer)');
      expect(pillSwatch('#333333')).toHaveAccessibleName('Black 1: Engrave');
      expect(pillSwatch('#267D81')).toHaveAccessibleName('Teal 20: Teal');
      expect(document.querySelectorAll('#layer-color-bar [aria-current]')).toHaveLength(1);
    });

    test('black leaves the pill when no layer has it any more', () => {
      setDocument([makeLayer('Layer 2', '#3C9D6A')], 'Layer 2');
      render(<LayerColorBar />);

      expect(pillSwatches().map((button) => button.dataset.color)).toEqual(['#3C9D6A']);
    });

    test('colours outside the palette come last, without a number, named by their code', () => {
      setDocument([makeLayer('Imported', '#ff6600'), makeLayer('Layer 1', '#333333')], 'Layer 1');
      render(<LayerColorBar />);

      expect(pillSwatches().map((button) => button.dataset.color)).toEqual(['#333333', '#FF6600']);
      expect(pillSwatch('#FF6600')).toHaveTextContent('');
      expect(pillSwatch('#FF6600')).toHaveAccessibleName('#FF6600: Imported');
    });

    test('numbers are white on every colour', () => {
      setDocument(
        [makeLayer('A', '#333333'), makeLayer('B', '#215CB6'), makeLayer('C', '#3C9D6A'), makeLayer('D', '#AA8D27')],
        'A',
      );
      render(<LayerColorBar />);

      expect(pillSwatches()).toHaveLength(4);
      expect(pillSwatches().filter((button) => button.querySelector('.dark-number'))).toEqual([]);
    });

    test('printing and full-colour layers leave no mark; with no laser layer, black 1 leads to a new one', () => {
      setDocument([makeLayer('Print', '#B53031', { 'data-fullcolor': '1', 'data-module': '5' })], 'Print');
      render(<LayerColorBar />);

      expect(pillSwatches().map((button) => button.dataset.color)).toEqual(['#333333']);
      expect(pillSwatch('#333333')).toHaveAccessibleName('Black 1: new layer');
      expect(document.querySelectorAll('#layer-color-bar [aria-current]')).toHaveLength(0);
    });
  });

  describe('a click on a swatch', () => {
    test('hands the colour and its layer to applySwatch', () => {
      setDocument([makeLayer('Layer 1', '#333333'), makeLayer('Cut', '#B53031')], 'Layer 1');
      render(<LayerColorBar />);

      fireEvent.click(pillSwatch('#B53031'));
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#B53031', { name: 'Cut', type: 'layer' });
    });

    test('decides on the document as it is at the click, not as it was drawn', () => {
      const cut = makeLayer('Cut', '#B53031');

      setDocument([makeLayer('Layer 1', '#333333'), cut], 'Layer 1');
      render(<LayerColorBar />);
      // locked since the last render, without a history step
      cut.getGroup().setAttribute('data-lock', 'true');

      fireEvent.click(pillSwatch('#B53031'));
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#B53031', { name: 'Cut', type: 'blocked' });
    });

    test('rechecks the slot when a legacy paint disappears before the click', () => {
      setDocument([makeLayer('Old blue', '#215CB6')], 'Old blue');
      render(<LayerColorBar />);

      mockGetAllLayers.mockReturnValue([makeLayer('New blue', '#3168EB')]);
      fireEvent.click(pillSwatch('#215CB6'));
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#215CB6', { name: 'New blue', type: 'layer' });

      mockGetAllLayers.mockReturnValue([]);
      fireEvent.click(pillSwatch('#215CB6'));
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#3168EB', { type: 'new' });
    });

    test('with the mouse gives the keyboard back to the canvas; Enter and Space keep focus on the swatch', () => {
      render(<LayerColorBar />);

      const black = pillSwatch('#333333');

      act(() => black.focus());
      // a key press arrives as a click without a click count
      fireEvent.click(black, { detail: 0 });
      expect(black).toHaveFocus();

      fireEvent.click(black, { detail: 1 });
      expect(black).not.toHaveFocus();
      expect(mockApplySwatch).toHaveBeenCalledTimes(2);
    });
  });

  describe('the Move to list', () => {
    test('is named for what a pick does: Move to… with a selection, All colors… without', () => {
      const { rerender } = render(<LayerColorBar />);

      expect(moveButton()).toHaveAccessibleName('All colors…');

      mockSelectionState.selectedElement = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rerender(<LayerColorBar />);
      expect(moveButton()).toHaveAccessibleName('Move to…');
    });

    test('lists the twenty colours with their numbers, marking the ones in use and the current one', async () => {
      setDocument([makeLayer('Layer 1', '#333333'), makeLayer('Cut', '#B53031')], 'Cut');
      render(<LayerColorBar />);

      expect(moveButton()).toHaveAttribute('aria-expanded', 'false');
      await openList();
      expect(moveButton()).toHaveAttribute('aria-expanded', 'true');
      expect(moveButton()).toHaveAttribute('aria-controls', 'layer-color-bar-list');
      expect(screen.getByRole('group', { name: 'All colors…' })).toBeInTheDocument();
      expect(listSwatches().map((button) => button.dataset.color)).toEqual(layerPaletteColors);
      expect(listSwatches().map((button) => button.textContent)).toEqual(
        Array.from({ length: 20 }, (_, index) => String(index + 1)),
      );
      expect(listSwatches().filter((button) => button.querySelector('.in-use'))).toEqual([
        listSwatch('#333333'),
        listSwatch('#D71A29'),
      ]);
      expect(listSwatch('#D71A29')).toHaveAttribute('aria-current', 'true');
      expect(listSwatch('#008759')).toHaveAccessibleName('Green 4: new layer');
      // opened on the current colour
      expect(listSwatch('#D71A29')).toHaveFocus();
    });

    test('a pick with the pointer applies the colour, closes the list and hands the keyboard back', async () => {
      render(<LayerColorBar />);
      await openList();

      // the button pressed takes focus, as a browser gives it on mouse down
      act(() => listSwatch('#008759').focus());
      fireEvent.click(listSwatch('#008759'), { detail: 1 });
      await settle();
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#008759', { type: 'new' });
      expect(moveButton()).toHaveAttribute('aria-expanded', 'false');
      expect(document.activeElement).toBe(document.body);
    });

    test('a used colour picked from the list goes to its layer, as its swatch on the pill does', async () => {
      setDocument([makeLayer('Layer 1', '#333333'), makeLayer('Cut', '#B53031')], 'Layer 1');
      render(<LayerColorBar />);
      await openList();

      fireEvent.click(listSwatch('#D71A29'), { detail: 1 });
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#D71A29', { name: 'Cut', type: 'layer' });
    });

    test('a pick with Enter or Space closes the list and puts focus back on the button', async () => {
      render(<LayerColorBar />);
      await openList();

      fireEvent.click(listSwatch('#B28200'), { detail: 0 });
      await settle();
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#B28200', { type: 'new' });
      expect(moveButton()).toHaveAttribute('aria-expanded', 'false');
      expect(moveButton()).toHaveFocus();
    });

    test('arrow keys move through the grid of two rows of ten', async () => {
      render(<LayerColorBar />);
      await openList();

      const all = listSwatches();

      expect(all[0]).toHaveFocus();
      fireEvent.keyDown(all[0], { key: 'ArrowDown' });
      expect(all[10]).toHaveFocus();
      // the bottom row stays put going down
      fireEvent.keyDown(all[10], { key: 'ArrowDown' });
      expect(all[10]).toHaveFocus();
      fireEvent.keyDown(all[10], { key: 'ArrowRight' });
      expect(all[11]).toHaveFocus();
      fireEvent.keyDown(all[11], { key: 'ArrowUp' });
      expect(all[1]).toHaveFocus();
      fireEvent.keyDown(all[1], { key: 'End' });
      expect(all[19]).toHaveFocus();
      fireEvent.keyDown(all[19], { key: 'ArrowRight' });
      expect(all[0]).toHaveFocus();
    });

    test('Escape closes the list, returns focus to the button and stays out of the editor', async () => {
      const onKeyDown = jest.fn();

      render(
        <div onKeyDown={onKeyDown}>
          <LayerColorBar />
        </div>,
      );
      await openList();

      fireEvent.keyDown(listSwatches()[0], { key: 'Delete' });
      expect(moveButton()).toHaveAttribute('aria-expanded', 'true');
      expect(onKeyDown).not.toHaveBeenCalled();
      fireEvent.keyDown(listSwatches()[0], { key: 'Escape' });
      await settle();
      expect(moveButton()).toHaveAttribute('aria-expanded', 'false');
      expect(moveButton()).toHaveFocus();
      expect(onKeyDown).not.toHaveBeenCalled();
    });
  });

  describe('keyboard', () => {
    test('one Tab stop: the swatch of the current layer, then the item last focused', () => {
      setDocument([makeLayer('Layer 1', '#333333'), makeLayer('Cut', '#B53031')], 'Cut');
      render(<LayerColorBar />);

      const stops = () => [...document.querySelectorAll<HTMLButtonElement>('#layer-color-bar button')];

      expect(stops().filter((button) => button.tabIndex === 0)).toEqual([pillSwatch('#B53031')]);

      act(() => moveButton().focus());
      expect(stops().filter((button) => button.tabIndex === 0)).toEqual([moveButton()]);
    });

    test('arrow keys move along the pill and wrap, Move to included; Home and End jump to the ends', () => {
      setDocument([makeLayer('Layer 1', '#333333'), makeLayer('Cut', '#B53031')], 'Layer 1');
      render(<LayerColorBar />);

      const [black, red] = pillSwatches();

      act(() => black.focus());
      fireEvent.keyDown(black, { key: 'ArrowRight' });
      expect(red).toHaveFocus();
      fireEvent.keyDown(red, { key: 'ArrowRight' });
      expect(moveButton()).toHaveFocus();
      fireEvent.keyDown(moveButton(), { key: 'ArrowRight' });
      expect(black).toHaveFocus();
      fireEvent.keyDown(black, { key: 'ArrowLeft' });
      expect(moveButton()).toHaveFocus();
      fireEvent.keyDown(moveButton(), { key: 'Home' });
      expect(black).toHaveFocus();
      fireEvent.keyDown(black, { key: 'End' });
      expect(moveButton()).toHaveFocus();
    });

    test('keys used by the pill do not reach the editor shortcuts; other keys do', () => {
      const onKeyDown = jest.fn();

      render(
        <div onKeyDown={onKeyDown}>
          <LayerColorBar />
        </div>,
      );

      act(() => pillSwatches()[0].focus());
      ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'Enter', ' '].forEach((key) =>
        fireEvent.keyDown(document.activeElement!, { key }),
      );
      expect(onKeyDown).not.toHaveBeenCalled();

      fireEvent.keyDown(document.activeElement!, { key: 'Delete' });
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
      expect(onKeyDown).toHaveBeenCalledTimes(2);
    });
  });

  describe('while the canvas is not in normal editing', () => {
    test.each([
      ['camera preview', CanvasMode.Draw, 'preview'],
      ['path editing', CanvasMode.Draw, 'pathedit'],
      ['text editing', CanvasMode.Draw, 'textedit'],
      ['curve engraving', CanvasMode.CurveEngraving, 'select'],
      ['autofocus', CanvasMode.AutoFocus, 'select'],
    ])('%s: the pill stays in place, dimmed, and does nothing', (_, mode, mouseMode) => {
      mockCanvasState.mode = mode;
      mockCanvasState.mouseMode = mouseMode;
      render(<LayerColorBar />);

      const pill = screen.getByRole('toolbar');

      expect(pill).toHaveAttribute('aria-disabled', 'true');
      expect(pill).toHaveClass('disabled');
      expect(pillSwatch('#333333')).toBeDisabled();
      expect(moveButton()).toBeDisabled();
      fireEvent.click(pillSwatch('#333333'));
      expect(mockApplySwatch).not.toHaveBeenCalled();
    });

    test('drawing tools leave it usable', () => {
      mockCanvasState.mouseMode = 'rect';
      render(<LayerColorBar />);

      expect(screen.getByRole('toolbar')).not.toHaveAttribute('aria-disabled');
      expect(pillSwatch('#333333')).toBeEnabled();
      expect(moveButton()).toBeEnabled();
    });
  });

  test('right-click offers the switch that hides the pill', async () => {
    const set = jest.fn();

    jest.spyOn(useGlobalPreferenceStore, 'getState').mockReturnValue({
      ...useGlobalPreferenceStore.getState(),
      set,
    });
    render(<LayerColorBar />);

    fireEvent.contextMenu(screen.getByRole('toolbar'));
    await settle();
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /Layer Color Bar/ }));

    await settle();
    expect(set).toHaveBeenCalledWith('layer_color_bar', false);
  });
});
