import React, { useEffect, useState } from 'react';

import { CloseOutlined } from '@ant-design/icons';
import { Alert } from 'antd';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';

import styles from './LandscapeHint.module.scss';

// a phone turned sideways: too wide for the phone layout, too short for the desktop one
export const LANDSCAPE_TOUCH_QUERY =
  '(min-width: 601px) and (max-width: 1024px) and (max-height: 500px) and (orientation: landscape) and (pointer: coarse)';
export const SHOWN_KEY = 'landscape-tools-hint-shown';

const matchesQuery = (): boolean => Boolean(window.matchMedia?.(LANDSCAPE_TOUCH_QUERY).matches);

const hasBeenShown = (): boolean => {
  try {
    return sessionStorage.getItem(SHOWN_KEY) === '1';
  } catch {
    return false;
  }
};

const markShown = (): void => {
  try {
    sessionStorage.setItem(SHOWN_KEY, '1');
  } catch {
    // private mode: the hint may then come back on reload
  }
};

/** A dialog, a drawer or text entry has the user's attention: the hint waits. */
const isAttentionElsewhere = (): boolean => {
  const isModalOpen = Array.from(document.querySelectorAll<HTMLElement>('.ant-modal-wrap')).some(
    (wrap) => wrap.style.display !== 'none',
  );

  if (isModalOpen || document.querySelector('.ant-drawer-open')) return true;

  const active = document.activeElement as HTMLElement | null;

  return Boolean(active && (active.isContentEditable || ['INPUT', 'TEXTAREA'].includes(active.tagName)));
};

/**
 * Once per browser tab, on a short landscape touchscreen, tells the user where the tools went: the phone
 * layout (bottom tab bar) only applies upright, sideways the desktop layout is squeezed in.
 */
const LandscapeHint = (): React.ReactNode => {
  const lang = useI18n();
  const mode = useCanvasStore((state) => state.mode);
  const [web] = useState(() => isWeb());
  const [matches, setMatches] = useState(() => web && matchesQuery());
  const [done, setDone] = useState(hasBeenShown);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!web || !window.matchMedia) return undefined;

    const mql = window.matchMedia(LANDSCAPE_TOUCH_QUERY);
    const onChange = () => setMatches(mql.matches);

    onChange();
    mql.addEventListener('change', onChange);

    return () => mql.removeEventListener('change', onChange);
  }, [web]);

  // rotating upright or resizing hides it for good
  useEffect(() => {
    if (!matches) setVisible(false);
  }, [matches]);

  // wait for a quiet moment, checking once a second
  useEffect(() => {
    if (!matches || mode !== CanvasMode.Draw || done) return undefined;

    const tryShow = (): boolean => {
      if (isAttentionElsewhere()) return false;

      markShown();
      setDone(true);
      setVisible(true);

      return true;
    };

    if (tryShow()) return undefined;

    const timer = setInterval(() => {
      if (tryShow()) clearInterval(timer);
    }, 1000);

    return () => clearInterval(timer);
  }, [matches, mode, done]);

  if (!web) return null;

  const handleClose = (e: React.MouseEvent<HTMLButtonElement>) => {
    // a click from Enter/Space (detail 0) on the focused close button: hand focus to the menu
    const fromKeyboard = e.detail === 0 && document.activeElement === e.currentTarget;

    setVisible(false);

    if (fromKeyboard) document.querySelector<HTMLElement>('[data-testid="drawer-menu-trigger"]')?.focus();
  };

  return (
    <div aria-live="polite" className={styles.hint} role="status">
      {visible && mode === CanvasMode.Draw && (
        <Alert
          // antd only shows the close button for an object that carries the icon
          closable={{ 'aria-label': lang.alert.close, closeIcon: <CloseOutlined /> }}
          message={lang.topbar.hint.landscape_tools}
          onClose={handleClose}
          // announced politely by the status wrapper, not as an assertive alert
          role="none"
          showIcon
          type="info"
        />
      )}
    </div>
  );
};

export default LandscapeHint;
