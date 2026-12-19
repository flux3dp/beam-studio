import type { FocusEvent } from 'react';
import React, { useCallback, useEffect, useImperativeHandle, useRef } from 'react';

import type { InputNumberProps, ThemeConfig } from 'antd';
import { ConfigProvider, InputNumber } from 'antd';
import classNames from 'classnames';

import { evaluateExpression, PLAIN_NUMBER } from '@core/helpers/evaluateExpression';

import styles from './UnitInput.module.scss';

export type OutOfRangeKind = 'invalid' | 'max' | 'min';

export interface OutOfRangeInfo {
  kind: OutOfRangeKind;
  /** the bound that was crossed, in the same unit as `min` / `max`; absent for 'invalid' */
  limit?: number;
  /** the text the user typed or pasted */
  raw: string;
}

export interface UnitInputProps extends InputNumberProps<number> {
  /** True enables scalar arithmetic in the displayed unit. A custom evaluator returns the internal value (e.g. mm) or NaN. */
  allowExpression?: ((input: string) => number) | boolean;
  /** Blur and discard a pending edit on Escape, for controlled fields that commit on blur. */
  cancelOnEscape?: boolean;
  clipValue?: boolean;
  containerClassName?: string;
  /** Fixed decimal places in the displayed unit while the field is idle. */
  displayFractionDigits?: number;
  displayMultiValue?: boolean;
  /** Note: be careful with history cmd when fireOnChange is true */
  fireOnChange?: boolean;
  isInch?: boolean;
  /**
   * Opt-in, called once per edit on Enter or blur when the typed text is not a number or falls outside
   * [min, max]. Passing it (or `outOfRange`) also makes an untouched field commit nothing on blur, and,
   * with `displayMultiValue`, makes arrow keys do nothing and a typed value commit even when it equals
   * the hidden value.
   */
  onOutOfRange?: (info: OutOfRangeInfo) => void;
  /**
   * Opt-in, what a typed value outside [min, max] does: 'clamp' commits the crossed bound, 'reject'
   * commits nothing and shows the previous value again. Default 'clamp' when only `onOutOfRange` is given.
   */
  outOfRange?: 'clamp' | 'reject';
  theme?: ThemeConfig;
  underline?: boolean;
  unit?: string;
  unitClassName?: string;
  /** id of the unit span, so the input can reference it with aria-describedby */
  unitId?: string;
}

