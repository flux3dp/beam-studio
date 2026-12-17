import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';

import { CaretDownOutlined } from '@ant-design/icons';
import { Button, Dropdown, Space, Switch } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { LayerTimeDetails } from '@core/app/components/beambox/LayerTimeBreakdown';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import workareaManager from '@core/app/svgedit/workarea';
import type { LayerTime } from '@core/helpers/fcode/layerTimes';
import { getOS } from '@core/helpers/getOS';
import isWeb from '@core/helpers/is-web';
import shortcuts from '@core/helpers/shortcuts';
import useI18n from '@core/helpers/useI18n';

import type { Destination, Scope } from './jobOutput';
import type { PathLegendContent } from './pathLegend';
import type { SendState } from './sendState';
import { isSendEnabled } from './sendState';
import styles from './SidePanel.module.scss';
import { usePreviewLabels } from './usePreviewLabels';

const OutlineNotice = lazy(() => import('./OutlineNotice'));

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
  layerTimes?: LayerTime[];
  /** Path legend entries the task needs; the legend shows once the task is loaded. */
  legend?: PathLegendContent;
  lightTime: string;
  localOnly?: boolean;
  onOutput?: (destination: Destination, scope: Scope) => void;
  onPrepareTask?: () => void;
  onToggleInvert: () => void;
  onToggleTraversal: () => void;
  onUploadCanvases?: (scope: 'all' | 'current') => void;
  rapidDist: string;
  rapidTime: string;
  /** Timeline clock (m:ss) the job would be sent from, for the `from` hint. */
  sendElapsed: string;
  /** While sending: whether the job was sent whole or from `sendElapsed`. */
  sendingAs?: 'from' | 'whole';
  sendingTo?: Destination;
  sendPercent?: number;
  sendState: SendState;
  showTraversal: boolean;
  size: string;
}

