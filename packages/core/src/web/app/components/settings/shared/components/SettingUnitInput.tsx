import React, { useCallback, useId, useState } from 'react';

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
  const [note, setNote] = useState<null | string>(null);
  const { isInch, max, min, precision = 4, unit } = props;
  const hasRange = isBound(min) && isBound(max);
  const rangeId = `${id}-range`;
  const noteId = `${id}-note`;
  const unitOptions = { decimal: precision, isInch, unit };

  const handleOutOfRange = useCallback(
    ({ kind, limit }: OutOfRangeInfo) => {
      const t = lang.unit_input;
      const format = (val: number) => formatBound(val, { decimal: precision, isInch, unit });

      setNote(
        match(kind)
          .with('invalid', () => sprintf(t.invalid, { field: fieldLabel ?? '' }))
          .with('max', () => sprintf(t.adjusted_to_maximum, { value: format(limit ?? Number(max)) }))
          .with('min', () => sprintf(t.adjusted_to_minimum, { value: format(limit ?? Number(min)) }))
          .exhaustive(),
      );

      if (kind !== 'invalid') useApplyGuardStore.getState().reportCorrection();
    },
    [lang, fieldLabel, precision, isInch, unit, max, min],
  );

  const describedBy =
    [externalDescribedBy, hasRange ? rangeId : undefined, note ? noteId : undefined].filter(Boolean).join(' ') ||
    undefined;

  return (
    <div className={styles['unit-input-field']}>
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
        <div className={styles['field-range']} id={rangeId} style={{ color: token.colorTextSecondary }}>
          {sprintf(lang.promark_settings.range_error, formatRange(min, max, unitOptions))}
        </div>
      )}
      <div className={styles['field-note']} role="status">
        {note && (
          <>
            {fieldLabel && <span className={styles['visually-hidden']}>{`${fieldLabel}: `}</span>}
            <span id={noteId}>{note}</span>
          </>
        )}
      </div>
    </div>
  );
};

export default SettingUnitInput;
