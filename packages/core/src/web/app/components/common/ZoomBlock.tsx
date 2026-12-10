import React, { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { type MenuProps } from 'antd';
import classNames from 'classnames';

import constant from '@core/app/actions/beambox/constant';
import macOSWindowSize from '@core/app/constants/macOS-Window-Size';
import { useIsMobile } from '@core/app/stores/screenStore';
import workareaManager from '@core/app/svgedit/workarea';
import ContextMenu from '@core/app/widgets/ContextMenu';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getOS } from '@core/helpers/getOS';
import { toBcp47 } from '@core/helpers/locale-codes';
import useI18n from '@core/helpers/useI18n';
import os from '@core/implementations/os';

import styles from './ZoomBlock.module.scss';

const eventEmitter = eventEmitterFactory.createEventEmitter('zoom-block');

/** Assumes the CSS reference resolution, for use until the real screen has been measured. */
const DEFAULT_DPMM = 96 / 25.4;

let dpmmCache: number | undefined;
const calculateDpmm = async (): Promise<number> => {
  if (dpmmCache) {
    return dpmmCache;
  }

  try {
    const osName = getOS();

    if (osName === 'MacOS') {
      const res = await os.process.exec('/usr/sbin/system_profiler SPHardwareDataType | grep Identifier');

      if (!res.stderr) {
        const match = res.stdout.match(/Model Identifier: (.+\b)/);

        if (match) {
          const modelId = match[1] as keyof typeof macOSWindowSize;
          const monitorSize = macOSWindowSize[modelId];

          if (monitorSize) {
            const dpi = Math.hypot(window.screen.width, window.screen.height) / monitorSize;
            const dpmm = dpi / 25.4;

            return dpmm;
          }
        }
      }
    } else if (osName === 'Windows') {
      const res = await os.process.exec(
        'powershell "Get-WmiObject -Namespace root\\wmi -Class WmiMonitorBasicDisplayParams"',
      );

      if (!res.stderr) {
        const matchWidth = res.stdout.match(/MaxHorizontalImageSize[ ]*: (\d+)\b/);
        const matchHeight = res.stdout.match(/MaxVerticalImageSize[ ]*: (\d+)\b/);

        if (matchWidth && matchHeight) {
          const width = Number(matchWidth[1]);
          const height = Number(matchHeight[1]);

          if (!Number.isNaN(width) && !Number.isNaN(height)) {
            const dpmmW = window.screen.width / (width * 10);
            const dpmmH = window.screen.height / (height * 10);
            const avgDpmm = (dpmmW + dpmmH) / 2;

            return avgDpmm;
          }
        } else if (matchWidth) {
          const width = Number(matchWidth[1]);

          if (!Number.isNaN(width)) {
            const dpmm = window.screen.width / (width * 10);

            return dpmm;
          }
        } else if (matchHeight) {
          const height = Number(matchHeight[1]);

          if (!Number.isNaN(height)) {
            const dpmm = window.screen.height / (height * 10);

            return dpmm;
          }
        }
      }
    } else if (osName === 'Linux') {
      const res = await os.process.exec("xrandr | grep ' connected'");

      if (!res.stderr) {
        const matches = res.stdout.match(/\d+x\d+\+\d+\+\d+ \d+mm x \d+mm\b/g);

        if (matches && matches.length > 0) {
          for (let i = 0; i < matches.length; i += 1) {
            const match = matches[i].match(/(\d+)x(\d+)\+\d+\+\d+ (\d+)mm x (\d+)mm\b/);

            if (match) {
              const [, resW, resH, width, height] = match;

              if (
                Number(resW) === window.screen.width &&
                Number(resH) === window.screen.height &&
                width > 0 &&
                height > 0
              ) {
                const dpmm = (window.screen.width / width + window.screen.height / height) / 2;

                return dpmm;
              }
            }
          }
        }
      }
    }
  } catch (e) {
    console.error(e);
  }

  return DEFAULT_DPMM;
};

const getDpmm = async (): Promise<number> => {
  if (dpmmCache) {
    return dpmmCache;
  }

  dpmmCache = await calculateDpmm();

  return dpmmCache;
};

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

interface Props {
  className?: string;
  /** Opt-in: inside the editor’s dark canvas control */
  compact?: boolean;
  getZoom?: () => number;
  ratioClassName?: string;
  resetView: () => void;
  setZoom: (zoom: number) => void;
}

const ZoomBlock = ({ className, compact = false, getZoom, ratioClassName, resetView, setZoom }: Props): ReactNode => {
  const {
    beambox: { zoom_block: lang },
    global: { editing },
  } = useI18n();
  const [dpmm, setDpmm] = useState(() => dpmmCache ?? DEFAULT_DPMM);
  // seeded from the canvas rather than from a flat 100%, so the first paint already shows the zoom
  // the canvas is actually at instead of a placeholder that corrects itself a frame later
  const [displayRatio, setDisplayRatio] = useState(() => calculateRatio(getZoom, dpmmCache ?? DEFAULT_DPMM) ?? 1);
  const isMobile = useIsMobile();
  const ratioButton = useRef<HTMLButtonElement>(null);
  const getMenuAnchor = useCallback(() => {
    const trigger = ratioButton.current;
    const boundary = trigger?.closest<HTMLElement>('#workarea-container');
    const group = trigger?.closest<HTMLElement>('[data-canvas-obstacle]');

    return trigger && group && boundary ? { boundary, group, trigger } : undefined;
  }, []);

  useEffect(() => {
    getDpmm().then((res) => setDpmm(res));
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
      { type: 'divider' as const },
      ...[25, 50, 75, 100, 150, 200].map((ratio) => ({
        key: `ratio_${ratio}`,
        label: <span className={styles.percent}>{percent.format(ratio / 100)}</span>,
      })),
    ],
    [lang.fit_to_window, percent],
  );

  const handleMenuClick: MenuProps['onClick'] = useCallback(
    ({ key }: { key: string }) => {
      if (key === 'fit_to_window') {
        resetView();

        return;
      }

      const ratio = Number.parseInt(key.replace('ratio_', ''), 10);

      setRatio(ratio);
    },
    [resetView, setRatio],
  );

  return (
    <div className={classNames(styles.container, { [styles.compact]: compact, [styles.mobile]: isMobile }, className)}>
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
