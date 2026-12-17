import React, { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { type MenuProps, Tooltip } from 'antd';
import classNames from 'classnames';

import constant from '@core/app/actions/beambox/constant';
import { useIsMobile } from '@core/app/stores/screenStore';
import workareaManager from '@core/app/svgedit/workarea';
import ContextMenu from '@core/app/widgets/ContextMenu';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { toBcp47 } from '@core/helpers/locale-codes';
import { getScreenDpmm, measureScreenDpmm } from '@core/helpers/screenDpmm';
import useI18n from '@core/helpers/useI18n';

import styles from './ZoomBlock.module.scss';

const eventEmitter = eventEmitterFactory.createEventEmitter('zoom-block');

/**
 * On-screen size over real size, or `null` while the canvas cannot say what its zoom is yet.
 *
 * `getZoom` reports screen pixels per millimetre; dividing by the screen's own pixels per millimetre
 * leaves the ratio the label shows. A zoom of zero is the canvases' way of saying "not measured
 * yet" — the 3D one only learns its zoom once r3f has sized the canvas element.
 */
const calculateRatio = (getZoom: (() => number) | undefined, dpmm: number): null | number => {
  if (!dpmm) return null;

  const zoom = getZoom ? getZoom() : workareaManager.zoomRatio * constant.dpmm;

  return zoom > 0 ? zoom / dpmm : null;
};

interface ZoomBlockProps {
  className?: string;
  /** Opt-in: inside the editor’s dark canvas control */
  compact?: boolean;
  getZoom?: () => number;
  hasSelection?: boolean;
  onZoomToSelection?: () => void;
  ratioClassName?: string;
  resetView: () => void;
  setZoom: (zoom: number) => void;
}

const ZoomBlock = ({
  className,
  compact = false,
  getZoom,
  hasSelection,
  onZoomToSelection,
  ratioClassName,
  resetView,
  setZoom,
}: ZoomBlockProps): ReactNode => {
  const {
    beambox: { zoom_block: lang },
    global: { editing },
    topbar: { menu },
  } = useI18n();
  const [dpmm, setDpmm] = useState(getScreenDpmm);
  // seeded from the canvas rather than from a flat 100%, so the first paint already shows the zoom
  // the canvas is actually at instead of a placeholder that corrects itself a frame later
  const [displayRatio, setDisplayRatio] = useState(() => calculateRatio(getZoom, dpmm) ?? 1);
  const isMobile = useIsMobile();
  const ratioButton = useRef<HTMLButtonElement>(null);
  const getMenuAnchor = useCallback(() => {
    const trigger = ratioButton.current;
    const boundary = trigger?.closest<HTMLElement>('#workarea-container');
    const group = trigger?.closest<HTMLElement>('[data-canvas-obstacle]');

    return trigger && group && boundary ? { boundary, group, trigger } : undefined;
  }, []);

  useEffect(() => {
    measureScreenDpmm().then(setDpmm);
  }, []);

  const calculateCurrentRatio = useCallback(() => calculateRatio(getZoom, dpmm), [dpmm, getZoom]);

  useEffect(() => {
    const update = () => {
      const ratio = calculateCurrentRatio();

      // null means the canvas has not measured itself yet — keep showing the last known zoom rather
      // than a percentage nothing stands behind
      if (ratio !== null) setDisplayRatio(ratio);
    };

    update();
    eventEmitter.on('UPDATE_ZOOM_BLOCK', update);

    return () => {
      eventEmitter.removeListener('UPDATE_ZOOM_BLOCK', update);
    };
  }, [calculateCurrentRatio]);

  const setRatio = useCallback(
    (ratioPercentage: number) => {
      const newRatio = ratioPercentage / 100;
      const targetZoom = newRatio * dpmm;

      setZoom(targetZoom);
    },
    [dpmm, setZoom],
  );

  const zoomIn = useCallback(
    (currentRatio: number) => {
      const ratioInPercent = Math.round(currentRatio * 100);
      const factor = ratioInPercent < 500 ? 10 : 100;
      const targetRatio = ratioInPercent + (factor - (ratioInPercent % factor) || factor);

      setRatio(targetRatio);
    },
    [setRatio],
  );

  const zoomOut = useCallback(
    (currentRatio: number) => {
      const ratioInPercent = Math.round(currentRatio * 100);
      const factor = ratioInPercent <= 500 ? 10 : 100;
      const targetRatio = ratioInPercent - (ratioInPercent % factor || factor);

      setRatio(targetRatio);
    },
    [setRatio],
  );

  const locale = toBcp47();
  const percent = useMemo(
    () => new Intl.NumberFormat(locale, { maximumFractionDigits: 0, style: 'percent' }),
    [locale],
  );
  const zoomMenuItems: MenuProps['items'] = useMemo(
    () => [
      { key: 'fit_to_window', label: lang.fit_to_window },
      ...(onZoomToSelection
        ? [{ disabled: !hasSelection, key: 'zoom_to_selection', label: menu.zoom_to_selection }]
        : []),
      { type: 'divider' as const },
      ...[25, 50, 75, 100, 150, 200].map((ratio) => ({
        key: `ratio_${ratio}`,
        label: <span className={styles.percent}>{percent.format(ratio / 100)}</span>,
      })),
    ],
    [hasSelection, lang.fit_to_window, menu.zoom_to_selection, onZoomToSelection, percent],
  );

  const handleMenuClick: MenuProps['onClick'] = useCallback(
    ({ key }: { key: string }) => {
      if (key === 'fit_to_window') {
        resetView();

        return;
      }

      if (key === 'zoom_to_selection') {
        onZoomToSelection?.();

        return;
      }

      const ratio = Number.parseInt(key.replace('ratio_', ''), 10);

      setRatio(ratio);
    },
    [onZoomToSelection, resetView, setRatio],
  );

  return (
    <div className={classNames(styles.container, { [styles.compact]: compact, [styles.mobile]: isMobile }, className)}>
      {onZoomToSelection && (
        <Tooltip title={menu.zoom_to_selection}>
          <button
            aria-label={menu.zoom_to_selection}
            className={styles.btn}
            disabled={!hasSelection}
            onClick={onZoomToSelection}
            type="button"
          >
            <svg aria-hidden="true" fill="none" height="20" stroke="currentColor" viewBox="0 0 20 20" width="20">
              <path d="M3 7V3h4m6 0h4v4m0 6v4h-4M7 17H3v-4M7 7h6v6H7z" strokeLinejoin="round" />
            </svg>
          </button>
        </Tooltip>
      )}
      <button aria-label={editing.zoom_out} className={styles.btn} onClick={() => zoomOut(displayRatio)} type="button">
        {compact ? (
          <svg aria-hidden="true" height="16" viewBox="0 0 16 16" width="16">
            <path d="M3 8h10" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
          </svg>
        ) : (
          <img alt="" src="img/icon-minus.svg" />
        )}
      </button>
      <ContextMenu
        getAnchor={compact ? getMenuAnchor : undefined}
        getPopupContainer={
          compact ? (node) => node.closest<HTMLElement>('#workarea-container') ?? document.body : undefined
        }
        items={zoomMenuItems}
        onClick={handleMenuClick}
        placement={compact ? 'topRight' : undefined}
        trigger={['contextMenu', 'click']}
      >
        <button className={classNames(styles.ratio, ratioClassName)} ref={ratioButton} type="button">
          {percent.format(displayRatio)}
        </button>
      </ContextMenu>
      <button aria-label={editing.zoom_in} className={styles.btn} onClick={() => zoomIn(displayRatio)} type="button">
        {compact ? (
          <svg aria-hidden="true" height="16" viewBox="0 0 16 16" width="16">
            <path d="M3 8h10M8 3v10" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
          </svg>
        ) : (
          <img alt="" src="img/icon-plus.svg" />
        )}
      </button>
    </div>
  );
};

export default ZoomBlock;