function SidePanel({
  currentPosition,
  cutDist,
  estTime,
  handleStartHere,
  isInverting = false,
  isLoaded = true,
  layerTimes,
  legend,
  lightTime,
  localOnly,
  onOutput,
  onPrepareTask,
  onToggleInvert,
  onToggleTraversal,
  onUploadCanvases,
  rapidDist,
  rapidTime,
  sendElapsed,
  sendingAs = 'whole',
  sendingTo = 'start',
  sendPercent,
  sendState,
  showTraversal,
  size,
}: Props): React.JSX.Element {
  const togglePathPreview = useCanvasStore((state) => state.togglePathPreview);
  const lang = useI18n();
  const labels = usePreviewLabels();
  const LANG = lang.beambox.path_preview;
  const scan = legend?.engraving;
  const printOnly = legend?.hasPrint && !legend.hasLaser;
  const activeTimeLabel = scan ? (scan.cutMm ? labels.laser_on_time : labels.engrave_time) : LANG.cut_time;
  const distanceLabel = (mm: number) => String(mm < 1 ? Number(mm.toFixed(3)) : Math.round(mm)) + ' mm';
  const localHint = onPrepareTask ? labels.local_paths_hint : labels.local_paths_offline;
  const renderDataBlock = (label: string, value: string, showValue: boolean): React.JSX.Element => (
    <div className={styles['data-block']}>
      <dt className={styles.item}>{label}</dt>
      <dd className={classNames(styles.value, { [styles.placeholder]: !showValue })}>
        {showValue ? keepUnitsTogether(value) : PLACEHOLDER}
      </dd>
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

  const isStartHereHidden = promarkModels.has(workareaManager.model);
  const isSendable = isLoaded && isSendEnabled(sendState);
  const showPosition = isLoaded && sendState !== 'empty' && (sendPercent ?? 100) < 100;
  const percentLabel = sendPercent && sendPercent < 1 ? '<1%' : sendPercent + '%';
  const canSlice = isSendable && sendState === 'from' && !localOnly && !isStartHereHidden && Boolean(onOutput);
  const [openMenu, setOpenMenu] = useState<Destination | null>(null);

  const canQueue = Boolean(onUploadCanvases) && isSendable && !localOnly && !isStartHereHidden;

  if (openMenu && !canSlice && !(openMenu === 'upload' && canQueue)) setOpenMenu(null);

  // Escape dismisses a remainder menu before the canvas shortcut can exit Preview.
  useEffect(() => (openMenu ? shortcuts.enterScope() : undefined), [openMenu]);

  const from = sprintf(LANG.from_time, sendElapsed);
  const outputButton = (destination: 'export' | 'upload', label: string) => {
    const items = [
      ...(canSlice ? [{ key: 'from', label: from }] : []),
      ...(destination === 'upload' && canQueue
        ? [
            { key: 'current', label: lang.production_queue.upload_current },
            { key: 'all', label: lang.production_queue.upload_all },
          ]
        : []),
    ];

    return (
      <Space.Compact block className={styles.split}>
        <Button
          className={styles.btn}
          disabled={!isSendable}
          loading={sendState === 'sending' && sendingTo === destination}
          onClick={() => onOutput?.(destination, 'whole')}
        >
          {label}
        </Button>
        <Dropdown
          disabled={!items.length}
          menu={{
            items,
            onClick: ({ key }) => {
              if (key === 'current' || key === 'all') onUploadCanvases?.(key);
              else onOutput?.(destination, 'from');
            },
          }}
          onOpenChange={(open) => setOpenMenu(open ? destination : null)}
          open={openMenu === destination}
          placement="bottomRight"
          trigger={['click']}
        >
          <Button
            aria-label={label + ' · ' + (items[0]?.label ?? from)}
            className={styles.arrow}
            disabled={!items.length}
            icon={<CaretDownOutlined />}
          />
        </Dropdown>
      </Space.Compact>
    );
  };
  const wholeOrFromHint = (kind: 'from' | 'whole') =>
    kind === 'whole' ? LANG.send_whole_hint : sprintf(LANG.send_from_hint, sendElapsed);
  const sendHint = match(sendState)
    .with('loading', () => LANG.preparing_preview)
    .with('empty', () => LANG.send_empty_hint)
    .with('playing', () => LANG.send_playing_hint)
    .with('end', () => LANG.send_end_hint)
    .with('whole', 'from', (kind) => wholeOrFromHint(kind))
    .with('sending', () =>
      sendingTo === 'start'
        ? wholeOrFromHint(sendingAs)
        : sendingTo === 'upload'
          ? lang.beambox.popup.progress.uploading
          : LANG.preparing_preview,
    )
    .exhaustive();

  const renderLegendEntry = (swatchClass: string, label: string): React.JSX.Element => (
    <li className={styles['legend-entry']}>
      <span aria-hidden className={classNames(styles.swatch, swatchClass)} />
      <span>{label}</span>
    </li>
  );

  return (
    <div className={sideClass} id="path-preview-side-panel">
      <div className={styles.title}>{localOnly ? labels.local_paths : LANG.preview_info}</div>
      <dl className={styles.estimate}>{renderDataBlock(LANG.estimated_time, estTime, isLoaded)}</dl>
      {isLoaded && layerTimes && <LayerTimeDetails label={lang.canvas_control.layer_times} layers={layerTimes} />}
      <dl className={styles.datas}>
        {!printOnly && renderDataBlock(activeTimeLabel, lightTime, isLoaded)}
        {renderDataBlock(LANG.rapid_time, rapidTime, isLoaded)}
        {scan && renderDataBlock(labels.engrave_distance, distanceLabel(scan.engravedMm), isLoaded)}
        {!printOnly &&
          (!scan || scan.cutMm > 0) &&
          renderDataBlock(LANG.cut_distance, scan ? distanceLabel(scan.cutMm) : cutDist, isLoaded)}
        {renderDataBlock(LANG.rapid_distance, rapidDist, isLoaded)}
        {renderDataBlock(LANG.size, size, isLoaded)}
        {renderDataBlock(LANG.current_position, currentPosition, true)}
      </dl>
      {isLoaded && sendState !== 'sending' && document.getElementById('svgcontent') && (
        <Suspense fallback={null}>
          <OutlineNotice />
        </Suspense>
      )}
      <div className={styles.remark}>{localOnly ? localHint : LANG.remark}</div>
      <div className={styles.display}>
        <div>
          <label htmlFor="show_traversal">{LANG.travel_path}</label>
          <Switch checked={showTraversal} id="show_traversal" onChange={onToggleTraversal} size="small" />
        </div>
        <div>
          <label htmlFor="invert_color">{LANG.invert}</label>
          <Switch checked={isInverting} id="invert_color" onChange={onToggleInvert} size="small" />
        </div>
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
      <div className={styles.buttons}>
        {localOnly && onPrepareTask && (
          <Button className={styles.btn} disabled={!isLoaded} onClick={onPrepareTask} type="primary">
            {labels.prepare_job}
          </Button>
        )}
        {localOnly || isStartHereHidden || (
          <div className={styles.send}>
            <Button
              aria-describedby="path-preview-send-hint"
              className={classNames(styles.btn, styles['send-btn'])}
              disabled={!isSendable}
              loading={sendState === 'sending' && sendingTo === 'start'}
              onClick={isSendable ? handleStartHere : undefined}
              type="primary"
            >
              {showPosition ? sprintf(LANG.start_from, percentLabel) : LANG.start_here}
            </Button>
            <div className={styles.hint} id="path-preview-send-hint">
              {sendHint}
            </div>
          </div>
        )}
        {!localOnly && !isStartHereHidden && onOutput && (
          <div className={styles.outputs}>
            {outputButton('upload', LANG.upload_job)}
            {outputButton('export', LANG.export_job + ' (.fc)')}
          </div>
        )}
        <Button className={styles.btn} color="default" onClick={togglePathPreview} variant="outlined">
          {LANG.end_preview}
        </Button>
      </div>
    </div>
  );
}

export default SidePanel;
