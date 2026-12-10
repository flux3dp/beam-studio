import React, { useMemo } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import workareaManager from '@core/app/svgedit/workarea';
import { getOS } from '@core/helpers/getOS';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';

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
  handleStartHere: () => void;
  /** Until the task is parsed, every value but the position shows a placeholder. */
  isLoaded?: boolean;
  isStartHereEnabled: boolean;
  lightTime: string;
  rapidDist: string;
  rapidTime: string;
  size: string;
}

function SidePanel({
  currentPosition,
  cutDist,
  estTime,
  handleStartHere,
  isLoaded = true,
  isStartHereEnabled,
  lightTime,
  rapidDist,
  rapidTime,
  size,
}: Props): React.JSX.Element {
  const togglePathPreview = useCanvasStore((state) => state.togglePathPreview);
  const LANG = useI18n().beambox.path_preview;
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
          <Button
            className={styles.btn}
            color="default"
            disabled={!isStartHereEnabled}
            onClick={isStartHereEnabled ? handleStartHere : undefined}
            variant="solid"
          >
            {LANG.start_here}
          </Button>
        )}
        <Button className={styles.btn} color="default" onClick={togglePathPreview} variant="outlined">
          {LANG.end_preview}
        </Button>
      </div>
    </div>
  );
}

export default SidePanel;
