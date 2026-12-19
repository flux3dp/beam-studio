import React, { memo, useEffect, useState } from 'react';

import { sprintf } from 'sprintf-js';

import ObjectPanelItem from '@core/app/components/beambox/RightPanel/ObjectPanelItem';
import OptionPanelIcons from '@core/app/icons/option-panel/OptionPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import { getLetterSpacing, setLetterSpacing } from '@core/app/svgedit/text/textedit';
import useI18n from '@core/helpers/useI18n';

import OptionsInput from '../../OptionsInput';

import styles from './SpacingBlock.module.scss';

const readValues = (textElements: SVGTextElement[]) => {
  if (textElements.length === 0) return { hasMultiValue: false, value: 0 };

  const value = getLetterSpacing(textElements[0]);

  for (let i = 1; i < textElements.length; i++) {
    if (getLetterSpacing(textElements[i]) !== value) {
      return { hasMultiValue: true, value };
    }
  }

  return { hasMultiValue: false, value };
};

interface Props {
  onSizeChange?: () => void;
  textElements: SVGTextElement[];
}

const LetterSpacingBlock = ({ onSizeChange, textElements }: Props): React.ReactNode => {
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
      observer.observe(el, { attributeFilter: ['letter-spacing', 'font-size'], attributes: true });
    }

    return () => observer.disconnect();
  }, [textElements]);

  const handleChange = (value: null | number): void => {
    if (value === null) return;

    setLetterSpacing(value, textElements);
    setState({ hasMultiValue: false, value });
    onSizeChange?.();
  };

  const formatValueText = (displayValue: number | string): string => sprintf(t.letter_spacing_value, displayValue);

  if (isMobile) {
    return (
      <ObjectPanelItem.Number
        hasMultiValue={state.hasMultiValue}
        id="letter_spacing"
        label={t.letter_spacing}
        suffix="em"
        unit="em"
        updateValue={handleChange}
        value={state.value}
        valueText={formatValueText}
      />
    );
  }

  return (
    <div className={styles.container} title={t.letter_spacing}>
      <div className={styles.label}>
        <OptionPanelIcons.LetterSpacing />
      </div>
      <OptionsInput
        aria-label={t.letter_spacing}
        aria-valuetext={state.hasMultiValue ? undefined : formatValueText(Math.round(state.value * 100) / 100)}
        className={styles.letterSpacingInput}
        displayMultiValue={state.hasMultiValue}
        id="letter_spacing"
        onChange={handleChange}
        outOfRange="clamp"
        precision={2}
        step={0.05}
        unit="em"
        value={state.value}
        width={56}
      />
    </div>
  );
};

export default memo(LetterSpacingBlock);
