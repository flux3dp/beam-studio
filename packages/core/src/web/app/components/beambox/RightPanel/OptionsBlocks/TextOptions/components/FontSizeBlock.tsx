import React, { memo, useEffect, useState } from 'react';

import { Tooltip } from 'antd';

import constant from '@core/app/actions/beambox/constant';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import ObjectPanelItem from '@core/app/components/beambox/RightPanel/ObjectPanelItem';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { isClipped } from '@core/app/svgedit/text/curve/bounds';
import { getFontSize, setFontSize } from '@core/app/svgedit/text/textedit';
import useI18n from '@core/helpers/useI18n';

import OptionsInput from '../../OptionsInput';

import styles from './FontSizeBlock.module.scss';

const readValues = (textElements: SVGTextElement[]) => {
  if (textElements.length === 0) return { hasMultiValue: false, value: 0 };

  const value = getFontSize(textElements[0]);

  for (let i = 1; i < textElements.length; i++) {
    if (getFontSize(textElements[i]) !== value) {
      return { hasMultiValue: true, value };
    }
  }

  return { hasMultiValue: false, value };
};

// Stored font-size is in canvas user units (constant.dpmm per mm); only the displayed value is converted
const MIN_FONT_SIZE = 1;
const HINT_ID = 'font_size_hint';
const MM_PRECISION = 1;
const INCH_PRECISION = 3;

const roundTo = (value: number, precision: number): number => Math.round(value * 10 ** precision) / 10 ** precision;

interface Props {
  onSizeChange?: () => void;
  textElements: SVGTextElement[];
}

const FontSizeBlock = ({ onSizeChange, textElements }: Props): React.ReactNode => {
  const { option_panel: t, text_curve } = useI18n().beambox.right_panel.object_panel;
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
      observer.observe(el, { attributeFilter: ['font-size'], attributes: true });
    }

    return () => observer.disconnect();
  }, [textElements]);

  const isInch = useStorageStore((s) => s.isInch);
  const unitsPerMm = constant.dpmm;
  const precision = isInch ? INCH_PRECISION : MM_PRECISION;
  const unitLabel = isInch ? 'in' : 'mm';

  /**
   * Commit a size typed in mm. Values that only repeat what the field shows (focus + blur, a unit
   * switch) are ignored so the stored font-size, fractions included, is never rewritten.
   */
  const commitMm = (mm: number): void => {
    if (!Number.isFinite(mm)) return;

    const toDisplay = (valueMm: number) => roundTo(isInch ? valueMm / 25.4 : valueMm, precision);

    if (!state.hasMultiValue && toDisplay(mm) === toDisplay(state.value / unitsPerMm)) return;

    const val = Math.max(MIN_FONT_SIZE, roundTo(mm * unitsPerMm, 6));

    setFontSize(val, textElements);

    // Only check endpoints on commit. A text path clips at its ends, so
    // checking every glyph or measuring during input is unnecessary.
    const clipped = textElements.some((text) => {
      if (!text.hasAttribute('data-textpath')) return false;

      const count = text.getNumberOfChars();

      return count > 0 && (isClipped(text.getExtentOfChar(0)) || isClipped(text.getExtentOfChar(count - 1)));
    });

    if (clipped) {
      void MessageCaller.openMessage({
        content: text_curve.short,
        key: 'text-path-overflow',
        level: MessageLevel.WARNING,
      });
    }

    setState({ hasMultiValue: false, value: val });
    onSizeChange?.();
  };

  if (isMobile) {
    return (
      <ObjectPanelItem.Number
        decimal={precision}
        hasMultiValue={state.hasMultiValue}
        hint={t.font_size_hint}
        id="font_size"
        label={t.font_size}
        min={MIN_FONT_SIZE / unitsPerMm}
        step={isInch ? 0.01 : 0.1}
        suffix={unitLabel}
        unit="mm"
        updateValue={commitMm}
        value={state.value / unitsPerMm}
      />
    );
  }

  const valueInUnit = isInch ? state.value / unitsPerMm / 25.4 : state.value / unitsPerMm;

  return (
    <Tooltip title={t.font_size_hint} trigger={['hover', 'focus']}>
      <div className={styles.container}>
        <OptionsInput
          aria-describedby={HINT_ID}
          aria-label={t.font_size}
          className={styles.input}
          displayMultiValue={state.hasMultiValue}
          id="font_size"
          min={isInch ? MIN_FONT_SIZE / unitsPerMm / 25.4 : MIN_FONT_SIZE / unitsPerMm}
          onChange={(val) => {
            if (val !== null) commitMm(isInch ? val * 25.4 : val);
          }}
          outOfRange="clamp"
          precision={precision}
          step={isInch ? 0.01 : 0.1}
          unit={unitLabel}
          value={valueInUnit}
          width={68}
        />
        <span className={styles.hint} id={HINT_ID}>
          {t.font_size_hint}
        </span>
      </div>
    </Tooltip>
  );
};

export default memo(FontSizeBlock);
