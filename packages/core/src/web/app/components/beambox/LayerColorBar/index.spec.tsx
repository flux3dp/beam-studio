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

/** Puts the document in both places the bar reads: the store for drawing, layerManager at click time */
const setDocument = (layers: Layer[], currentLayerName: string) => {
  useLayerStore.setState({ currentLayerName, layers } as Parameters<typeof useLayerStore.setState>[0]);
  mockGetAllLayers.mockReturnValue(layers);
  mockGetCurrentLayerName.mockReturnValue(currentLayerName);
};
const swatches = () => [...document.querySelectorAll<HTMLButtonElement>('#layer-color-bar button[data-color]')];
const swatch = (color: string) => document.querySelector<HTMLButtonElement>(`button[data-color="${color}"]`)!;
/** antd aligns and animates a popup over a few microtasks and timers: let them finish inside act */
const settle = () =>
  act(async () => {
    for (let step = 0; step < 4; step += 1) {
      await Promise.resolve();
      jest.runOnlyPendingTimers();
    }
  });
const setBarWidth = (width: number) =>
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function measure(this: HTMLElement) {
    return {
      bottom: 32,
      height: 32,
      left: 0,
      right: width,
      top: 0,
      width: this.id === 'layer-color-bar' ? width : 0,
    } as DOMRect;
  });

