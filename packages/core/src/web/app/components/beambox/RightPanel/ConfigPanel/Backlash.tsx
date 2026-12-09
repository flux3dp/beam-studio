import type { ReactNode } from 'react';
import React, { memo } from 'react';

import { pick } from 'remeda';
import { useShallow } from 'zustand/shallow';

import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useDocumentStore } from '@core/app/stores/documentStore';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import useI18n from '@core/helpers/useI18n';

import NumberBlock from './NumberBlock';
import OverrideBlock from './OverrideBlock';
import { applyBacklashOverride, getBacklashOverrideChanges, getHighQualityBacklash } from './sideEffects';

const Backlash = ({ type = 'default' }: { type?: 'default' | 'modal' | 'panel-item' }): ReactNode => {
  const t = useI18n().beambox.right_panel.laser_panel;
  const { highQuality, module, speed } = useConfigPanelStore(useShallow(pick(['highQuality', 'module', 'speed'])));
  const workarea = useWorkarea();
  const addOns = useDocumentStore(useShallow(pick(['enable-1064', 'enable-4c'])));
  // the automatic value depends on these, so it is unknown for a selection that disagrees on them
  const isKnown = highQuality.value && !highQuality.hasMultiValue && !speed.hasMultiValue && !module.hasMultiValue;

  return (
    <OverrideBlock
      apply={applyBacklashOverride}
      auto={isKnown ? getHighQualityBacklash(workarea, speed.value, module.value, addOns) : null}
      configKey="backlashOverride"
      getChanges={getBacklashOverrideChanges}
      id="backlash-override"
      title={t.adjust_backlash}
      tooltip={t.adjust_backlash_desc}
      type={type}
    >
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
      />
    </OverrideBlock>
  );
};

export default memo(Backlash);
