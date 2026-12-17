import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { TooltipProps } from 'antd';
import { ConfigProvider, Slider } from 'antd';
import classNames from 'classnames';

import { neutralSliderTokens } from '@core/app/constants/antd-config';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import units from '@core/helpers/units';
import type ConfigOption from '@core/interfaces/ConfigOption';
import type { OneOf } from '@core/interfaces/utils';

import styles from './ConfigSlider.module.scss';

type Props = OneOf<{ max: number; min: number }, { options: ConfigOption[] }> & {
  /** id(s) of the elements that describe the slider handle, e.g. a warning under it */
  ariaDescribedBy?: string;
  ariaLabel?: string;
  ariaValueText?: string;
  decimal?: number;
  disabled?: boolean;
  /**
   * The selected layers disagree: show an empty rail (no handle, fill or tooltip) and keep it out of
   * the tab order until the user presses on it; the press previews and the release commits once.
   */
  hasMultiValue?: boolean;
  id?: string;
  isGradient?: boolean;
  onChange: (value: number) => void;
  /**
   * The value under the handle while it is dragged, null once it is released; nothing is committed
   * until release. Desktop option sliders preview the underlying option value.
   */
  onPreview?: (value: null | number) => void;
  step?: number;
  type?: 'default' | 'modal' | 'panel-item';
  unit?: string;
  value: number;
  /**
   * 0-100, percentage of the slider change color from green - yellow - red
   */
  warningPercent?: number;
};

// the knob keeps one size in every state and antd draws no ring on it: its look (and the grab area
// around it) is in ConfigSlider.module.scss
const handleSizes = {
  handleActiveOutlineColor: 'transparent',
  handleLineWidth: 0,
  handleLineWidthHover: 0,
  handleSize: 18,
  handleSizeHover: 18,
  railSize: 6,
} as const;

