import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { TooltipProps } from 'antd';
import { ConfigProvider, Slider } from 'antd';
import classNames from 'classnames';

import units from '@core/helpers/units';
import type ConfigOption from '@core/interfaces/ConfigOption';
import type { OneOf } from '@core/interfaces/utils';

import styles from './ConfigSlider.module.scss';

type Props = OneOf<{ max: number; min: number }, { options: ConfigOption[] }> & {
  /** id(s) of the elements that describe the slider handle, e.g. a warning under it */
  ariaDescribedBy?: string;
  decimal?: number;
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
   * until release. Not called for option sliders.
   */
  onPreview?: (value: null | number) => void;
  step?: number;
  unit?: string;
  value: number;
  /**
   * 0-100, percentage of the slider change color from green - yellow - red
   */
  warningPercent?: number;
};

// a larger thumb, also on focus and while dragged (antd's hover size); the grab area around it is CSS
const handleSizes = { handleSize: 16, handleSizeHover: 20 } as const;

const ConfigSlider = ({
  ariaDescribedBy,
  decimal = 0,
  hasMultiValue = false,
  id,
  isGradient,
  max,
  min,
  onChange,
  onPreview,
  options,
  step = 1,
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

  useEffect(() => setDisplayValue(getDisplayValueFromValue(value)), [value, getDisplayValueFromValue]);

  // a value changed from outside (another selection, undo) ends any preview
  useEffect(() => {
    if (!optionValues) onPreview?.(null);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [value]);

  // mixed values: the handle shows only while the user presses on the rail
  const [isPressing, setIsPressing] = useState(false);
  const cancelledRef = useRef(false);
  const showMixed = hasMultiValue && !isPressing;

  const cancelPress = useCallback(() => {
    cancelledRef.current = true;
    setIsPressing(false);
    setDisplayValue(getDisplayValueFromValue(value));

    if (!optionValues) onPreview?.(null);
  }, [getDisplayValueFromValue, onPreview, optionValues, value]);

  useEffect(() => {
    if (!hasMultiValue || !isPressing) return undefined;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelPress();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointercancel', cancelPress);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointercancel', cancelPress);
    };
  }, [hasMultiValue, isPressing, cancelPress]);

  const handlePointerDown = () => {
    cancelledRef.current = false;

    if (hasMultiValue) setIsPressing(true);
  };

  const handleChangeComplete = (val: number) => {
    setIsPressing(false);

    if (cancelledRef.current) {
      cancelledRef.current = false;

      return;
    }

    if (optionValues) {
      onChange(optionValues[val]);
    } else {
      onPreview?.(null);
      onChange(val);
    }
  };

  const handleChange = (val: number) => {
    if (cancelledRef.current) return;

    setDisplayValue(val);

    if (!optionValues) onPreview?.(val);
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
                    dotActiveBorderColor: '#494949',
                    handleActiveColor: '#494949',
                    handleColor: '#cecece',
                    trackBg: 'transparent',
                    trackBgDisabled: 'transparent',
                    trackHoverBg: 'transparent',
                  },
                },
                token: {
                  colorPrimary: '#494949',
                  colorPrimaryBorder: '#cecece',
                  colorPrimaryBorderHover: '#494949',
                },
              }
            : { components: { Slider: handleSizes } }
        }
      >
        <Slider
          // antd's types leave out rc-slider's tabIndex, which antd forwards to the handle
          {...({ tabIndex: showMixed ? -1 : 0 } as object)}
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
              ...(showMixed && { open: false }),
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
