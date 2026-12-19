import React, { memo, useState } from 'react';

import { Switch } from 'antd';

import Select from '@core/app/widgets/AntdSelect';
import useI18n from '@core/helpers/useI18n';

import { isLabeled } from '../types';
import useStampStore from '../useStampStore';

import BorderTab from './BorderTab';
import ElementTab from './ElementTab';
import styles from './OptionsPanel.module.scss';
import PaperProof from './PaperProof';
import ScrollableTabs from './ScrollableTabs';
import TextTab from './TextTab';

interface OptionsPanelProps {
  onEnlarge: () => void;
  showProof: boolean;
}

const BasicTab = ({ onEnlarge, showProof }: OptionsPanelProps): null | React.JSX.Element => {
  const { generators: tGenerators, stamp_generator: t } = useI18n();
  const invertHint = React.useId();
  const flipHint = React.useId();
  const template = useStampStore((s) => s.template);
  const state = useStampStore((s) => s.state);
  const updateState = useStampStore((s) => s.updateState);

  if (!template || !state) return null;

  return (
    <div className={styles.rows}>
      <div className={styles.row}>
        <span>{t.basic.invert_color}</span>
        <Switch
          aria-describedby={invertHint}
          aria-label={t.basic.invert_color}
          checked={state.invertColor}
          onChange={(invertColor) => updateState({ invertColor })}
        />
      </div>
      <div className={styles.help} id={invertHint}>
        {t.basic.invert_hint}
      </div>
      <div className={styles.row}>
        <span>{t.basic.flip_horizontal}</span>
        <Switch
          aria-describedby={flipHint}
          aria-label={t.basic.flip_horizontal}
          checked={state.flipHorizontal}
          onChange={(flipHorizontal) => updateState({ flipHorizontal })}
        />
      </div>
      <div aria-live="polite" className={state.flipHorizontal ? styles.help : styles.warning} id={flipHint}>
        {state.flipHorizontal ? t.basic.flip_hint : t.basic.reverse_hint}
      </div>
      {template.sizes.length > 1 && (
        <div className={styles.row}>
          <span>{tGenerators.general.size}</span>
          <Select
            aria-label={tGenerators.general.size}
            onChange={(sizeIndex: number) => updateState({ sizeIndex })}
            options={template.sizes.map((s, i) => ({
              label: `${s.label ?? ''} ${s.widthMm / 10}cm`.trim(),
              value: i,
            }))}
            value={state.sizeIndex}
          />
        </div>
      )}
      {showProof && <PaperProof onEnlarge={onEnlarge} />}
    </div>
  );
};

const OptionsPanel = ({ onEnlarge, showProof }: OptionsPanelProps): React.JSX.Element => {
  const { stamp_generator: t } = useI18n();
  const hasTexts = useStampStore((s) => s.template?.texts.some(isLabeled) ?? false);
  const hasElements = useStampStore((s) => s.template?.elements.some(isLabeled) ?? false);
  const hasBorder = useStampStore((s) => Boolean(s.template?.border));
  const [activeKey, setActiveKey] = useState('basic');
  const optionalTabs = [
    ...(hasTexts ? [{ children: <TextTab />, key: 'text', label: t.tabs.text }] : []),
    ...(hasElements ? [{ children: <ElementTab />, key: 'element', label: t.tabs.element }] : []),
    ...(hasBorder ? [{ children: <BorderTab />, key: 'border', label: t.tabs.border }] : []),
  ];

  const activeTab = optionalTabs.some((item) => item.key === activeKey) ? activeKey : 'basic';
  const items = [
    {
      children: <BasicTab onEnlarge={onEnlarge} showProof={showProof && activeTab === 'basic'} />,
      key: 'basic',
      label: t.tabs.basic,
    },
    ...optionalTabs,
  ];

  return (
    <div className={styles.panel}>
      <ScrollableTabs
        // Fall back to Basic when a template switch removes the active tab
        activeKey={activeTab}
        items={items}
        onChange={setActiveKey}
        size="small"
      />
    </div>
  );
};

OptionsPanel.displayName = 'OptionsPanel';

export default memo(OptionsPanel);
