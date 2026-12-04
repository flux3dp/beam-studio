import type { ReactNode } from 'react';
import React, { memo } from 'react';

import { pick } from 'remeda';
import { sprintf } from 'sprintf-js';
import { useShallow } from 'zustand/shallow';

import { useConfigPanelStore } from '@core/app/stores/configPanel';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import useI18n from '@core/helpers/useI18n';

import styles from './Block.module.scss';
import NumberBlock from './NumberBlock';
import { getHighQualityBacklash } from './sideEffects';

interface Props {
  /** show the recommended value for a high quality layer under the input */
  showRecommended?: boolean;
  type?: 'default' | 'modal' | 'panel-item';
}

const Backlash = ({ showRecommended = false, type = 'default' }: Props): ReactNode => {
  const lang = useI18n();
  const t = lang.beambox.right_panel.laser_panel;
  const { module, speed } = useConfigPanelStore(useShallow(pick(['module', 'speed'])));
  const workarea = useWorkarea();
  // the recommendation depends on speed and module, so it is unknown for a mixed selection
  const canRecommend = showRecommended && type !== 'panel-item' && !speed.hasMultiValue && !module.hasMultiValue;
  // null when the model has no recommended value
  const recommended = canRecommend ? getHighQualityBacklash(workarea, speed.value, module.value) : null;

  return (
    <NumberBlock
      configKey="backlash"
      hasSlider
      id="backlash"
      max={10}
      min={-10}
      precision={2}
      step={0.1}
      title={t.backlash}
      type={type}
      unit="mm"
    >
      {recommended !== null && <div className={styles.caption}>{sprintf(t.backlash_recommended, recommended)}</div>}
    </NumberBlock>
  );
};

export default memo(Backlash);
