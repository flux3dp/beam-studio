import React, { cloneElement, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEventHandler, ReactElement } from 'react';

import { ConfigProvider, Dropdown } from 'antd';
import type { DropdownProps, MenuProps } from 'antd';
import classNames from 'classnames';

import { compactDropdownTheme } from '@core/app/constants/antd-config';
import shortcuts from '@core/helpers/shortcuts';
import { isIOS } from '@core/helpers/system-helper';

import styles from './ContextMenu.module.scss';

interface MenuAnchor {
  boundary: HTMLElement;
  group: HTMLElement;
  trigger: HTMLElement;
}

interface ContextMenuProps {
  children: ReactElement;
  disabled?: boolean;
  /** Align to the trigger and the space above its group, including for a context click. */
  getAnchor?: () => MenuAnchor | undefined;
  getPopupContainer?: DropdownProps['getPopupContainer'];
  /** Defer reading the live drawing until the menu opens. */
  items: (() => MenuProps['items']) | MenuProps['items'];
  onClick?: MenuProps['onClick'];
  placement?: DropdownProps['placement'];
  rootClassName?: string;
  suspendShortcuts?: boolean;
  trigger?: DropdownProps['trigger'];
}

const LONG_PRESS_DURATION = 500;
const MOVE_THRESHOLD = 10;
const isTouchDevice = () => typeof window !== 'undefined' && 'ontouchstart' in window;

let touchCloseRegistered = false;

const registerTouchClose = () => {
  if (!isTouchDevice() || touchCloseRegistered) return;

  touchCloseRegistered = true;
  document.addEventListener(
    'touchstart',
    (e: TouchEvent) => {
      // TODO(antd-v6): verify .ant-dropdown and .ant-dropdown-hidden class names still apply
      const popup = document.querySelector('.ant-dropdown:not(.ant-dropdown-hidden)');

      if (!popup) return;

      if (e.target instanceof Element && e.target.closest('.ant-dropdown, .ant-dropdown-menu-submenu-popup')) return;

      // Synthesize mousedown + click on document.body — @rc-component/trigger
      // listens for mousedown (via useWinClick) to dismiss context-menu-triggered
      // dropdowns. Mobile browsers don't reliably fire these from touch interactions.
      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    },
    { passive: true },
  );
};

const ContextMenu = ({
  children,
  disabled,
  getAnchor,
  getPopupContainer,
  items,
  onClick,
  placement,
  rootClassName,
  suspendShortcuts,
  trigger = ['contextMenu'],
}: ContextMenuProps) => {
  const [open, setOpen] = useState(false);
  const [openKeys, setOpenKeys] = useState<string[]>([]);
  const [anchor, setAnchor] = useState<{ height: number; offset: [number, number]; width: number }>();
  const popupClass = classNames(styles.commands, rootClassName);
  const changeOpen = useCallback((next: boolean) => {
    setOpen(next);

    if (!next) setOpenKeys([]);
  }, []);

  useEffect(() => {
    if (disabled) changeOpen(false);
  }, [disabled, changeOpen]);

  useEffect(
    () => (suspendShortcuts && open && !disabled ? shortcuts.enterScope() : undefined),
    [suspendShortcuts, open, disabled],
  );

  useLayoutEffect(() => {
    if (!open || !getAnchor) return;

    const elements = getAnchor();

    if (!elements) return;

    const measure = () => {
      const bounds = elements.boundary.getBoundingClientRect();
      const triggerRect = elements.trigger.getBoundingClientRect();
      const groupTop = elements.group.getBoundingClientRect().top;
      const right = Math.min(triggerRect.right, bounds.right - 8, window.innerWidth - 8);

      setAnchor({
        height: Math.max(0, groupTop - Math.max(0, bounds.top) - 16),
        offset: [right - triggerRect.right, groupTop - triggerRect.top - 8],
        width: Math.max(0, right - Math.max(0, bounds.left) - 8),
      });
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : undefined;

    Object.values(elements).forEach((el) => observer?.observe(el));
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    measure();

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [getAnchor, open]);

  const needsLongPress = trigger.includes('contextMenu') && isIOS();
  const timerRef = useRef<null | ReturnType<typeof setTimeout>>(null);
  const touchStartRef = useRef<null | { x: number; y: number }>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    touchStartRef.current = null;
  }, []);

  useEffect(() => {
    if (!needsLongPress || disabled) return undefined;

    const el = wrapperRef.current;

    if (!el) return undefined;

    const handleTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];

      if (!touch) return;

      const target = e.target as Element;

      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
      timerRef.current = setTimeout(() => {
        // Dispatch synthetic contextmenu on the original touch target so it
        // bubbles through the DOM (e.g. #workarea captures the position for
        // paste via setLastClickPoint) before reaching Dropdown's trigger.
        if (!target.isConnected) return;

        target.dispatchEvent(
          new MouseEvent('contextmenu', {
            bubbles: true,
            clientX: touch.clientX,
            clientY: touch.clientY,
          }),
        );
        timerRef.current = null;
      }, LONG_PRESS_DURATION);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!touchStartRef.current || !timerRef.current) return;

      const touch = e.touches[0];
      const dx = touch.clientX - touchStartRef.current.x;
      const dy = touch.clientY - touchStartRef.current.y;

      if (Math.sqrt(dx * dx + dy * dy) > MOVE_THRESHOLD) {
        clearTimer();
      }
    };

    const handleTouchEnd = () => {
      clearTimer();
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: true });
    el.addEventListener('touchend', handleTouchEnd);
    el.addEventListener('touchcancel', handleTouchEnd);

    return () => {
      clearTimer();
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [needsLongPress, disabled, clearTimer]);

  useEffect(() => {
    registerTouchClose();
  }, []);

  const child = children as ReactElement<{ onContextMenu?: MouseEventHandler }>;
  const triggerChild =
    getAnchor && trigger.includes('contextMenu') && !disabled
      ? cloneElement(child, {
          onContextMenu: (event) => {
            child.props.onContextMenu?.(event);
            event.preventDefault();
            changeOpen(true);
          },
        })
      : children;

  const content = needsLongPress ? (
    <div ref={wrapperRef} style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}>
      {triggerChild}
    </div>
  ) : (
    triggerChild
  );

  return (
    <ConfigProvider theme={compactDropdownTheme}>
      <Dropdown
        align={
          getAnchor && anchor ? { offset: anchor.offset, overflow: { adjustX: false, adjustY: false } } : undefined
        }
        autoFocus={getAnchor ? true : undefined}
        destroyPopupOnHide
        disabled={disabled}
        getPopupContainer={getPopupContainer}
        menu={{
          items: typeof items === 'function' ? (open ? items() : []) : items,
          onClick,
          onOpenChange: setOpenKeys,
          openKeys,
          rootClassName: popupClass,
        }}
        onOpenChange={changeOpen}
        open={!disabled && open}
        overlayStyle={
          getAnchor && anchor
            ? ({ '--command-menu-height': `${anchor.height}px`, maxWidth: anchor.width } as CSSProperties)
            : undefined
        }
        placement={placement}
        rootClassName={popupClass}
        trigger={getAnchor ? trigger.filter((action) => action !== 'contextMenu') : trigger}
      >
        {content}
      </Dropdown>
    </ConfigProvider>
  );
};

export default ContextMenu;
