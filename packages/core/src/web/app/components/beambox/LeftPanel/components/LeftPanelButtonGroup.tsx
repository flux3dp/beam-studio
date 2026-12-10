import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import { CheckOutlined } from '@ant-design/icons';
import { Popover, Tooltip } from 'antd';
import classNames from 'classnames';
import { match } from 'ts-pattern';

import shortcuts from '@core/helpers/shortcuts';

import buttonStyles from './LeftPanelButton.module.scss';
import styles from './LeftPanelButtonGroup.module.scss';
import useToolbarTooltip from './useToolbarTooltip';

const LONG_PRESS_DELAY = 500;
// A touch that moves further than this is a scroll, not a hold.
const TOUCH_MOVE_TOLERANCE = 10;

interface ToolOption {
  icon: React.ReactNode;
  id: string;
  label: string;
  onClick: () => void;
  title?: string;
}

interface Props {
  active?: boolean;
  /** How to open the options, shown under the tooltip and given as the button's description. */
  hint?: string;
  id: string;
  /** Accessible name of the options menu; defaults to the first option's label. */
  menuLabel?: string;
  options: ToolOption[];
  shortcut?: string;
  /** Grow to a 44x44 target on touch tablets (the 2D drawing tools only). */
  touchTarget?: boolean;
}

