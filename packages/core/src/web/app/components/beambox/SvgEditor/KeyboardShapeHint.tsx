import React, { useEffect, useState } from 'react';

import classNames from 'classnames';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import useI18n from '@core/helpers/useI18n';

import styles from './KeyboardShapeHint.module.scss';
import { useKeyboardShapeHintStore } from './keyboardShapeHintStore';

/** the canvas points its aria-describedby here, so the text is read also while the hint is not drawn */
export const KEYBOARD_SHAPE_HINT_ID = 'keyboard-shape-hint';

const SHOWN_IN_MODES = new Set(['ellipse', 'rect', 'select']);

const isFocusVisible = (elem: Element): boolean => {
  try {
    return elem.matches(':focus-visible');
  } catch {
    // a browser without :focus-visible
    return elem.matches(':focus');
  }
};

/**
 * A line on the canvas, for keyboard users only, telling how to add a rectangle or an oval without a
 * pointer. Drawn while the canvas has keyboard focus (:focus-visible) and the select, rectangle or
 * oval tool is on; Esc puts it away until focus leaves the canvas and comes back.
 */
const KeyboardShapeHint = (): React.JSX.Element => {
  const hint = useI18n().beambox.svg_editor.keyboard_shape_hint;
  const mouseMode = useCanvasStore((state) => state.mouseMode);
  const [hasKeyboardFocus, setHasKeyboardFocus] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    const workarea = document.getElementById('workarea');

    if (!workarea) return undefined;

    const onFocus = (e: FocusEvent) => {
      if (e.target === workarea) setHasKeyboardFocus(isFocusVisible(workarea));
    };
    const onBlur = (e: FocusEvent) => {
      if (e.target !== workarea) return;

      setHasKeyboardFocus(false);
      setIsDismissed(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target === workarea && e.key === 'Escape') setIsDismissed(true);
    };

    workarea.addEventListener('focus', onFocus);
    workarea.addEventListener('blur', onBlur);
    workarea.addEventListener('keydown', onKeyDown);

    if (document.activeElement === workarea) setHasKeyboardFocus(isFocusVisible(workarea));

    return () => {
      workarea.removeEventListener('focus', onFocus);
      workarea.removeEventListener('blur', onBlur);
      workarea.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const isShown = hasKeyboardFocus && !isDismissed && SHOWN_IN_MODES.has(mouseMode);

  useEffect(() => {
    useKeyboardShapeHintStore.setState({ isShown });
  }, [isShown]);

  useEffect(() => () => useKeyboardShapeHintStore.setState({ isShown: false }), []);

  return (
    // read through the canvas's aria-describedby, not a second time on its own
    <div
      aria-hidden="true"
      className={classNames(styles.hint, { [styles.shown]: isShown })}
      data-has-hint={isShown || undefined}
      id={KEYBOARD_SHAPE_HINT_ID}
    >
      {hint}
    </div>
  );
};

export default KeyboardShapeHint;
