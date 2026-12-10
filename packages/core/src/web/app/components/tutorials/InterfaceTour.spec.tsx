import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import shortcuts from '@core/helpers/shortcuts';
import type { ITutorialDialog } from '@core/interfaces/ITutorial';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { INFO: 'info' },
}));

import InterfaceTour, { SETTLE_MS } from './InterfaceTour';

type Box = { height: number; left: number; top: number; width: number };

const addTarget = (id: string, box: Box) => {
  const element = document.createElement('div');
  const current = { ...box };

  element.id = id;
  element.getBoundingClientRect = () =>
    ({
      ...current,
      bottom: current.top + current.height,
      right: current.left + current.width,
      x: current.left,
      y: current.top,
    }) as DOMRect;
  document.body.appendChild(element);

  return { element, move: (next: Partial<Box>) => Object.assign(current, next) };
};

const steps: ITutorialDialog[] = [
  { placement: 'right', refElementId: 'target-a', text: 'Card A' },
  { placement: 'bottom', refElementId: 'target-b', text: 'Card B' },
  { highlightElementIds: ['target-c', 'target-d'], placement: 'right', refElementId: 'target-c', text: 'Card C' },
];

const press = async (key: string, init: { repeat?: boolean } = {}) => {
  await act(async () => {
    fireEvent.keyDown(window, { key, ...init });
    fireEvent.keyUp(window, { key });
  });
};

const settle = async () => {
  await act(async () => {
    jest.advanceTimersByTime(SETTLE_MS + 20);
  });
};

