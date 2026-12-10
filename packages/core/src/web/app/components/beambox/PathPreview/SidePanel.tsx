import React, { useMemo } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import workareaManager from '@core/app/svgedit/workarea';
import { getOS } from '@core/helpers/getOS';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';

import type { PathLegendContent } from './pathLegend';
import type { SendState } from './sendState';
import { isSendEnabled } from './sendState';
import styles from './SidePanel.module.scss';

const PLACEHOLDER = '—';

/**
 * Joins each number to the unit after it with a non-breaking space so a wrapped value never
 * splits "27 s" or "50 mm"; the "x" between the sides of a size stays breakable.
 */
const keepUnitsTogether = (value: string): string => value.replace(/(\d) (?!x )(?=[^\d\s])/g, '$1\u00A0');

interface Props {
  currentPosition: string;
  cutDist: string;
  estTime: string;
  handleStartHere: (e?: React.MouseEvent) => void;
  /** Invert is on: the laser swatch is drawn white on black like the paths. */
  isInverting?: boolean;
  /** Until the task is parsed, every value but the position shows a placeholder. */
  isLoaded?: boolean;
  /** Path legend entries the task needs; the legend shows once the task is loaded. */
  legend?: PathLegendContent;
  lightTime: string;
  rapidDist: string;
  rapidTime: string;
  /** Timeline clock (m:ss) the job would be sent from, for the `from` hint. */
  sendElapsed: string;
  /** While sending: whether the job was sent whole or from `sendElapsed`. */
  sendingAs?: 'from' | 'whole';
  sendState: SendState;
  size: string;
}

function SidePanel({
  currentPosition,
  cutDist,
  estTime,
  handleStartHere,
  isInverting = false,
  isLoaded = true,
  legend,
  lightTime,
  rapidDist,
  rapidTime,
  sendElapsed,
  sendingAs = 'whole',
  sendState,
  size,
}: Props): React.JSX.Element {
  const togglePathPreview = useCanvasStore((state) => state.togglePathPreview);
  const lang = useI18n();
  const LANG = lang.beambox.path_preview;
  const renderDataBlock = (label: string, value: string, showValue: boolean): React.JSX.Element => (
    <div className={styles['data-block']}>
      <div className={styles.item}>{label}</div>
      <div className={classNames(styles.value, { [styles.placeholder]: !showValue })}>
        {showValue ? keepUnitsTogether(value) : PLACEHOLDER}
      </div>
    </div>
  );

  const sideClass = useMemo(
    () =>
      classNames(styles.container, {
        short: getOS() === 'Windows' && !isWeb(),
        wide: getOS() !== 'MacOS',
      }),
    [],
  );

  const isStartHereHidden = useMemo(() => promarkModels.has(workareaManager.model), []);
  const isSendable = isSendEnabled(sendState);
  const wholeOrFromHint = (kind: 'from' | 'whole') =>
    kind === 'whole' ? LANG.send_whole_hint : sprintf(LANG.send_from_hint, sendElapsed);
  const sendHint = match(sendState)
    .with('loading', () => LANG.preparing_preview)
    .with('empty', () => LANG.send_empty_hint)
    .with('playing', () => LANG.send_playing_hint)
    .with('end', () => LANG.send_end_hint)
    .with('whole', 'from', (kind) => wholeOrFromHint(kind))
    .with('sending', () => wholeOrFromHint(sendingAs))
    .exhaustive();

  const renderLegendEntry = (swatchClass: string, label: string): React.JSX.Element => (
    <li className={styles['legend-entry']}>
      <span aria-hidden className={classNames(styles.swatch, swatchClass)} />
      <span>{label}</span>
    </li>
  );

  return (
    <div className={sideClass} id="path-preview-side-panel">
      <div className={styles.title}>{LANG.preview_info}</div>
      <div className={styles.datas}>
        {renderDataBlock(LANG.size, size, isLoaded)}
        {renderDataBlock(LANG.estimated_time, estTime, isLoaded)}
        {renderDataBlock(LANG.cut_time, lightTime, isLoaded)}
        {renderDataBlock(LANG.rapid_time, rapidTime, isLoaded)}
        {renderDataBlock(LANG.cut_distance, cutDist, isLoaded)}
        {renderDataBlock(LANG.rapid_distance, rapidDist, isLoaded)}
        {renderDataBlock(LANG.current_position, currentPosition, true)}
      </div>
      <div className={styles.remark}>{LANG.remark}</div>
      <div className={styles.buttons}>
        {isStartHereHidden || (
          <div className={styles.send}>
            <Button
              aria-describedby="path-preview-send-hint"
              className={classNames(styles.btn, styles['send-btn'])}
              color="default"
              disabled={!isSendable}
              loading={sendState === 'sending'}
              onClick={isSendable ? handleStartHere : undefined}
              variant="outlined"
            >
              {LANG.start_here}
            </Button>
            <div className={styles.hint} id="path-preview-send-hint">
              {sendHint}
            </div>
          </div>
        )}
        <Button className={styles.btn} color="default" onClick={togglePathPreview} variant="outlined">
          {LANG.end_preview}
        </Button>
      </div>
      {isLoaded && legend && (
        <div className={styles.legend}>
          <div className={styles['legend-title']} id="path-preview-legend-title">
            {LANG.legend_title}
          </div>
          <ul aria-labelledby="path-preview-legend-title" className={styles['legend-list']}>
            {legend.hasLaser &&
              renderLegendEntry(classNames(styles.laser, { [styles.inverted]: isInverting }), LANG.legend_laser)}
            {legend.hasPrint && renderLegendEntry(styles.printing, lang.layer_module.printing)}
            {renderLegendEntry(styles.travel, LANG.legend_travel)}
            {renderLegendEntry(styles.head, LANG.legend_head)}
          </ul>
        </div>
      )}
    </div>
  );
}

export default SidePanel;
