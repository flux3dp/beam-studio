import { useCallback, useRef, useState } from 'react';
import type React from 'react';

const isKeyboardFocus = (element: Element): boolean => {
  try {
    return element.matches(':focus-visible');
  } catch {
    // Engines without :focus-visible support: treat every focus as a keyboard focus.
    return true;
  }
};

/**
 * Open state of a left toolbar tooltip: shown after the hover delay (antd) or at once on keyboard focus,
 * closed on blur, mouse leave, Escape and activation. After a dismissal antd only reopens it on a fresh
 * hover, and focus only on a fresh focus. A touch never opens it, so a tap only activates the tool.
 */
const useToolbarTooltip = () => {
  const [open, setOpen] = useState(false);
  const pointerTypeRef = useRef<string>('mouse');

  // A tap emulates mouseenter, which would start antd's hover delay.
  const onPointerEnter = useCallback((e: React.PointerEvent) => {
    pointerTypeRef.current = e.pointerType;
  }, []);
  const onOpenChange = useCallback((value: boolean) => {
    if (value && pointerTypeRef.current === 'touch') return;

    setOpen(value);
  }, []);
  const close = useCallback(() => setOpen(false), []);
  const onFocus = useCallback((e: React.FocusEvent<HTMLElement>) => {
    if (isKeyboardFocus(e.currentTarget)) setOpen(true);
  }, []);
  // Escape only closes the tooltip; the event keeps propagating for everything else.
  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') setOpen(false);
  }, []);

  return { close, onBlur: close, onFocus, onKeyDown, onOpenChange, onPointerEnter, open };
};

export default useToolbarTooltip;