describe('InterfaceTour', () => {
  let targetA: ReturnType<typeof addTarget>;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    useScreenStore.setState({ isMobile: false });
    document.body.innerHTML = '';
    targetA = addTarget('target-a', { height: 40, left: 10, top: 100, width: 40 });
    addTarget('target-b', { height: 40, left: 400, top: 10, width: 40 });
    addTarget('target-c', { height: 40, left: 10, top: 300, width: 40 });
    addTarget('target-d', { height: 40, left: 10, top: 350, width: 40 });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const renderTour = (onClose = jest.fn(), tourSteps = steps) => {
    const result = render(<InterfaceTour onClose={onClose} steps={tourSteps} />);
    const ring = () => result.container.querySelector('.ring');
    const card = () => result.container.querySelector('.card') as HTMLElement | null;

    return { ...result, card, onClose, ring };
  };

  it('rings the target, walks the cards and finishes on Done', async () => {
    const { card, getByText, onClose, ring } = renderTour();

    await settle();
    expect(getByText('Card A')).toBeInTheDocument();
    expect(getByText('Step 1 / 3')).toBeInTheDocument();
    expect(ring()).toHaveStyle({ height: '48px', left: '6px', top: '96px', width: '48px' });
    // beside the ring and the arrow
    expect(card()).toHaveStyle({ left: '68px', top: '120px' });

    await act(async () => fireEvent.click(getByText('Next')));
    await settle();
    expect(getByText('Card B')).toBeInTheDocument();

    await act(async () => fireEvent.click(getByText('Next')));
    await settle();
    expect(getByText('Card C')).toBeInTheDocument();
    // the ring surrounds both highlighted controls
    expect(ring()).toHaveStyle({ height: '98px', top: '296px' });

    await act(async () => fireEvent.click(getByText('Done')));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith('completed');
  });

  it('swallows clicks outside the card', async () => {
    const targetClick = jest.fn();

    targetA.element.addEventListener('click', targetClick);

    const { container, getByText, onClose } = renderTour();

    await settle();
    fireEvent.click(container.querySelector('.overlay')!);
    expect(targetClick).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(getByText('Card A')).toBeInTheDocument();
  });

  it('follows its target when the window is resized', async () => {
    const { card, ring } = renderTour();

    await settle();
    targetA.move({ top: 200 });
    await act(async () => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(ring()).toHaveStyle({ top: '196px' });
    expect(card()).toHaveStyle({ top: '220px' });
  });

  it('follows its target when a panel scrolls', async () => {
    const { ring } = renderTour();

    await settle();
    targetA.move({ top: 150 });
    await act(async () => {
      targetA.element.dispatchEvent(new Event('scroll'));
    });
    expect(ring()).toHaveStyle({ top: '146px' });
  });

  it('leaves out a card whose control is not on screen and renumbers the rest', async () => {
    document.getElementById('target-b')!.remove();

    const { getByText, onClose, queryByText } = renderTour();

    await settle();
    expect(getByText('Step 1 / 2')).toBeInTheDocument();

    await act(async () => fireEvent.click(getByText('Next')));
    await settle();
    expect(queryByText('Card B')).not.toBeInTheDocument();
    expect(getByText('Card C')).toBeInTheDocument();
    expect(getByText('Step 2 / 2')).toBeInTheDocument();

    await act(async () => fireEvent.click(getByText('Done')));
    expect(onClose).toHaveBeenCalledWith('completed');
  });

  it('moves on when the current control disappears, and back from the last card', async () => {
    const { getByText, queryByText } = renderTour();

    await settle();
    targetA.move({ height: 0, width: 0 });
    await act(async () => {
      window.dispatchEvent(new Event('resize'));
    });
    await settle();
    expect(queryByText('Card A')).not.toBeInTheDocument();
    expect(getByText('Card B')).toBeInTheDocument();
    expect(getByText('Step 1 / 2')).toBeInTheDocument();

    await act(async () => fireEvent.click(getByText('Next')));
    await settle();
    document.getElementById('target-c')!.remove();
    await act(async () => {
      window.dispatchEvent(new Event('resize'));
    });
    await settle();
    expect(getByText('Card B')).toBeInTheDocument();
    expect(getByText('Step 1 / 1')).toBeInTheDocument();
  });

  it('ends without completing when no control is left', async () => {
    document.body.innerHTML = '';

    const { onClose } = renderTour();

    await settle();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith('skipped');
  });

  it('ends without completing when the window becomes mobile', async () => {
    const { container, onClose } = renderTour();

    await settle();
    await act(async () => useScreenStore.setState({ isMobile: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith('skipped');
    expect(container).toBeTruthy();
  });

  it('runs onEnter when its card is shown and waits for the control it reveals', async () => {
    const onEnter = jest.fn(() => addTarget('late', { height: 40, left: 600, top: 300, width: 40 }));
    const { getByText } = renderTour(jest.fn(), [
      steps[0],
      { onEnter, placement: 'left', refElementId: 'late', text: 'Late card' },
    ]);

    await settle();
    // not judged missing before it is shown
    expect(getByText('Step 1 / 2')).toBeInTheDocument();
    expect(onEnter).not.toHaveBeenCalled();

    await act(async () => fireEvent.click(getByText('Next')));
    await settle();
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(getByText('Late card')).toBeInTheDocument();
  });

  describe('footer and keyboard', () => {
    it('has Skip tour, Back (disabled on the first card) and Next, with focus on Next', async () => {
      const { getByRole } = renderTour();

      await settle();
      expect(getByRole('dialog', { name: 'Interface Tour' })).toBeInTheDocument();
      expect(getByRole('button', { name: 'Skip tour' })).toBeEnabled();
      expect(getByRole('button', { name: 'Back' })).toBeDisabled();
      expect(getByRole('button', { name: 'Next' })).toHaveFocus();
    });

    it('moves exactly one card with Back and Next', async () => {
      const { getByRole, getByText } = renderTour();

      await settle();
      await act(async () => fireEvent.click(getByRole('button', { name: 'Next' })));
      await settle();
      expect(getByText('Card B')).toBeInTheDocument();
      expect(getByRole('button', { name: 'Back' })).toBeEnabled();

      await act(async () => fireEvent.click(getByRole('button', { name: 'Back' })));
      await settle();
      expect(getByText('Card A')).toBeInTheDocument();
      expect(getByText('Step 1 / 3')).toBeInTheDocument();
      // Back is disabled again: focus goes to Next
      expect(getByRole('button', { name: 'Next' })).toHaveFocus();
    });

    it('moves with the arrow keys, stops at both ends and never finishes', async () => {
      const { getByText, onClose } = renderTour();

      await settle();
      await press('ArrowLeft');
      expect(getByText('Card A')).toBeInTheDocument();
      await press('ArrowRight');
      await settle();
      await press('ArrowRight', { repeat: true });
      await settle();
      expect(getByText('Card B')).toBeInTheDocument();
      await press('ArrowRight');
      await settle();
      await press('ArrowRight');
      await settle();
      expect(getByText('Card C')).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      await press('ArrowLeft');
      await settle();
      expect(getByText('Card B')).toBeInTheDocument();
    });

    it.each([
      ['Skip tour', async (getByRole) => fireEvent.click(getByRole('button', { name: 'Skip tour' }))],
      ['Escape', async () => press('Escape')],
    ] as const)('%s leaves at once from any card, with the restart hint', async (_, leave) => {
      const { getByRole, onClose } = renderTour();

      await settle();
      await act(async () => fireEvent.click(getByRole('button', { name: 'Next' })));
      await settle();
      await act(async () => {
        await leave(getByRole);
      });
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledWith('skipped');
      expect(mockOpenMessage).toHaveBeenCalledTimes(1);
      expect(mockOpenMessage).toHaveBeenCalledWith({
        content: 'Tour skipped. Restart it from Help > Interface Tour.',
        level: 'info',
      });
      // a second key press does nothing more
      await press('Escape');
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('owns the keyboard while open and gives every shortcut back when it closes', async () => {
      const editorShortcut = jest.fn();
      const unregister = shortcuts.on(['F2'], editorShortcut);

      try {
        const { getByRole, unmount } = renderTour();

        await settle();
        await press('F2');
        expect(editorShortcut).not.toHaveBeenCalled();

        await act(async () => fireEvent.click(getByRole('button', { name: 'Skip tour' })));
        // the scope is left before the caller is told, so the next start-up dialog gets the keys
        expect(shortcuts.isInBaseScope()).toBe(true);
        unmount();
        await press('F2');
        expect(editorShortcut).toHaveBeenCalledTimes(1);
      } finally {
        unregister();
      }
    });

    it('leaves the shortcut scope when unmounted without closing', async () => {
      const { unmount } = renderTour();

      expect(shortcuts.isInBaseScope()).toBe(false);
      unmount();
      expect(shortcuts.isInBaseScope()).toBe(true);
    });

    it('keeps Space on a tour button away from the editor', async () => {
      const documentKeyDown = jest.fn();

      document.addEventListener('keydown', documentKeyDown);

      try {
        const { getByRole } = renderTour();

        await settle();
        fireEvent.keyDown(getByRole('button', { name: 'Next' }), { key: ' ' });
        expect(documentKeyDown).not.toHaveBeenCalled();
      } finally {
        document.removeEventListener('keydown', documentKeyDown);
      }
    });

    it('keeps Tab on the card buttons', async () => {
      const { getByRole } = renderTour();

      await settle();
      fireEvent.keyDown(getByRole('button', { name: 'Next' }), { key: 'Tab' });
      expect(getByRole('button', { name: 'Skip tour' })).toHaveFocus();
      fireEvent.keyDown(getByRole('button', { name: 'Skip tour' }), { key: 'Tab', shiftKey: true });
      expect(getByRole('button', { name: 'Next' })).toHaveFocus();
    });

    it('announces each card once in a polite live region', async () => {
      const { container } = renderTour();

      await settle();
      expect(container.querySelector('[aria-live="polite"]')).toHaveTextContent('Step 1 / 3 Card A');
    });
  });
});
