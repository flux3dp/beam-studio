import React, { memo, useEffect, useState } from 'react';

import { sprintf } from 'sprintf-js';

import ObjectPanelItem from '@core/app/components/beambox/RightPanel/ObjectPanelItem';
import OptionPanelIcons from '@core/app/icons/option-panel/OptionPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import { getLineSpacing, setLineSpacing } from '@core/app/svgedit/text/textedit';
import useI18n from '@core/helpers/useI18n';

import OptionsInput from '../../OptionsInput';

import { pitchFontMm } from './baseline';
import BaselineConverter from './BaselineConverter';
import styles from './SpacingBlock.module.scss';

const readValues = (textElements: SVGTextElement[]) => {
  if (textElements.length === 0) return { hasMultiValue: false, value: 1 };

  const value = getLineSpacing(textElements[0]);

  for (let i = 1; i < textElements.length; i++) {
    if (getLineSpacing(textElements[i]) !== value) {
      return { hasMultiValue: true, value };
    }
  }

  return { hasMultiValue: false, value };
};

interface Props {
  onSizeChange?: () => void;
  textElements: SVGTextElement[];
}

const LineSpacingBlock = ({ onSizeChange, textElements }: Props): React.ReactNode => {
  const t = useI18n().beambox.right_panel.object_panel.option_panel;
  const isMobile = useIsMobile();
  const [state, setState] = useState(() => readValues(textElements));

  useEffect(() => {
    setState(readValues(textElements));
  }, [textElements]);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setState(readValues(textElements));
    });

    for (const el of textElements) {
      observer.observe(el, {
        attributeFilter: [
          'data-line-spacing',
          'dy',
          'y',
          'data-vt-type',
          'data-params-label',
          'data-textpath',
          'data-verti',
          'data-fit-text',
          'font-size',
          'transform',
          'style',
          'data-column-count',
        ],
        attributes: true,
        childList: true,
        subtree: true,
      });
    }

    return () => observer.disconnect();
  }, [textElements]);

  const handleChange = (value: null | number): void => {
    if (value === null) return;

    setLineSpacing(value, textElements);
    setState({ hasMultiValue: false, value });
    onSizeChange?.();
  };

  const formatValueText = (displayValue: number | string): string => sprintf(t.line_spacing_value, displayValue);

  if (isMobile) {
    return (
      <ObjectPanelItem.Number
        decimal={1}
        hasMultiValue={state.hasMultiValue}
        id="line_spacing"
        label={t.line_spacing}
        min={0.8}
        suffix="×"
        unit=""
        updateValue={handleChange}
        value={state.value}
        valueText={formatValueText}
      />
    );
  }

  const fontMm = textElements.length === 1 ? pitchFontMm(textElements[0]) : null;

  return (
    <div className={styles.container} title={t.line_spacing}>
      <div className={styles.label}>
        {fontMm === null ? (
          <OptionPanelIcons.LineSpacing />
        ) : (
          <BaselineConverter element={textElements[0]} fontMm={fontMm} onApply={handleChange} ratio={state.value} />
        )}
      </div>
      <OptionsInput
        aria-label={t.line_spacing}
        aria-valuetext={state.hasMultiValue ? undefined : formatValueText(Math.round(state.value * 100) / 100)}
        className={styles.lineSpacingInput}
        displayMultiValue={state.hasMultiValue}
        id="line_spacing"
        min={0.8}
        onChange={handleChange}
        outOfRange="clamp"
        precision={2}
        step={0.1}
        unit="×"
        value={state.value}
        width={48}
      />
    </div>
  );
};

export default memo(LineSpacingBlock);
