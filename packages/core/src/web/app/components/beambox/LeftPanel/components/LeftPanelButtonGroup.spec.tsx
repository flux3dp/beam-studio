import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

const mockShortcutHandlers: Record<string, () => void> = {};

jest.mock('@core/helpers/shortcuts', () => ({
  on: (keys: string[], handler: () => void) => {
    keys.forEach((key) => {
      mockShortcutHandlers[key] = handler;
    });

    return () => {
      keys.forEach((key) => {
        if (mockShortcutHandlers[key] === handler) delete mockShortcutHandlers[key];
      });
    };
  },
}));

import LeftPanelButtonGroup from './LeftPanelButtonGroup';

const getVisibleTooltip = () => document.querySelector('.ant-tooltip:not(.ant-tooltip-hidden) [role="tooltip"]');

const makeOptions = (onText: () => void, onFitText: () => void) => [
  { icon: <span>T</span>, id: 'Text', label: 'Text', onClick: onText },
  { icon: <span>F</span>, id: 'FitText', label: 'Fit Text', onClick: onFitText },
];

describe('test LeftPanelButtonGroup', () => {
  it('should call the latest onClick of the selected option after options change', () => {
    const oldText = jest.fn();
    const newText = jest.fn();
    const { container, rerender } = render(
      <LeftPanelButtonGroup id="left-Text" options={makeOptions(oldText, jest.fn())} shortcut="T" />,
    );

    rerender(<LeftPanelButtonGroup id="left-Text" options={makeOptions(newText, jest.fn())} shortcut="T" />);

    fireEvent.click(container.querySelector('#left-Text')!);
    expect(newText).toHaveBeenCalledTimes(1);
    expect(oldText).not.toHaveBeenCalled();

    mockShortcutHandlers.t();
    expect(newText).toHaveBeenCalledTimes(2);
    expect(oldText).not.toHaveBeenCalled();
  });

  it('should keep the selected option across options changes', () => {
    const oldFitText = jest.fn();
    const newFitText = jest.fn();
    const { container, getByText, rerender } = render(
      <LeftPanelButtonGroup id="left-Text" options={makeOptions(jest.fn(), oldFitText)} />,
    );

    fireEvent.contextMenu(container.querySelector('#left-Text')!);
    fireEvent.mouseUp(getByText('Fit Text'));
    expect(oldFitText).toHaveBeenCalledTimes(1);

    rerender(<LeftPanelButtonGroup id="left-Text" options={makeOptions(jest.fn(), newFitText)} />);
    fireEvent.click(container.querySelector('#left-Text')!);
    expect(newFitText).toHaveBeenCalledTimes(1);
    expect(oldFitText).toHaveBeenCalledTimes(1);
  });

  it('should be a native button that runs the selected option from the keyboard after a long press', () => {
    jest.useFakeTimers();

    const onText = jest.fn();
    const { getByRole } = render(
      <LeftPanelButtonGroup id="left-Text" options={makeOptions(onText, jest.fn())} shortcut="T" />,
    );
    const button = getByRole('button', { name: 'Text (T)' });

    expect(button).toHaveAttribute('id', 'left-Text');
    expect(button).toHaveAttribute('aria-pressed', 'false');

    // A long press opens the options; the mouse click that follows the release is swallowed
    fireEvent.mouseDown(button, { button: 0 });
    jest.advanceTimersByTime(600);
    fireEvent.mouseUp(button);
    fireEvent.click(button, { detail: 1 });
    expect(onText).not.toHaveBeenCalled();

    // Enter or Space on the focused button fires a click with detail 0, with no mousedown before it
    fireEvent.click(button, { detail: 0 });
    expect(onText).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('should expose the active state as aria-pressed', () => {
    const { getByRole } = render(
      <LeftPanelButtonGroup active id="left-Text" options={makeOptions(jest.fn(), jest.fn())} />,
    );

    expect(getByRole('button', { name: 'Text' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the current option and shortcut in a tooltip, which the options popover replaces', async () => {
    const { getByRole } = render(
      <LeftPanelButtonGroup id="left-Text" options={makeOptions(jest.fn(), jest.fn())} shortcut="T" />,
    );
    const button = getByRole('button', { name: 'Text (T)' });

    expect(button).not.toHaveAttribute('title');
    act(() => button.focus());
    await waitFor(() => expect(getVisibleTooltip()).toHaveTextContent('Text (T)'));

    fireEvent.contextMenu(button);
    await waitFor(() => expect(getVisibleTooltip()).toBeNull());
    expect(document.querySelector('#tool-option-FitText')).not.toHaveAttribute('title');
  });

  describe('options menu from the keyboard', () => {
    const renderGroup = (onText = jest.fn(), onFitText = jest.fn()) => {
      const utils = render(
        <LeftPanelButtonGroup
          hint="Hold or press Down Arrow to choose Text or Text Box."
          id="left-Text"
          options={makeOptions(onText, onFitText)}
          shortcut="T"
        />,
      );

      return { ...utils, button: utils.getByRole('button', { name: 'Text (T)' }) };
    };

    it('describes how to open the options and shows the hint under the tooltip name', async () => {
      const { button, getByText } = renderGroup();

      expect(button).toHaveAttribute('aria-haspopup', 'menu');
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(button).toHaveAccessibleDescription('Hold or press Down Arrow to choose Text or Text Box.');
      expect(getByText('Hold or press Down Arrow to choose Text or Text Box.')).toBeInTheDocument();

      act(() => button.focus());
      await waitFor(() =>
        expect(getVisibleTooltip()).toHaveTextContent('Text (T)Hold or press Down Arrow to choose Text or Text Box.'),
      );
    });

    it('opens with Down Arrow on the remembered row without running a tool or reaching shortcuts', async () => {
      const onText = jest.fn();
      const windowKeyDown = jest.fn();

      window.addEventListener('keydown', windowKeyDown);

      const { button, getAllByRole, getByRole } = renderGroup(onText);

      act(() => button.focus());
      fireEvent.keyDown(button, { key: 'ArrowDown' });

      const menu = await waitFor(() => getByRole('menu'));
      const rows = getAllByRole('menuitemradio');

      expect(menu).toBeInTheDocument();
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveAttribute('aria-checked', 'true');
      expect(rows[1]).toHaveAttribute('aria-checked', 'false');
      await waitFor(() => expect(rows[0]).toHaveFocus());
      expect(button).toHaveAttribute('aria-expanded', 'true');
      expect(onText).not.toHaveBeenCalled();

      // keys inside the menu are consumed before the canvas shortcuts
      fireEvent.keyDown(rows[0], { key: 'ArrowUp' });
      expect(rows[1]).toHaveFocus();
      fireEvent.keyDown(rows[1], { key: 'ArrowDown' });
      expect(rows[0]).toHaveFocus();
      expect(windowKeyDown).not.toHaveBeenCalled();
      window.removeEventListener('keydown', windowKeyDown);
    });

    it('chooses Text Box with Down Arrow and Enter, runs it once and remembers it', async () => {
      const onText = jest.fn();
      const onFitText = jest.fn();
      const { button, getAllByRole, getByRole } = renderGroup(onText, onFitText);

      act(() => button.focus());
      fireEvent.keyDown(button, { key: 'ArrowDown' });
      await waitFor(() => expect(getAllByRole('menuitemradio')[0]).toHaveFocus());
      fireEvent.keyDown(getAllByRole('menuitemradio')[0], { key: 'ArrowDown' });
      fireEvent.keyDown(getAllByRole('menuitemradio')[1], { key: 'Enter' });

      expect(onFitText).toHaveBeenCalledTimes(1);
      expect(onText).not.toHaveBeenCalled();
      expect(getByRole('button', { name: 'Fit Text (T)' })).toHaveFocus();

      // reopening puts the check and the focus on Text Box
      fireEvent.keyDown(getByRole('button', { name: 'Fit Text (T)' }), { key: 'ArrowDown' });
      await waitFor(() => expect(getAllByRole('menuitemradio')[1]).toHaveFocus());
      expect(getAllByRole('menuitemradio')[1]).toHaveAttribute('aria-checked', 'true');
      fireEvent.keyDown(getAllByRole('menuitemradio')[1], { key: 'Escape' });

      mockShortcutHandlers.t();
      expect(onFitText).toHaveBeenCalledTimes(2);
    });

    it('closes on Escape without choosing and returns focus to the trigger', async () => {
      const onText = jest.fn();
      const onFitText = jest.fn();
      const { button, getAllByRole } = renderGroup(onText, onFitText);

      act(() => button.focus());
      fireEvent.keyDown(button, { key: 'ArrowDown' });
      await waitFor(() => expect(getAllByRole('menuitemradio')[0]).toHaveFocus());
      fireEvent.keyDown(getAllByRole('menuitemradio')[0], { key: 'Escape' });

      expect(button).toHaveFocus();
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(onText).not.toHaveBeenCalled();
      expect(onFitText).not.toHaveBeenCalled();
    });

    it('still runs the current option on a click without opening the menu', () => {
      const onText = jest.fn();
      const { button, queryByRole } = renderGroup(onText);

      fireEvent.click(button, { detail: 1 });
      expect(onText).toHaveBeenCalledTimes(1);
      expect(queryByRole('menu')).not.toBeInTheDocument();
      expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    it('opens on a touch hold and ignores a touch that moves away', () => {
      jest.useFakeTimers();

      const onText = jest.fn();
      const { button } = renderGroup(onText);

      fireEvent.touchStart(button, { touches: [{ clientX: 10, clientY: 10 }] });
      fireEvent.touchMove(button, { touches: [{ clientX: 10, clientY: 40 }] });
      act(() => jest.advanceTimersByTime(600));
      fireEvent.touchEnd(button);
      expect(button).toHaveAttribute('aria-expanded', 'false');

      fireEvent.touchStart(button, { touches: [{ clientX: 10, clientY: 10 }] });
      act(() => jest.advanceTimersByTime(600));
      fireEvent.touchEnd(button);
      expect(button).toHaveAttribute('aria-expanded', 'true');
      expect(onText).not.toHaveBeenCalled();
      jest.useRealTimers();
    });
  });

  describe('menu-button openers', () => {
    const renderGroup = (onText = jest.fn(), onFitText = jest.fn()) => {
      const utils = render(
        <LeftPanelButtonGroup
          id="left-Text"
          menuLabel="Text tools"
          options={makeOptions(onText, onFitText)}
          shortcut="T"
        />,
      );

      return { ...utils, button: utils.getByRole('button', { name: 'Text (T)' }) };
    };

    it.each([
      ['Right Arrow', { key: 'ArrowRight' }],
      ['Alt+Down Arrow', { altKey: true, key: 'ArrowDown' }],
    ])('%s opens the named menu on the checked row without running a tool', async (_, init) => {
      const onText = jest.fn();
      const windowKeyDown = jest.fn();

      window.addEventListener('keydown', windowKeyDown);

      const { button, getAllByRole, getByRole } = renderGroup(onText);

      act(() => button.focus());
      fireEvent.keyDown(button, init);

      const menu = await waitFor(() => getByRole('menu', { name: 'Text tools' }));

      await waitFor(() => expect(getAllByRole('menuitemradio')[0]).toHaveFocus());
      expect(button).toHaveAttribute('aria-controls', menu.id);
      expect(onText).not.toHaveBeenCalled();
      expect(windowKeyDown).not.toHaveBeenCalled();
      window.removeEventListener('keydown', windowKeyDown);
    });

    it('Shift+F10 / the Menu key (contextmenu) focus the checked row', async () => {
      const { button, getAllByRole } = renderGroup();

      act(() => button.focus());
      fireEvent.contextMenu(button);
      await waitFor(() => expect(getAllByRole('menuitemradio')[0]).toHaveFocus());
    });

    it('moves with Home / End and picks with Space once, returning focus to the trigger', async () => {
      const onText = jest.fn();
      const onFitText = jest.fn();
      const { button, getAllByRole, getByRole } = renderGroup(onText, onFitText);

      act(() => button.focus());
      fireEvent.keyDown(button, { key: 'ArrowRight' });
      await waitFor(() => expect(getAllByRole('menuitemradio')[0]).toHaveFocus());
      fireEvent.keyDown(getAllByRole('menuitemradio')[0], { key: 'End' });
      expect(getAllByRole('menuitemradio')[1]).toHaveFocus();
      fireEvent.keyDown(getAllByRole('menuitemradio')[1], { key: 'Home' });
      expect(getAllByRole('menuitemradio')[0]).toHaveFocus();
      fireEvent.keyDown(getAllByRole('menuitemradio')[0], { key: 'ArrowDown' });
      fireEvent.keyDown(getAllByRole('menuitemradio')[1], { key: ' ' });

      expect(onFitText).toHaveBeenCalledTimes(1);
      expect(onText).not.toHaveBeenCalled();

      const trigger = getByRole('button', { name: 'Fit Text (T)' });

      expect(trigger).toHaveFocus();
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(trigger).not.toHaveAttribute('aria-controls');

      // Enter on the closed trigger still runs the current option
      fireEvent.click(trigger, { detail: 0 });
      expect(onFitText).toHaveBeenCalledTimes(2);
    });
  });
});
