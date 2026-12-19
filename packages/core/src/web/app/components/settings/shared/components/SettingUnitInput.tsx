import React, { useCallback, useEffect, useId, useState } from 'react';

import { theme } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import type { OutOfRangeInfo, UnitInputProps } from '@core/app/widgets/UnitInput';
import UnitInput from '@core/app/widgets/UnitInput';
import { formatBound, formatRange } from '@core/helpers/formatRange';
import useI18n from '@core/helpers/useI18n';

import { useApplyGuardStore } from '../hooks/useApplyGuardStore';
import styles from '../styles/shared.module.scss';

export type SettingUnitInputProps = Omit<UnitInputProps, 'controls' | 'onChange' | 'unitClassName'> & {
  /** The field's visible label, used in the correction message and as the spinbutton's name */
  fieldLabel?: string;
  onChange?: (value: number) => void;
};

// UnitInput's own defaults when no bound is given
const isBound = (val: number | string | undefined): val is number =>
  typeof val === 'number' && Number.isFinite(val) && Math.abs(val) < Number.MAX_SAFE_INTEGER;

// Stands in for the value while the translated sentence is formatted, so the value can be set apart
const VALUE_SLOT = '\u0000';

/** A line under the field; `value` (a bound with its unit) replaces the slot in `text` */
interface FieldNote {
  text: string;
  value?: string;
}

/** The line with its value kept whole: it may wrap between words, never inside "20 mm" or "0–20 mm" */
const renderNote = ({ text, value }: FieldNote): React.ReactNode => {
  if (value === undefined) return text;

  const [before, after = ''] = text.split(VALUE_SLOT);

  return (
    <>
      {before}
      <span className={styles['no-wrap']}>{value}</span>
      {after}
    </>
  );
};

const SettingUnitInput = ({
  'aria-describedby': externalDescribedBy,
  'aria-label': ariaLabel,
  containerClassName,
  fieldLabel,
  onChange,
  onInput,
  ...props
}: SettingUnitInputProps) => {
  const lang = useI18n();
  const { token } = theme.useToken();
  const id = useId();
  const [note, setNote] = useState<FieldNote | null>(null);
  const { isInch, max, min, precision = 4, unit } = props;
  const hasRange = isBound(min) && isBound(max);
  const rangeId = `${id}-range`;
  const noteId = `${id}-note`;
  const unitOptions = { decimal: precision, isInch, unit };

  // Changing the machine or units invalidates the previous range message.
  useEffect(() => {
    setNote(null);
  }, [isInch, min, max, precision, unit]);

  const handleOutOfRange = useCallback(
    ({ kind, limit }: OutOfRangeInfo) => {
      const t = lang.unit_input;
      const format = (val: number) => formatBound(val, { decimal: precision, isInch, unit });

      setNote(
        match(kind)
          .with('invalid', () => ({ text: sprintf(t.invalid, { field: fieldLabel ?? '' }) }))
          .with('max', () => ({
            text: sprintf(t.adjusted_to_maximum, { value: VALUE_SLOT }),
            value: format(limit ?? Number(max)),
          }))
          .with('min', () => ({
            text: sprintf(t.adjusted_to_minimum, { value: VALUE_SLOT }),
            value: format(limit ?? Number(min)),
          }))
          .exhaustive(),
      );

      useApplyGuardStore.getState().reportCorrection();
    },
    [lang, fieldLabel, precision, isInch, unit, max, min],
  );

  const describedBy =
    [externalDescribedBy, hasRange ? rangeId : undefined, note ? noteId : undefined].filter(Boolean).join(' ') ||
    undefined;

  return (
    // data-field-lines: SettingFormItem lines its label up with the field rather than with these lines
    <div className={styles['unit-input-field']} data-field-lines>
      <UnitInput
        {...props}
        aria-describedby={describedBy}
        aria-label={props['aria-labelledby'] ? ariaLabel : (ariaLabel ?? fieldLabel)}
        containerClassName={classNames(containerClassName, styles['input-number'])}
        controls={false}
        onChange={(val) => {
          if (val !== null) {
            onChange?.(val);
          }
        }}
        onInput={(text) => {
          setNote(null);
          onInput?.(text);
        }}
        onOutOfRange={handleOutOfRange}
        outOfRange="clamp"
        unitClassName={styles.unit}
      />
      {hasRange && (
        <>
          <div className={styles['field-range']} id={rangeId} style={{ color: token.colorTextSecondary }}>
            {renderNote({
              text: sprintf(lang.promark_settings.range_error, VALUE_SLOT),
              value: formatRange(min, max, unitOptions),
            })}
          </div>
          {/* Holds the width the min / max corrections need, so the row does not shift when one appears */}
          <div aria-hidden className={styles['field-note-space']}>
            <div>{sprintf(lang.unit_input.adjusted_to_maximum, { value: formatBound(max, unitOptions) })}</div>
            <div>{sprintf(lang.unit_input.adjusted_to_minimum, { value: formatBound(min, unitOptions) })}</div>
          </div>
        </>
      )}
      <div className={styles['field-note']} role="status">
        {note && (
          <>
            {fieldLabel && <span className={styles['visually-hidden']}>{`${fieldLabel}: `}</span>}
            <span id={noteId}>{renderNote(note)}</span>
          </>
        )}
      </div>
    </div>
  );
};

export default SettingUnitInput;
