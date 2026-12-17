import React, { useEffect, useId, useRef, useState } from 'react';

import { Tooltip } from 'antd';

import { getSessionKey } from '@core/app/components/ObjectList/projection';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import type { UnitInputProps } from '@core/app/widgets/UnitInput';
import UnitInput from '@core/app/widgets/UnitInput';
import { evaluateLengthExpression, invalidLengthRange } from '@core/helpers/evaluateExpression';
import useI18n from '@core/helpers/useI18n';

type Props = UnitInputProps & { ref?: React.Ref<HTMLInputElement | null> };

const Field = ({ isInch, onBlur, onChange, target, ...props }: Props & { target: Element | null }) => {
  const lang = useI18n().unit_input;
  const hintId = useId();
  const [draft, setDraft] = useState<null | string>(null);
  const [rejected, setRejected] = useState(false);
  const cancelling = useRef(false);
  // W and H have a lower bound of zero in the stepper, but a size must be strictly positive.
  const positive = props.min === 0;

  const parse = (text: string) => {
    if (cancelling.current) return Number.NaN;

    const mm = evaluateLengthExpression(text, isInch);

    return positive && mm <= 0 ? Number.NaN : mm;
  };

  const mm = draft === null ? null : evaluateLengthExpression(draft, isInch);
  const error = mm !== null && (!Number.isFinite(mm) || (positive && mm <= 0));
  const preview = mm === null ? '' : (isInch ? mm / 25.4 : mm).toFixed(props.displayFractionDigits);
  const hint = error
    ? positive && mm !== null && mm <= 0
      ? lang.positive_size
      : lang.invalid_length
    : `${props['aria-label']} = ${preview} ${props.unit}`;

  // After an invalid blur the input already shows its saved value. Keep the explanation briefly.
  useEffect(() => {
    if (!rejected) return;

    const timeout = window.setTimeout(() => {
      setDraft(null);
      setRejected(false);
    }, 3500);

    return () => window.clearTimeout(timeout);
  }, [rejected]);

  return (
    <Tooltip
      open={draft !== null}
      styles={{ root: { pointerEvents: 'none' } }}
      title={
        <span id={hintId} role="status">
          {hint}
        </span>
      }
      trigger={[]}
    >
      <UnitInput
        {...props}
        allowExpression={parse}
        aria-describedby={draft === null ? undefined : hintId}
        aria-invalid={error && !rejected}
        isInch={isInch}
        onBlur={(event) => {
          if (error && !cancelling.current) setRejected(true);
          else setDraft(null);

          onBlur?.(event);
        }}
        onChange={(value) => {
          // The selection store blurs the old input synchronously, before React replaces this field.
          if (cancelling.current || useSelectedElementStore.getState().selectedElement !== target) return;

          if (useStorageStore.getState().isInch !== isInch || value === null || (positive && value <= 0)) return;

          setDraft(null);
          onChange?.(value);
        }}
        onFocus={() => {
          setRejected(false);
          setDraft(null);
        }}
        onInput={setDraft}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== 'Escape') return;

          if (event.nativeEvent.isComposing) {
            event.stopPropagation();

            return;
          }

          event.preventDefault();

          if (event.key === 'Escape') {
            event.stopPropagation();
            cancelling.current = true;
            event.currentTarget.blur();
            cancelling.current = false;
          } else if (error) {
            // Keep the draft instead of letting InputNumber flush it on Enter.
            event.stopPropagation();
            event.currentTarget.setSelectionRange(...invalidLengthRange(event.currentTarget.value));
          } else {
            setDraft(null);
          }
        }}
        status={error && !rejected ? 'error' : undefined}
      />
    </Tooltip>
  );
};

const LengthInput = (props: Props) => {
  const target = useSelectedElementStore((state) => state.selectedElement);
  const key = `${target ? getSessionKey(target) : ''}-${props.unit}`;

  return <Field {...props} key={key} target={target} />;
};

export default LengthInput;
