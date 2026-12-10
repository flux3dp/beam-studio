import type { ReactNode } from 'react';
import React, { useCallback, useEffect, useId, useState } from 'react';

import { ExclamationCircleOutlined } from '@ant-design/icons';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { useLayerStore } from '@core/app/stores/layer/layerStore';
import type { OutOfRangeInfo } from '@core/app/widgets/UnitInput';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import useI18n from '@core/helpers/useI18n';

import styles from './RangeNotice.module.scss';

interface Options {
  /** decimals shown in the field */
  decimal?: number;
  /** the field's visible title */
  field: string;
  hasMultiValue?: boolean;
  /** defaults to the unit containing 'in', as ConfigValueDisplay decides */
  isInch?: boolean;
  max: number;
  min: number;
  mode?: 'clamp' | 'reject';
  unit?: string;
  value: number;
}

interface Result {
  /** id of the note while it shows, for the input's aria-describedby */
  describedBy?: string;
  /** spread into ConfigValueDisplay */
  inputProps: {
    onEdit: () => void;
    onOutOfRange: (info: OutOfRangeInfo) => void;
    outOfRange: 'clamp' | 'reject';
  };
  /** render under the field and slider, above the block's own warnings */
  notice: ReactNode;
}

/** a bound as the field shows it: '100%', '300 mm/s', '11.81 in/s' */
export const formatBound = (
  val: number,
  { decimal = 0, isInch, unit }: { decimal?: number; isInch?: boolean; unit?: string },
): string => {
  const shown = Number((isInch ? val / 25.4 : val).toFixed(decimal));

  if (!unit) return `${shown}`;

  return unit === '%' ? `${shown}%` : `${shown} ${unit}`;
};

/** a range as the field shows it: '0–100%', '1–300 mm/s' */
export const formatRange = (
  min: number,
  max: number,
  { decimal = 0, isInch, unit }: { decimal?: number; isInch?: boolean; unit?: string },
): string => `${formatBound(min, { decimal, isInch })}–${formatBound(max, { decimal, isInch, unit })}`;

/**
 * Explains a typed value that was outside the field's range or not a number. The note stays until the
 * next edit of the field, or until the selection, the value, the unit or the workarea changes.
 */
const useRangeNotice = ({
  decimal = 0,
  field,
  hasMultiValue = false,
  isInch,
  max,
  min,
  mode = 'clamp',
  unit,
  value,
}: Options): Result => {
  const lang = useI18n();
  const id = useId();
  const selectedLayers = useLayerStore((state) => state.selectedLayers);
  const workarea = useWorkarea();
  const shownInInch = isInch ?? Boolean(unit?.includes('in'));
  const resetKey = JSON.stringify([value, hasMultiValue, selectedLayers, workarea, shownInInch, unit, min, max]);
  // key is taken on the first render that shows the note, which already has the committed value
  const [notice, setNotice] = useState<null | { key?: string; text: string }>(null);

  useEffect(() => {
    if (!notice) return;

    if (notice.key === undefined) setNotice({ key: resetKey, text: notice.text });
    else if (notice.key !== resetKey) setNotice(null);
  }, [notice, resetKey]);

  const onOutOfRange = useCallback(
    ({ kind, limit }: OutOfRangeInfo) => {
      const t = lang.unit_input;
      const unitOptions = { decimal, isInch: shownInInch, unit };
      const format = (val: number) => formatBound(val, unitOptions);
      const text = match({ kind, mode })
        .with({ kind: 'invalid' }, () => sprintf(t.invalid, { field }))
        .with({ mode: 'reject' }, () => sprintf(t.rejected_range, { field, range: formatRange(min, max, unitOptions) }))
        .with({ kind: 'max' }, () => sprintf(t.adjusted_to_maximum, { value: format(limit ?? max) }))
        .with({ kind: 'min' }, () => sprintf(t.adjusted_to_minimum, { value: format(limit ?? min) }))
        .exhaustive();

      setNotice({ text });
    },
    [lang, decimal, shownInInch, unit, field, max, min, mode],
  );

  const onEdit = useCallback(() => setNotice(null), []);

  const text = notice?.key === undefined || notice.key === resetKey ? notice?.text : undefined;

  return {
    describedBy: text ? id : undefined,
    inputProps: { onEdit, onOutOfRange, outOfRange: mode },
    notice: (
      <div aria-live="polite">
        {text && (
          <div className={styles.notice} id={id}>
            <ExclamationCircleOutlined aria-hidden className={styles.icon} />
            <span>{text}</span>
          </div>
        )}
      </div>
    ),
  };
};

export default useRangeNotice;
