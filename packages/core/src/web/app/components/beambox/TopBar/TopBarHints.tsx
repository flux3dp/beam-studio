import React, { useMemo } from 'react';

import { useShallow } from 'zustand/shallow';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useIsCoarsePointer from '@core/helpers/hooks/useIsCoarsePointer';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './TopBarHints.module.scss';

export const DRAWING_HINT_ID = 'canvas-drawing-hint';

type HintKey = 'pen' | 'polygon_draw' | 'polygon_sides' | null;

const isEditableRegularPolygon = (elem: Element | null): boolean => {
  if (elem?.tagName !== 'polygon' || elem.getAttribute('shape') !== 'regularPoly') return false;

  const layer = getObjectLayer(elem as SVGElement)?.elem;

  return !layer || (layer.getAttribute('display') !== 'none' && layer.getAttribute('data-lock') !== 'true');
};

const TopBarHints = (): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.topbar.hint;
  const { mode, mouseMode } = useCanvasStore(useShallow((state) => ({ mode: state.mode, mouseMode: state.mouseMode })));
  const selectedElement = useSelectedElementStore((state) => state.selectedElement);
  const isInnerEngraving = useInnerEngravingActive();
  const isTouch = useIsCoarsePointer();

  const hintKey = useMemo<HintKey>(() => {
    if (mode !== CanvasMode.Draw || isInnerEngraving) return null;

    if (mouseMode === 'polygon') return 'polygon_draw';

    if (mouseMode === 'path') return 'pen';

    if (mouseMode === 'select' && isEditableRegularPolygon(selectedElement)) return 'polygon_sides';

    return null;
  }, [mode, mouseMode, isInnerEngraving, selectedElement]);

  const content = useMemo<null | string>(() => {
    if (hintKey === 'polygon_draw') return isTouch ? t.polygon_draw_touch : t.polygon_draw;

    if (hintKey === 'pen') return isTouch ? t.pen_touch : t.pen;

    if (hintKey === 'polygon_sides') return isTouch ? lang.tips.object_polygon_sides : t.polygon;

    return null;
  }, [hintKey, isTouch, t, lang.tips]);

  return (
    <div
      aria-atomic="true"
      aria-live="polite"
      className={styles.container}
      data-has-hint={content ? true : undefined}
      data-single-line={hintKey === 'polygon_sides' || undefined}
      id={DRAWING_HINT_ID}
      role="status"
    >
      {content}
    </div>
  );
};

export default TopBarHints;
