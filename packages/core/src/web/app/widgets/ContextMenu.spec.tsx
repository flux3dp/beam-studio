import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import * as systemHelper from '@core/helpers/system-helper';

import ContextMenu from './ContextMenu';

jest.mock('@core/helpers/system-helper', () => ({
  ...jest.requireActual('@core/helpers/system-helper'),
  isIOS: jest.fn(() => false),
}));

const mockLeaveScope = jest.fn();
const mockEnterScope = jest.fn(() => mockLeaveScope);

jest.mock('@core/helpers/shortcuts', () => ({ enterScope: () => mockEnterScope() }));

const mockIsIOS = systemHelper.isIOS as jest.Mock;
const mockOnClick = jest.fn();

describe('test ContextMenu', () => {
  beforeEach(() => {
    mockOnClick.mockClear();
    mockIsIOS.mockReturnValue(false);
  });

  it('suspends canvas shortcuts only until the scoped menu closes', async () => {
    render(
      <ContextMenu items={[{ key: 'action', label: 'Action' }]} suspendShortcuts>
        <button type="button">Trigger</button>
      </ContextMenu>,
    );

    expect(mockEnterScope).not.toHaveBeenCalled();
    fireEvent.contextMenu(screen.getByRole('button'));
    fireEvent.click(await screen.findByText('Action'));
    expect(mockEnterScope).toHaveBeenCalledTimes(1);
    expect(mockLeaveScope).toHaveBeenCalledTimes(1);
  });

  it('should render children', () => {
    render(
      <ContextMenu items={[{ key: 'test', label: 'Test Item' }]}>
        <div data-testid="trigger">Trigger</div>
      </ContextMenu>,
    );

    expect(screen.getByTestId('trigger')).toBeInTheDocument();
  });

  it('should open menu on right-click and handle click', async () => {
    render(
      <ContextMenu items={[{ key: 'action', label: 'Action' }]} onClick={mockOnClick}>
        <div data-testid="trigger">Trigger</div>
      </ContextMenu>,
    );

    fireEvent.contextMenu(screen.getByTestId('trigger'));

    await waitFor(() => {
      expect(screen.getByText('Action')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Action'));

    expect(mockOnClick).toHaveBeenCalledWith(expect.objectContaining({ key: 'action' }));
  });

  it.each(['escape', 'outside', 'command'])('clears submenu portals after closing by %s', async (method) => {
    const { getByRole, queryByRole } = render(
      <ContextMenu
        items={[{ children: [{ key: 'action', label: 'Action', onClick: mockOnClick }], key: 'more', label: 'More' }]}
      >
        <button type="button">Trigger</button>
      </ContextMenu>,
    );

    const trigger = getByRole('button');

    fireEvent.contextMenu(trigger);
    fireEvent.mouseEnter(await screen.findByText('More'));

    const action = await screen.findByText('Action');

    if (method === 'command') fireEvent.click(action);

    if (method === 'outside') {
      fireEvent.mouseDown(document.body);
      fireEvent.click(document.body);
    }

    if (method === 'escape') fireEvent.keyDown(window, { key: 'Escape', keyCode: 27 });

    await waitFor(() => expect(queryByRole('menu')).toBeNull());
    fireEvent.contextMenu(trigger);
    await screen.findByText('More');
    expect(queryByRole('menuitem', { name: 'Action' })).toBeNull();
    expect(mockOnClick).toHaveBeenCalledTimes(method === 'command' ? 1 : 0);
  });

  it.each(['click', 'contextMenu'] as const)('fits an anchored %s menu above the control group', async (action) => {
    const boundary = React.createRef<HTMLDivElement>();
    const group = React.createRef<HTMLDivElement>();
    const trigger = React.createRef<HTMLButtonElement>();
    const { getByRole } = render(
      <div ref={boundary}>
        <div ref={group}>
          <ContextMenu
            getAnchor={() => ({ boundary: boundary.current!, group: group.current!, trigger: trigger.current! })}
            getPopupContainer={() => boundary.current!}
            items={[{ key: 'fit', label: 'Fit' }]}
            placement="topRight"
            trigger={['contextMenu', 'click']}
          >
            <button ref={trigger} type="button">
              Zoom
            </button>
          </ContextMenu>
        </div>
      </div>,
    );
    const bounds = (left: number, top: number, right: number) => ({ left, right, top }) as DOMRect;

    jest.spyOn(boundary.current!, 'getBoundingClientRect').mockReturnValue(bounds(20, 50, 400));

    const groupRect = jest.spyOn(group.current!, 'getBoundingClientRect').mockReturnValue(bounds(280, 250, 400));

    jest.spyOn(trigger.current!, 'getBoundingClientRect').mockReturnValue(bounds(328, 256, 380));
    fireEvent[action](getByRole('button'));

    const popup = (await screen.findByRole('menu')).closest<HTMLElement>('.ant-dropdown')!;

    expect(boundary.current).toContainElement(popup);
    expect(popup.style.getPropertyValue('--command-menu-height')).toBe('184px');
    expect(popup.style.maxWidth).toBe('352px');

    groupRect.mockReturnValue(bounds(280, 200, 400));
    fireEvent.resize(window);
    expect(popup.style.getPropertyValue('--command-menu-height')).toBe('134px');
  });

  it('should forward rootClassName to the dropdown', async () => {
    const { baseElement } = render(
      <ContextMenu items={[{ key: 'action', label: 'Action' }]} rootClassName="custom-root">
        <div data-testid="trigger">Trigger</div>
      </ContextMenu>,
    );

    fireEvent.contextMenu(screen.getByTestId('trigger'));

    await waitFor(() => {
      expect(baseElement.querySelector('.ant-dropdown')).toHaveClass('custom-root');
    });
  });

  it('should not open menu when disabled', async () => {
    render(
      <ContextMenu disabled items={[{ key: 'test', label: 'Test Item' }]}>
        <div data-testid="trigger">Trigger</div>
      </ContextMenu>,
    );

    fireEvent.contextMenu(screen.getByTestId('trigger'));

    await waitFor(() => {
      expect(screen.queryByText('Test Item')).not.toBeInTheDocument();
    });
  });

  describe('iOS long-press', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      mockIsIOS.mockReturnValue(true);
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should dispatch contextmenu on touch target after 500ms', () => {
      render(
        <ContextMenu items={[{ key: 'test', label: 'Test Item' }]}>
          <div data-testid="trigger">Trigger</div>
        </ContextMenu>,
      );

      const trigger = screen.getByTestId('trigger');
      const spy = jest.fn();

      trigger.addEventListener('contextmenu', spy);

      act(() => {
        fireEvent.touchStart(trigger, { touches: [{ clientX: 200, clientY: 300 }] });
        jest.advanceTimersByTime(500);
      });

      expect(spy).toHaveBeenCalledTimes(1);
      expect((spy.mock.calls[0][0] as MouseEvent).clientX).toBe(200);
      expect((spy.mock.calls[0][0] as MouseEvent).clientY).toBe(300);

      trigger.removeEventListener('contextmenu', spy);
    });

    it('should not dispatch contextmenu on long-press when disabled', () => {
      render(
        <ContextMenu disabled items={[{ key: 'test', label: 'Test Item' }]}>
          <div data-testid="trigger">Trigger</div>
        </ContextMenu>,
      );

      const trigger = screen.getByTestId('trigger');
      const spy = jest.fn();

      trigger.addEventListener('contextmenu', spy);

      act(() => {
        fireEvent.touchStart(trigger, { touches: [{ clientX: 100, clientY: 100 }] });
        jest.advanceTimersByTime(500);
      });

      expect(spy).not.toHaveBeenCalled();
      trigger.removeEventListener('contextmenu', spy);
    });

    it('should cancel long-press on early touch end', () => {
      render(
        <ContextMenu items={[{ key: 'test', label: 'Test Item' }]}>
          <div data-testid="trigger">Trigger</div>
        </ContextMenu>,
      );

      const trigger = screen.getByTestId('trigger');
      const spy = jest.fn();

      trigger.addEventListener('contextmenu', spy);

      act(() => {
        fireEvent.touchStart(trigger, { touches: [{ clientX: 100, clientY: 100 }] });
        jest.advanceTimersByTime(300);
        fireEvent.touchEnd(trigger);
        jest.advanceTimersByTime(300);
      });

      expect(spy).not.toHaveBeenCalled();
      trigger.removeEventListener('contextmenu', spy);
    });

    it('should cancel long-press when touch moves beyond threshold', () => {
      render(
        <ContextMenu items={[{ key: 'test', label: 'Test Item' }]}>
          <div data-testid="trigger">Trigger</div>
        </ContextMenu>,
      );

      const trigger = screen.getByTestId('trigger');
      const spy = jest.fn();

      trigger.addEventListener('contextmenu', spy);

      act(() => {
        fireEvent.touchStart(trigger, { touches: [{ clientX: 100, clientY: 100 }] });
        jest.advanceTimersByTime(200);
        fireEvent.touchMove(trigger, { touches: [{ clientX: 120, clientY: 100 }] });
        jest.advanceTimersByTime(400);
      });

      expect(spy).not.toHaveBeenCalled();
      trigger.removeEventListener('contextmenu', spy);
    });

    it('should not cancel long-press when touch moves within threshold', () => {
      render(
        <ContextMenu items={[{ key: 'test', label: 'Test Item' }]}>
          <div data-testid="trigger">Trigger</div>
        </ContextMenu>,
      );

      const trigger = screen.getByTestId('trigger');
      const spy = jest.fn();

      trigger.addEventListener('contextmenu', spy);

      act(() => {
        fireEvent.touchStart(trigger, { touches: [{ clientX: 100, clientY: 100 }] });
        jest.advanceTimersByTime(200);
        // Move exactly 10px (at threshold) — should NOT cancel
        fireEvent.touchMove(trigger, { touches: [{ clientX: 110, clientY: 100 }] });
        jest.advanceTimersByTime(400);
      });

      expect(spy).toHaveBeenCalledTimes(1);
      trigger.removeEventListener('contextmenu', spy);
    });
  });

  describe('touch device close behavior', () => {
    beforeEach(() => {
      Object.defineProperty(window, 'ontouchstart', { configurable: true, value: null });
    });

    afterEach(() => {
      delete (window as any).ontouchstart;
    });

    it('should synthesize mousedown/click on outside touch to close dropdown', async () => {
      render(
        <ContextMenu items={[{ key: 'test', label: 'Test Item' }]}>
          <div data-testid="trigger">Trigger</div>
        </ContextMenu>,
      );

      fireEvent.contextMenu(screen.getByTestId('trigger'));

      await waitFor(() => {
        expect(screen.getByText('Test Item')).toBeInTheDocument();
      });

      const spy = jest.fn();

      document.body.addEventListener('mousedown', spy);
      fireEvent.touchStart(document.body);

      expect(spy).toHaveBeenCalled();
      document.body.removeEventListener('mousedown', spy);
    });

    it('should not synthesize mousedown when touching inside the popup', async () => {
      render(
        <ContextMenu items={[{ key: 'test', label: 'Test Item' }]}>
          <div data-testid="trigger">Trigger</div>
        </ContextMenu>,
      );

      fireEvent.contextMenu(screen.getByTestId('trigger'));

      await waitFor(() => {
        expect(screen.getByText('Test Item')).toBeInTheDocument();
      });

      const spy = jest.fn();

      document.body.addEventListener('mousedown', spy);

      const menuItem = screen.getByText('Test Item');

      fireEvent.touchStart(menuItem);

      expect(spy).not.toHaveBeenCalled();
      document.body.removeEventListener('mousedown', spy);
    });
  });
});
