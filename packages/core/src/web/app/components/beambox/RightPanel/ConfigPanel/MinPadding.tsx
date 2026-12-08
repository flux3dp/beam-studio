import React, { memo } from 'react';

import { pick } from 'remeda';
import { useShallow } from 'zustand/shallow';

import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useDocumentStore } from '@core/app/stores/documentStore';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import useI18n from '@core/helpers/useI18n';

import NumberBlock from './NumberBlock';
import OverrideBlock from './OverrideBlock';
import { applyMinPaddingOverride, getHighQualityMinPadding, getMinPaddingOverrideChanges } from './sideEffects';

const MinPadding = ({ type = 'default' }: { type?: 'default' | 'modal' | 'panel-item' }): React.JSX.Element => {
  const t = useI18n().beambox.right_panel.laser_panel;
  const { highQuality, module, speed } = useConfigPanelStore(useShallow(pick(['highQuality', 'module', 'speed'])));
  const workarea = useWorkarea();
  const addOns = useDocumentStore(useShallow(pick(['enable-1064', 'enable-4c'])));
  // the automatic value depends on these, so it is unknown for a selection that disagrees on them
  const isKnown = highQuality.value && !highQuality.hasMultiValue && !speed.hasMultiValue && !module.hasMultiValue;

  return (
    <OverrideBlock
      apply={applyMinPaddingOverride}
      auto={isKnown ? getHighQualityMinPadding(workarea, speed.value, module.value, addOns) : null}
      configKey="minPaddingOverride"
      getChanges={getMinPaddingOverrideChanges}
      id="min-padding-override"
      title={t.adjust_min_overscanning}
      tooltip={t.adjust_min_overscanning_desc}
      type={type}
    >
      <NumberBlock
        configKey="minPadding"
        id="minPadding"
        max={500}
        min={0}
        title={t.min_overscanning}
        type={type}
        unit="mm"
      />
    </OverrideBlock>
  );
};

export default memo(MinPadding);