function LeftPanelButtonGroup({
  active = false,
  hint,
  id,
  menuLabel,
  options,
  shortcut,
  touchTarget = false,
}: Props): React.JSX.Element {
  // Keep only the id: the options' onClick closures change with the parent's state (e.g. inner
  // engraving mode), so the option itself must be read from the latest props.
  const [selectedId, setSelectedId] = useState(options[0]?.id);
  const selectedOption = options.find((option) => option.id === selectedId) ?? options[0];
  const [popoverOpen, setPopoverOpen] = useState(false);
  const tooltip = useToolbarTooltip();
  const closeTooltip = tooltip.close;
  const onTooltipKeyDown = tooltip.onKeyDown;
  const pressTimerRef = useRef<null | ReturnType<typeof setTimeout>>(null);
  // Set once the press passes LONG_PRESS_DELAY, so the click that follows the
  // release is swallowed instead of acting on the button. Reset on every mousedown,
  // which always precedes the click, so it can never go stale.
  const longPressedRef = useRef(false);
  const touchStartRef = useRef<null | { x: number; y: number }>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  // Set when the menu is opened from the keyboard, so the remembered row takes focus once it renders.
  const focusOnOpenRef = useRef(false);
  const hintId = useId();
  const menuId = useId();

  // Opening the options dismisses the tooltip, so it does not come back when they close.
  useEffect(() => {
    if (popoverOpen) closeTooltip();
  }, [popoverOpen, closeTooltip]);

  const focusOption = useCallback((optionId: string | undefined) => {
    if (optionId) optionRefs.current[optionId]?.focus();
  }, []);

  useEffect(() => {
    if (!popoverOpen || !focusOnOpenRef.current) return;

    focusOnOpenRef.current = false;

    // The popover content may mount after this commit; try now and once more on the next tick.
    if (optionRefs.current[selectedId]) {
      focusOption(selectedId);

      return;
    }

    const timer = setTimeout(() => focusOption(selectedId));

    return () => clearTimeout(timer);
  }, [popoverOpen, selectedId, focusOption]);

  useEffect(() => {
    if (!shortcut) return;

    return shortcuts.on([shortcut.toLowerCase()], () => {
      selectedOption.onClick();
    });
  }, [selectedOption, shortcut]);

  const clearPressTimer = useCallback(() => {
    if (pressTimerRef.current === null) return;

    clearTimeout(pressTimerRef.current);
    pressTimerRef.current = null;
  }, []);

  useEffect(() => {
    // A release anywhere ends the press, even outside the button.
    document.addEventListener('mouseup', clearPressTimer);

    return () => {
      document.removeEventListener('mouseup', clearPressTimer);
      clearPressTimer();
    };
  }, [clearPressTimer]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;

      // Keep the press from starting a native drag or text selection.
      e.preventDefault();
      clearPressTimer();
      longPressedRef.current = false;
      pressTimerRef.current = setTimeout(() => {
        longPressedRef.current = true;
        setPopoverOpen(true);
      }, LONG_PRESS_DELAY);
    },
    [clearPressTimer],
  );

  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      const touch = e.touches[0];

      clearPressTimer();
      longPressedRef.current = false;
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
      pressTimerRef.current = setTimeout(() => {
        longPressedRef.current = true;
        setPopoverOpen(true);
      }, LONG_PRESS_DELAY);
    },
    [clearPressTimer],
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      const start = touchStartRef.current;
      const touch = e.touches[0];

      if (!start || !touch) return;

      if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > TOUCH_MOVE_TOLERANCE) clearPressTimer();
    },
    [clearPressTimer],
  );

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      clearPressTimer();
      touchStartRef.current = null;

      // After a hold the menu stays open; skip the emulated mouse events and click that would run the tool.
      if (longPressedRef.current && e.cancelable) e.preventDefault();
    },
    [clearPressTimer],
  );

  const handleTouchCancel = useCallback(() => {
    clearPressTimer();
    touchStartRef.current = null;
  }, [clearPressTimer]);

  const openMenuFromKeyboard = useCallback(() => {
    focusOnOpenRef.current = true;
    setPopoverOpen(true);
  }, []);

  const handleTriggerKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      onTooltipKeyDown(e);

      // Shift+F10 and the Menu key arrive as a contextmenu event instead.
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        // Keep the canvas from nudging the selection; Alt+Down is covered by the same key.
        e.preventDefault();
        e.stopPropagation();
        openMenuFromKeyboard();
      }
    },
    [onTooltipKeyDown, openMenuFromKeyboard],
  );

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      // Prevent antd's click trigger from auto-toggling the popover.
      e.stopPropagation();

      // Enter and Space also fire a click (with detail 0), with no mousedown to reset the flag first.
      if (longPressedRef.current && e.detail !== 0) return;

      closeTooltip();
      selectedOption?.onClick();
      setPopoverOpen(false);
    },
    [selectedOption, closeTooltip],
  );

  // Right-click, Shift+F10 and the Menu key: open with focus on the remembered row.
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    focusOnOpenRef.current = true;
    setPopoverOpen(true);
  }, []);

  const handleOptionSelect = useCallback((option: ToolOption) => {
    setSelectedId(option.id);
    setPopoverOpen(false);
    option.onClick();
  }, []);

  const handleMenuKeyDown = useCallback(
    (e: React.KeyboardEvent, option: ToolOption) => {
      const index = options.findIndex(({ id: optionId }) => optionId === option.id);
      const moveFocus = (offset: number) => {
        e.preventDefault();
        focusOption(options[(index + offset + options.length) % options.length]?.id);
      };

      // Every key used here stays out of the canvas shortcuts.
      match(e.key)
        .with('ArrowDown', () => moveFocus(1))
        .with('ArrowUp', () => moveFocus(-1))
        .with('Home', () => moveFocus(-index))
        .with('End', () => moveFocus(options.length - 1 - index))
        .with('Enter', ' ', () => {
          e.preventDefault();
          handleOptionSelect(option);
          triggerRef.current?.focus();
        })
        .with('Escape', () => {
          e.preventDefault();
          setPopoverOpen(false);
          triggerRef.current?.focus();
        })
        .with('Tab', () => {
          // Leave the default action alone: from the trigger it moves on in the pressed direction.
          setPopoverOpen(false);
          triggerRef.current?.focus();
        })
        .otherwise(() => {});
      e.stopPropagation();
    },
    [focusOption, handleOptionSelect, options],
  );

  const content = (
    <div aria-label={menuLabel ?? options[0]?.label} id={menuId} role="menu">
      {options.map((option) => (
        <div
          aria-checked={option.id === selectedId}
          className={styles.option}
          id={`tool-option-${option.id}`}
          key={option.id}
          onKeyDown={(e) => handleMenuKeyDown(e, option)}
          // Selecting on mouseup covers both a plain click on the option and a
          // long-press on the button dragged onto it, where no click ever fires.
          onMouseUp={() => handleOptionSelect(option)}
          ref={(element) => {
            optionRefs.current[option.id] = element;
          }}
          role="menuitemradio"
          tabIndex={-1}
        >
          <div className={styles.optionIcon}>{option.icon}</div>
          <span className={styles.optionLabel}>{option.label}</span>
          <span className={styles.check}>{option.id === selectedId && <CheckOutlined />}</span>
        </div>
      ))}
    </div>
  );

  const title = useMemo(() => {
    let base = selectedOption?.title || selectedOption?.label;

    if (!base) return undefined;

    if (shortcut) {
      base += ` (${shortcut})`;
    }

    return base;
  }, [selectedOption, shortcut]);

  return (
    <Popover
      arrow={false}
      classNames={{ root: styles.popover }}
      content={content}
      onOpenChange={setPopoverOpen}
      open={popoverOpen}
      placement="right"
      trigger="click"
    >
      <div className={classNames(styles.wrapper, { [styles.touchTarget]: touchTarget })}>
        <Tooltip
          destroyTooltipOnHide
          getPopupContainer={() => document.body}
          mouseEnterDelay={0.3}
          onOpenChange={tooltip.onOpenChange}
          // The options popover takes precedence over the tooltip.
          open={tooltip.open && !popoverOpen}
          placement="right"
          title={
            hint ? (
              <>
                <div className={styles.tooltipTitle}>{title}</div>
                <div className={styles.tooltipHint}>{hint}</div>
              </>
            ) : (
              title
            )
          }
        >
          <button
            aria-controls={popoverOpen ? menuId : undefined}
            aria-describedby={hint ? hintId : undefined}
            aria-expanded={popoverOpen}
            aria-haspopup="menu"
            aria-label={title}
            aria-pressed={active}
            className={classNames(buttonStyles.container, {
              [buttonStyles.active]: active,
              [buttonStyles.open]: popoverOpen,
              [buttonStyles.touchTarget]: touchTarget,
            })}
            id={id}
            onBlur={tooltip.onBlur}
            onClick={handleClick}
            onContextMenu={handleContextMenu}
            onFocus={tooltip.onFocus}
            onKeyDown={handleTriggerKeyDown}
            onMouseDown={handleMouseDown}
            onPointerEnter={tooltip.onPointerEnter}
            onTouchCancel={handleTouchCancel}
            onTouchEnd={handleTouchEnd}
            onTouchMove={handleTouchMove}
            onTouchStart={handleTouchStart}
            ref={triggerRef}
            type="button"
          >
            {selectedOption?.icon}
            <span className={styles.indicator} />
          </button>
        </Tooltip>
        {hint && (
          <span className={styles.visuallyHidden} id={hintId}>
            {hint}
          </span>
        )}
      </div>
    </Popover>
  );
}

export default LeftPanelButtonGroup;