// a number with a unit written after it ("100mm", "12.5 in", "45°"): read as the number, as it was before
// expressions, rather than turned away as an expression that does not parse
const NUMBER_WITH_SUFFIX = /^[-+]?(\d+\.?\d*|\.\d+)\s*[a-z°"'′″]*$/i;

/**
 * Unit Input by Antd InputNumber
 * using formatter and parser to display unit
 * if isInch is true, the unit will be inch but the value will still be mm,
 * the transfer will be handled by formatter and parser
 */
const UnitInput = ({
  allowExpression = false,
  cancelOnEscape = false,
  clipValue = true,
  containerClassName,
  displayFractionDigits,
  displayMultiValue = false,
  fireOnChange = false,
  isInch,
  max = Number.MAX_SAFE_INTEGER,
  min = Number.MIN_SAFE_INTEGER,
  onBlur,
  onChange,
  onInput,
  onOutOfRange,
  outOfRange,
  precision = 4,
  ref: outerRef,
  theme,
  underline,
  unit,
  unitClassName,
  unitId,
  ...props
}: UnitInputProps & { ref?: React.Ref<HTMLInputElement | null> }): React.JSX.Element => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const valueRef = useRef<number | undefined>(undefined); // for onChange
  // range feedback is opt-in: with neither prop given, the input behaves as it always has
  const checksRange = outOfRange !== undefined || onOutOfRange !== undefined;
  const cancelBlur = useRef(false);
  const editedRef = useRef(false); // typed or pasted into since the last commit

  useImperativeHandle<HTMLInputElement | null, HTMLInputElement | null>(outerRef, () => {
    const input = inputRef.current;

    return input?.parentNode?.querySelector('input') || input;
  }, []);

  useEffect(() => {
    // Sync the valueRef if the value can be changed from outside
    if (valueRef.current !== undefined && typeof props.value === 'number') {
      valueRef.current = props.value;
    }
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [props.value, valueRef.current]);

  const formatter = useCallback(
    (value: number | string = '', info: { input: string; userTyping: boolean }) => {
      if (displayFractionDigits !== undefined && info.userTyping) return info.input;

      if (displayMultiValue) return '-';

      let newVal = typeof value === 'string' ? Number.parseFloat(value) : value;

      if (isInch) newVal /= 25.4;

      if (!Number.isFinite(newVal)) return '';

      if (displayFractionDigits !== undefined) return newVal.toFixed(displayFractionDigits);

      return String(Math.round(newVal * 10 ** precision) / 10 ** precision);
    },
    [isInch, displayFractionDigits, displayMultiValue, precision],
  );

  // the typed text in mm (or the unitless value), before any clipping
  const parseTyped = useCallback(
    (input: string = '') => {
      // A custom evaluator owns the entire input, including any unit conversion or rejection.
      if (typeof allowExpression === 'function') return allowExpression(input);

      const normalized = input.trim().replaceAll(',', '.');

      if (checksRange && !allowExpression && !PLAIN_NUMBER.test(normalized)) {
        const suffix = unit?.trim();

        if (!suffix || !normalized.toLowerCase().endsWith(suffix.toLowerCase())) return Number.NaN;

        if (!PLAIN_NUMBER.test(normalized.slice(0, -suffix.length).trim())) return Number.NaN;
      }

      let typed =
        allowExpression && !PLAIN_NUMBER.test(normalized)
          ? evaluateExpression(normalized)
          : Number.parseFloat(normalized);

      if (Number.isNaN(typed) && NUMBER_WITH_SUFFIX.test(normalized)) typed = Number.parseFloat(normalized);

      return typed * (isInch ? 25.4 : 1);
    },
    [allowExpression, checksRange, isInch, unit],
  );

  const parser = useCallback(
    (input: string = '') => {
      if (displayFractionDigits !== undefined && !editedRef.current && typeof props.value === 'number') {
        const shown = isInch ? props.value / 25.4 : props.value;

        if (input === shown.toFixed(displayFractionDigits)) return props.value;
      }

      const value = parseTyped(input);

      const parsedValue = clipValue ? Math.max(min, Math.min(max, value)) : value;

      return parsedValue;
    },
    [clipValue, displayFractionDigits, isInch, max, min, parseTyped, props.value],
  );

  // opt-in: a value typed over a mixed display applies to every selected item, even when it equals the
  // hidden value of one of them
  const appliesOverMixed = checksRange && displayMultiValue;

  const handleValueChange = useCallback(
    (value: number | undefined) => {
      // Only trigger onChange if the value has changed
      if ((value !== valueRef.current || appliesOverMixed) && !Number.isNaN(value) && value !== undefined) {
        let val = value;

        if (clipValue) {
          val = Math.max(min, Math.min(max, val));
        }

        valueRef.current = val; // Update the previous value
        onChange?.(val);
      }
    },
    [appliesOverMixed, clipValue, onChange, max, min],
  );

  // opt-in commit: read the whole typed text before clipping, once per edit
  const commitTyped = useCallback(() => {
    if (!editedRef.current) return;

    editedRef.current = false;

    const raw = inputRef.current?.value ?? '';
    const typed = parseTyped(raw);

    if (!Number.isFinite(typed)) {
      // the input shows the previous value again by itself
      onOutOfRange?.({ kind: 'invalid', raw });

      return;
    }

    // compare as displayed, so the bound itself (e.g. 15.75 in/s for 400 mm/s) is never out of range
    const toShown = (val: number) => {
      const shown = isInch ? val / 25.4 : val;

      return Math.round(shown * 10 ** precision) / 10 ** precision;
    };
    let kind: OutOfRangeKind | undefined;

    if (clipValue) {
      if (toShown(typed) > toShown(max)) kind = 'max';
      else if (toShown(typed) < toShown(min)) kind = 'min';
    }

    if (!kind) {
      handleValueChange(clipValue ? Math.max(min, Math.min(max, typed)) : typed);

      return;
    }

    const limit = kind === 'max' ? max : min;

    if (outOfRange !== 'reject') handleValueChange(limit);

    onOutOfRange?.({ kind, limit, raw });
  }, [clipValue, handleValueChange, isInch, max, min, onOutOfRange, outOfRange, parseTyped, precision]);

  const handleInput = useCallback(
    (text: string) => {
      editedRef.current = true;
      onInput?.(text);
    },
    [onInput],
  );

  const commitInput = useCallback(() => {
    if (checksRange) {
      commitTyped();

      return;
    }

    const value = inputRef.current?.value;

    if (value !== undefined && (displayFractionDigits === undefined || editedRef.current)) {
      handleValueChange(parser(value));
      editedRef.current = false;
    }
  }, [checksRange, commitTyped, displayFractionDigits, handleValueChange, parser]);

  const handleBlur = useCallback(
    (e: FocusEvent<HTMLInputElement>) => {
      if (!cancelBlur.current) commitInput();

      onBlur?.(e);
    },
    [commitInput, onBlur],
  );

  const handleStep = useCallback(
    (value: number, { offset, type }: Parameters<NonNullable<UnitInputProps['onStep']>>[1]) => {
      // opt-in: no stepping from the hidden value behind a mixed display
      if (appliesOverMixed) return;

      // Controlled InputNumber steps from its last committed value. For a
      // pending numeric value or expression, step from the draft in internal units.
      if (editedRef.current && !fireOnChange && (checksRange || typeof allowExpression === 'function')) {
        const draft = parser(inputRef.current?.value);

        if (!Number.isFinite(draft)) return;

        value = draft + (type === 'up' ? 1 : -1) * Math.abs(Number(offset));
      }

      editedRef.current = false;
      handleValueChange(value);
    },
    [allowExpression, appliesOverMixed, checksRange, fireOnChange, handleValueChange, parser],
  );

  // InputNumber stores millimetres internally. Its default ARIA values bypass the formatter.
  const shownInches = (mm: number) => Number((mm / 25.4).toFixed(displayFractionDigits ?? precision));
  const inchRange = isInch
    ? {
        'aria-valuemax': max === Number.MAX_SAFE_INTEGER ? undefined : shownInches(max),
        'aria-valuemin': min === Number.MIN_SAFE_INTEGER ? undefined : shownInches(min),
        'aria-valuenow': !displayMultiValue && typeof props.value === 'number' ? shownInches(props.value) : undefined,
      }
    : {};

  return (
    <div className={classNames(styles.input, { [styles.underline]: underline }, containerClassName)}>
      <ConfigProvider theme={theme}>
        <InputNumber
          onPressEnter={commitInput}
          ref={inputRef}
          {...inchRange}
          {...props}
          formatter={formatter}
          max={max}
          min={min}
          onBlur={handleBlur}
          onChange={
            fireOnChange
              ? (value) => {
                  // InputNumber may flush its cached draft again on blur after Escape.
                  if (!cancelBlur.current) onChange?.(value);
                }
              : undefined
          }
          onInput={checksRange || displayFractionDigits !== undefined ? handleInput : onInput}
          onKeyDown={
            cancelOnEscape
              ? (event) => {
                  props.onKeyDown?.(event);

                  if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;

                  event.preventDefault();
                  event.stopPropagation();
                  editedRef.current = false;
                  cancelBlur.current = true;
                  event.currentTarget.blur();
                  cancelBlur.current = false;
                }
              : props.onKeyDown
          }
          onStep={handleStep}
          parser={parser}
        />
        {unit && (
          <span className={classNames(styles.unit, unitClassName)} id={unitId}>
            {unit}
          </span>
        )}
      </ConfigProvider>
    </div>
  );
};

export default UnitInput;