describe('LayerColorBar', () => {
  // tooltips open on a delay: fake timers keep them from firing after a test has ended
  beforeAll(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] }));
  afterAll(() => jest.useRealTimers());

  beforeEach(() => {
    jest.clearAllMocks();
    mockCanvasState.mode = CanvasMode.Draw;
    mockCanvasState.mouseMode = 'select';
    useGlobalPreferenceStore.setState({ layer_color_bar: true });
    setDocument([makeLayer('Layer 1', '#333333')], 'Layer 1');
  });

  afterEach(() => {
    act(() => jest.runOnlyPendingTimers());
    jest.restoreAllMocks();
  });

  test('a toolbar of the twenty palette colours in order, named for screen readers', () => {
    render(<LayerColorBar />);

    expect(screen.getByRole('toolbar', { name: 'Layer Color Bar' })).toBeInTheDocument();
    expect(swatches().map((button) => button.dataset.color)).toEqual(layerPaletteColors);
    expect(swatch('#333333')).toHaveAccessibleName('Black: Layer 1 (current layer)');
    expect(swatch('#215CB6')).toHaveAccessibleName('Blue: new layer');
    expect(swatch('#267D81')).toHaveAccessibleName('Teal: new layer');
    expect(screen.queryByRole('button', { name: 'More colors' })).not.toBeInTheDocument();
  });

  test('marks the colours in use with a dot and the colour of the current layer with aria-current', () => {
    setDocument([makeLayer('Engrave', '#333333'), makeLayer('Cut', '#b53031'), makeLayer('Cut 2', '#B53031')], 'Cut');
    render(<LayerColorBar />);

    expect(swatch('#B53031')).toHaveAttribute('aria-current', 'true');
    expect(swatch('#B53031')).toHaveAccessibleName('Red: Cut, Cut 2 (current layer)');
    expect(swatch('#333333')).not.toHaveAttribute('aria-current');
    expect(swatch('#333333')).toHaveAccessibleName('Black: Engrave');
    expect(swatches().filter((button) => button.querySelector('.dot'))).toEqual([swatch('#333333'), swatch('#B53031')]);
    expect(document.querySelectorAll('#layer-color-bar .current')).toHaveLength(1);
  });

  test('colours of the document outside the palette follow after a divider, named by their code', () => {
    setDocument(
      [makeLayer('Layer 1', '#333333'), makeLayer('Old blue', '#3F51B5'), makeLayer('Imported', '#ff0000')],
      'Layer 1',
    );
    render(<LayerColorBar />);

    const all = swatches();

    expect(all).toHaveLength(22);
    expect(all.slice(20).map((button) => button.dataset.color)).toEqual(['#3F51B5', '#FF0000']);
    expect(all[20]).toHaveAccessibleName('#3F51B5: Old blue');
    expect(document.querySelectorAll('#layer-color-bar .divider')).toHaveLength(1);
    expect(all[20].previousElementSibling).toHaveClass('divider');
  });

  test('printing and full-colour layers leave no mark on the bar', () => {
    setDocument(
      [makeLayer('Layer 1', '#333333'), makeLayer('Print', '#B53031', { 'data-fullcolor': '1', 'data-module': '5' })],
      'Print',
    );
    render(<LayerColorBar />);

    expect(swatch('#B53031')).toHaveAccessibleName('Red: new layer');
    expect(document.querySelectorAll('#layer-color-bar [aria-current]')).toHaveLength(0);
  });

  describe('a click', () => {
    test('hands the colour and its layer to applySwatch', () => {
      setDocument([makeLayer('Layer 1', '#333333'), makeLayer('Cut', '#B53031')], 'Layer 1');
      render(<LayerColorBar />);

      fireEvent.click(swatch('#B53031'));
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#B53031', { name: 'Cut', type: 'layer' });

      fireEvent.click(swatch('#3C9D6A'));
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#3C9D6A', { type: 'new' });
    });

    test('decides on the document as it is at the click, not as it was drawn', () => {
      const cut = makeLayer('Cut', '#B53031');

      setDocument([makeLayer('Layer 1', '#333333'), cut], 'Layer 1');
      render(<LayerColorBar />);
      // locked since the last render, without a history step
      cut.getGroup().setAttribute('data-lock', 'true');

      fireEvent.click(swatch('#B53031'));
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#B53031', { name: 'Cut', type: 'blocked' });
    });

    test('with the mouse gives the keyboard back to the canvas; Enter and Space keep focus on the swatch', () => {
      render(<LayerColorBar />);

      const red = swatch('#B53031');

      act(() => red.focus());
      // a key press arrives as a click without a click count
      fireEvent.click(red, { detail: 0 });
      expect(red).toHaveFocus();

      fireEvent.click(red, { detail: 1 });
      expect(red).not.toHaveFocus();
      expect(mockApplySwatch).toHaveBeenCalledTimes(2);
    });
  });

  describe('keyboard', () => {
    test('one Tab stop: the swatch of the current layer, then the one last focused', () => {
      setDocument([makeLayer('Layer 1', '#333333'), makeLayer('Cut', '#B53031')], 'Cut');
      render(<LayerColorBar />);

      expect(swatches().filter((button) => button.tabIndex === 0)).toEqual([swatch('#B53031')]);

      act(() => swatch('#AA8D27').focus());
      expect(swatches().filter((button) => button.tabIndex === 0)).toEqual([swatch('#AA8D27')]);
    });

    test('arrow keys move along the bar and wrap, Home and End jump to the ends', () => {
      render(<LayerColorBar />);

      const bar = screen.getByRole('toolbar');
      const all = swatches();

      act(() => all[0].focus());
      fireEvent.keyDown(all[0], { key: 'ArrowRight' });
      expect(all[1]).toHaveFocus();
      fireEvent.keyDown(all[1], { key: 'ArrowLeft' });
      fireEvent.keyDown(all[0], { key: 'ArrowLeft' });
      expect(all[19]).toHaveFocus();
      fireEvent.keyDown(all[19], { key: 'ArrowRight' });
      expect(all[0]).toHaveFocus();
      fireEvent.keyDown(all[0], { key: 'End' });
      expect(all[19]).toHaveFocus();
      fireEvent.keyDown(all[19], { key: 'Home' });
      expect(all[0]).toHaveFocus();
      expect(bar).toContainElement(document.activeElement as HTMLElement);
    });

    test('keys used by the bar do not reach the editor shortcuts; other keys do', () => {
      const onKeyDown = jest.fn();

      render(
        <div onKeyDown={onKeyDown}>
          <LayerColorBar />
        </div>,
      );

      const first = swatches()[0];

      act(() => first.focus());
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
      ['camera preview', CanvasMode.Preview, 'select'],
      ['path editing', CanvasMode.Draw, 'pathedit'],
      ['text editing', CanvasMode.Draw, 'textedit'],
      ['curve engraving', CanvasMode.Draw, 'curve-engraving'],
      ['autofocus', CanvasMode.Draw, 'auto-focus'],
    ])('%s: the bar stays in place, dimmed, and does nothing', (_, mode, mouseMode) => {
      mockCanvasState.mode = mode;
      mockCanvasState.mouseMode = mouseMode;
      render(<LayerColorBar />);

      const bar = screen.getByRole('toolbar');

      expect(bar).toHaveAttribute('aria-disabled', 'true');
      expect(bar).toHaveClass('disabled');
      expect(swatches()).toHaveLength(20);
      swatches().forEach((button) => expect(button).toBeDisabled());
      fireEvent.click(swatch('#B53031'));
      expect(mockApplySwatch).not.toHaveBeenCalled();
    });

    test('drawing tools leave it usable', () => {
      mockCanvasState.mouseMode = 'rect';
      render(<LayerColorBar />);

      expect(screen.getByRole('toolbar')).not.toHaveAttribute('aria-disabled');
      swatches().forEach((button) => expect(button).toBeEnabled());
    });
  });

  describe('when the bar is too narrow for every colour', () => {
    test('the last cell becomes a More button holding the rest, marked when a colour in it is in use', async () => {
      setBarWidth(400);
      setDocument([makeLayer('Layer 1', '#333333'), makeLayer('Teal', '#267D81')], 'Layer 1');
      render(<LayerColorBar />);

      // (400 - 16) / 28 = 13 cells: twelve swatches and the button
      expect(swatches().map((button) => button.dataset.color)).toEqual(layerPaletteColors.slice(0, 12));

      const more = screen.getByRole('button', { name: 'More colors' });

      expect(more).toHaveAttribute('aria-expanded', 'false');
      expect(more.querySelector('.badge')).toBeInTheDocument();

      fireEvent.click(more);
      await settle();
      expect(more).toHaveAttribute('aria-expanded', 'true');

      const rest = [
        ...screen.getByRole('group', { name: 'More colors' }).querySelectorAll<HTMLButtonElement>('button'),
      ];

      expect(rest.map((button) => button.dataset.color)).toEqual(layerPaletteColors.slice(12));
      expect(rest.at(-1)).toHaveAccessibleName('Teal: Teal');

      // Enter or Space on a swatch: applied, and the popover stays for another try
      fireEvent.click(rest.at(-1)!, { detail: 0 });
      await settle();
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#267D81', { name: 'Teal', type: 'layer' });
      expect(more).toHaveAttribute('aria-expanded', 'true');

      // a pointer click has picked: applied, and the popover closes
      fireEvent.click(rest[0], { detail: 1 });
      await settle();
      expect(mockApplySwatch).toHaveBeenLastCalledWith('#7A7632', { type: 'new' });
      expect(more).toHaveAttribute('aria-expanded', 'false');
    });

    test('no mark on the button when nothing in it is in use', () => {
      setBarWidth(400);
      render(<LayerColorBar />);

      expect(screen.getByRole('button', { name: 'More colors' }).querySelector('.badge')).not.toBeInTheDocument();
    });

    test('Escape closes the popover, returns focus to the button and stays out of the editor', async () => {
      const onKeyDown = jest.fn();

      setBarWidth(400);
      render(
        <div onKeyDown={onKeyDown}>
          <LayerColorBar />
        </div>,
      );

      const more = screen.getByRole('button', { name: 'More colors' });

      fireEvent.click(more);
      await settle();

      const group = screen.getByRole('group', { name: 'More colors' });
      const [first, second] = [...group.querySelectorAll<HTMLButtonElement>('button')];

      act(() => first.focus());
      fireEvent.keyDown(first, { key: 'ArrowRight' });
      expect(second).toHaveFocus();

      fireEvent.keyDown(second, { key: 'Escape' });
      await settle();
      expect(more).toHaveAttribute('aria-expanded', 'false');
      expect(more).toHaveFocus();
      expect(onKeyDown).not.toHaveBeenCalled();
    });

    test('the button is part of the arrow-key order', () => {
      setBarWidth(400);
      render(<LayerColorBar />);

      const more = screen.getByRole('button', { name: 'More colors' });

      act(() => swatches()[11].focus());
      fireEvent.keyDown(swatches()[11], { key: 'ArrowRight' });
      expect(more).toHaveFocus();
      fireEvent.keyDown(more, { key: 'ArrowRight' });
      expect(swatches()[0]).toHaveFocus();
    });
  });

  test('right-click offers the switch that hides the bar', async () => {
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