const ConfigSlider = ({
  ariaDescribedBy,
  ariaLabel,
  ariaValueText,
  decimal = 0,
  disabled,
  hasMultiValue = false,
  id,
  isGradient,
  max,
  min,
  onChange,
  onPreview,
  options,
  step = 1,
  type = 'default',
  unit,
  value,
  warningPercent,
}: Props) => {
  // If value is not in options, add the value to options
  const sliderOptions = useMemo(() => {
    if (!options) {
      return undefined;
    }

    const newOptions = [...options];

    for (let i = 0; i < options.length; i += 1) {
      if (options[i].value === value) {
        return newOptions;
      }

      if (options[i].value > value) {
        newOptions.splice(i, 0, { label: `${value}`, value });

        return newOptions;
      }
    }
    newOptions.push({ label: `${value}`, value });

    return newOptions;
  }, [value, options]);

  const optionValues = useMemo(() => sliderOptions?.map((option) => option.value), [sliderOptions]);
  const optionLabels = useMemo(() => sliderOptions?.map((option) => option.label ?? option.value), [sliderOptions]);
  const fakeUnit = useMemo(() => (unit?.includes('in') ? 'inch' : 'mm'), [unit]);
  const getDisplayValueFromValue = useCallback(
    (val: number) => {
      if (optionValues) {
        return optionValues.indexOf(val);
      }

      return val;
    },
    [optionValues],
  );

  const [displayValue, setDisplayValue] = useState(getDisplayValueFromValue(value));

  const selectedLayers = useLayerStore((state) => state.selectedLayers);
  const [isPressing, setIsPressing] = useState(false);
  const cancelledRef = useRef(false);
  const interacting = useRef(false);
  // rc-slider can complete a quick key press before its controlled value has rendered.
  const keyboardValue = useRef<null | number>(null);
  const showMixed = hasMultiValue && !isPressing;
  const preview = !optionValues || type !== 'panel-item' ? onPreview : undefined;

  const cancelPress = useCallback(() => {
    if (interacting.current) cancelledRef.current = true;

    interacting.current = false;
    keyboardValue.current = null;
    setIsPressing(false);
    setDisplayValue(getDisplayValueFromValue(value));
    preview?.(null);
  }, [getDisplayValueFromValue, preview, value]);

  // Undo, a different selection (even with the same value), or a changed option domain
  // invalidates a pending drag. Ignore its late release.
  useEffect(cancelPress, [cancelPress, selectedLayers, hasMultiValue, unit, min, max]);

  useEffect(() => {
    if (!isPressing) return undefined;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelPress();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointercancel', cancelPress);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointercancel', cancelPress);
    };
  }, [isPressing, cancelPress]);

  const handlePointerDown = () => {
    keyboardValue.current = null;
    cancelledRef.current = false;

    interacting.current = true;
    setIsPressing(true);
  };

  const handleChangeComplete = (val: number) => {
    setIsPressing(false);

    if (cancelledRef.current) return;

    const finalValue = keyboardValue.current ?? val;

    keyboardValue.current = null;
    interacting.current = false;
    preview?.(null);
    onChange(optionValues ? optionValues[finalValue] : finalValue);
  };

  const handleChange = (val: number) => {
    if (cancelledRef.current) return;

    if (keyboardValue.current !== null) keyboardValue.current = val;

    setDisplayValue(val);

    interacting.current = true;
    setIsPressing(true);
    preview?.(optionValues ? optionValues[val] : val);
  };
  const maxValue = sliderOptions ? sliderOptions.length - 1 : max;
  const containerRef = useRef<HTMLDivElement>(null);

  // antd Slider has no prop for the handle's aria-describedby, set it on the rendered handle
  useEffect(() => {
    const handle = containerRef.current?.querySelector('[role="slider"]');

    if (!handle) return;

    if (ariaDescribedBy) handle.setAttribute('aria-describedby', ariaDescribedBy);
    else handle.removeAttribute('aria-describedby');
  });

  return (
    <div
      aria-hidden={showMixed || undefined}
      className={classNames(styles.container, {
        [styles.gradient]: isGradient,
        [styles.limit]: warningPercent !== undefined,
        [styles.mixed]: showMixed,
      })}
      id={id}
      onKeyDownCapture={(event) => {
        // Single-value handles cannot be removed. rc-slider calls a missing onDelete for them.
        if (event.key === 'Delete' || event.key === 'Backspace') {
          event.preventDefault();
          event.stopPropagation();

          return;
        }

        if (
          ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'End', 'Home', 'PageDown', 'PageUp'].includes(event.key)
        ) {
          cancelledRef.current = false;
          keyboardValue.current = displayValue;
        }
      }}
      onPointerDownCapture={handlePointerDown}
      ref={containerRef}
      style={
        warningPercent !== undefined
          ? ({ '--warning-percent': `${warningPercent}%` } as React.CSSProperties)
          : undefined
      }
    >
      <ConfigProvider
        theme={
          isGradient
            ? {
                components: {
                  Slider: {
                    ...handleSizes,
                    dotActiveBorderColor: neutralSliderTokens.colorPrimary,
                    handleActiveColor: neutralSliderTokens.colorPrimary,
                    handleColor: neutralSliderTokens.colorPrimaryBorder,
                    trackBg: 'transparent',
                    trackBgDisabled: 'transparent',
                    trackHoverBg: 'transparent',
                  },
                },
                token: neutralSliderTokens,
              }
            : {
                components: {
                  Slider: {
                    ...handleSizes,
                    dotActiveBorderColor: '#1677ff',
                    handleActiveColor: '#1677ff',
                    handleColor: '#1677ff',
                    railBg: '#e6e6e6',
                    railHoverBg: '#e6e6e6',
                    trackBg: '#1677ff',
                    trackHoverBg: '#1677ff',
                  },
                },
                token: { colorPrimaryBorderHover: '#1677ff' },
              }
        }
      >
        <Slider
          // antd's types leave out rc-slider's tabIndex, which antd forwards to the handle
          {...({
            ariaLabelForHandle: ariaLabel,
            ariaValueTextFormatterForHandle: ariaValueText
              ? () => ariaValueText
              : optionLabels && ((index: number) => String(optionLabels[index])),
            tabIndex: showMixed || disabled ? -1 : 0,
          } as object)}
          disabled={disabled}
          max={sliderOptions ? sliderOptions.length - 1 : max}
          min={sliderOptions ? 0 : min}
          onChange={handleChange}
          onChangeComplete={handleChangeComplete}
          step={sliderOptions ? 1 : step}
          tooltip={
            {
              arrow: { pointAtCenter: true },
              formatter: (val: number) =>
                sliderOptions ? optionLabels?.[val] : units.convertUnit(val, fakeUnit, 'mm').toFixed(decimal),
              // no number to show for a rail without a handle
              ...((type !== 'panel-item' || showMixed) && { open: false }),
              // hack because antd tooltip of slider won't auto slide
              placement: displayValue === maxValue ? 'topLeft' : 'top',
            } as TooltipProps as any
          }
          value={displayValue}
        />
      </ConfigProvider>
    </div>
  );
};

export default memo(ConfigSlider);
