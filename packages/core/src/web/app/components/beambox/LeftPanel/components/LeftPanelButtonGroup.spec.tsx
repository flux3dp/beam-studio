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
});
