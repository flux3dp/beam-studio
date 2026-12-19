import React, { useEffect, useMemo, useRef, useState } from 'react';

import { ColorPicker as AntdColorPicker, Button } from 'antd';
import type { Color } from 'antd/es/color-picker';
import classNames from 'classnames';
import { match } from 'ts-pattern';

import colorConstants, { CMYK, objectsColorPresets } from '@core/app/constants/color-constants';
import { getLayerPaletteColor, layerPaletteColors } from '@core/app/constants/layerColorPalette';
import useI18n from '@core/helpers/useI18n';

import styles from './ColorPicker.module.scss';

interface Props {
  allowClear?: boolean;
  /** a named preset set, or the preset colors themselves; `layer`: the default layer colours, for the colour of a laser layer */
  colorPresets?: 'cmyk' | 'cmykw' | 'layer' | 'objects' | string[];
  disabled?: boolean;
  initColor: string;
  onChange: (color: string) => void;
  /**
   * Opt-in (layer list): the trigger is one native button that fills its parent cell, named by
   * ariaLabel, with the swatch centred. Pointer and touch starts stay inside it, and closing the
   * picker from inside returns focus to it. Other users keep the plain swatch trigger.
   */
  triggerButton?: { ariaLabel: string };
  triggerSize?: 'middle' | 'small';
  triggerType?: 'fill' | 'stroke';
}

const ColorPicker = ({
  allowClear,
  colorPresets = 'objects',
  disabled = false,
  initColor,
  onChange,
  triggerButton,
  triggerSize = 'middle',
  triggerType = 'fill',
}: Props): React.JSX.Element => {
  const [color, setColor] = useState<string>(initColor);
  const [open, setOpen] = useState<boolean>(false);
  const lang = useI18n().alert;
  const isForPrinter = useMemo(() => colorPresets === 'cmyk' || colorPresets === 'cmykw', [colorPresets]);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // closing from inside the panel (OK, Cancel, Escape) puts focus back on the swatch button
  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  useEffect(() => {
    setColor(initColor);
  }, [initColor]);

  const panelRender = (panel: React.ReactNode) => {
    const presets = Array.isArray(colorPresets)
      ? colorPresets
      : match(colorPresets)
          .with('cmykw', () => colorConstants.printingLayerColor)
          .with('cmyk', () => CMYK)
          .with('layer', () => layerPaletteColors)
          .with('objects', () => objectsColorPresets)
          .exhaustive();

    const checkedPreset = colorPresets === 'layer' ? getLayerPaletteColor(color) : color;

    const activeIndex = Math.max(
      0,
      presets.findIndex((preset) => preset === checkedPreset),
    );

    return (
      <div
        onBlur={(event) => {
          // Ant's hex editor only emits complete six-digit values. Expand
          // shorthand on blur, after the user has finished typing.
          const field = event.target;

          if (
            field instanceof HTMLInputElement &&
            field.closest('.ant-color-picker-hex-input') &&
            /^[a-f\d]{3}$/i.test(field.value)
          ) {
            setColor('#' + field.value.replace(/./g, '$&$&'));
          }
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={
          triggerButton
            ? (e) => {
                if (e.key === 'Backspace' || e.key === 'Delete') {
                  e.stopPropagation();

                  return;
                }

                if (e.key !== 'Escape') return;

                e.stopPropagation();
                setColor(initColor);
                close();
              }
            : undefined
        }
      >
        <div className={classNames(styles.preset, { [styles['two-rows']]: colorPresets === 'layer' })}>
          {allowClear && (
            <div>
              <div
                className={classNames(styles['preset-block'], styles.clear, {
                  [styles.checked]: color === 'none',
                })}
                onClick={() => setColor('none')}
              />
            </div>
          )}
          {presets.map((preset, index) => (
            <div
              aria-label={triggerButton ? preset : undefined}
              aria-pressed={triggerButton ? preset === checkedPreset : undefined}
              className={classNames(styles['preset-block'], styles.color, {
                [styles.checked]: preset === checkedPreset,
                [styles.printing]: isForPrinter,
              })}
              key={preset}
              onClick={(event) => {
                setColor(preset);

                // A pointer pick would otherwise leave keyboard focus on the drawing.
                if (triggerButton) event.currentTarget.focus({ preventScroll: true });
              }}
              onKeyDown={(event) => {
                if (!triggerButton) return;

                const delta = { ArrowDown: 10, ArrowLeft: -1, ArrowRight: 1, ArrowUp: -10 }[event.key];

                if (!delta && event.key !== 'Enter' && event.key !== ' ') return;

                event.preventDefault();
                event.stopPropagation();

                if (delta) {
                  const choices = event.currentTarget.parentElement!.querySelectorAll<HTMLElement>('[role="button"]');

                  choices[(index + delta + choices.length) % choices.length]?.focus();
                } else {
                  setColor(preset);
                }
              }}
              role={triggerButton ? 'button' : undefined}
              tabIndex={triggerButton ? (index === activeIndex ? 0 : -1) : undefined}
            >
              <div className={styles.inner} style={{ backgroundColor: preset }} />
            </div>
          ))}
        </div>
        {!isForPrinter && <div className={classNames(styles.panel, { [styles.clear]: color === 'none' })}>{panel}</div>}
        <div className={styles.footer}>
          <Button
            className={styles.btn}
            onClick={() => {
              if (triggerButton) close();
              else setOpen(false);

              onChange(color);
            }}
            type="primary"
          >
            {lang.ok}
          </Button>
          <Button
            className={styles.btn}
            onClick={() => {
              if (triggerButton) close();
              else setOpen(false);

              setColor(initColor);
            }}
            type="default"
          >
            {lang.cancel}
          </Button>
        </div>
      </div>
    );
  };

  const swatch = (
    <div
      className={classNames(styles.trigger, {
        [styles.open]: open,
        [styles.small]: triggerSize === 'small',
      })}
      onClick={triggerButton ? undefined : (e) => e.stopPropagation()}
    >
      <div
        className={classNames(styles.color, { [styles.clear]: initColor === 'none' })}
        style={{ background: initColor }}
      >
        {triggerType === 'stroke' && (
          <div
            className={classNames(styles['stroke-inner'], {
              [styles.clear]: initColor === 'none',
            })}
          />
        )}
      </div>
    </div>
  );
  // a press that starts on the swatch must not select, rename or drag the row around it
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div className={triggerButton ? styles['cell-button-wrapper'] : undefined}>
      <AntdColorPicker
        disabled={disabled}
        disabledAlpha
        onChange={(c: Color) => setColor(c.toHexString())}
        onOpenChange={(nextOpen: boolean) => {
          if (nextOpen) setColor(initColor);

          setOpen(nextOpen);
        }}
        open={open}
        panelRender={panelRender}
        placement="bottomLeft"
        rootClassName={classNames({ [styles['no-panel']]: isForPrinter })}
        value={color === 'none' ? '#000000' : color}
      >
        {triggerButton ? (
          <button
            aria-expanded={open}
            aria-label={triggerButton.ariaLabel}
            className={styles['cell-button']}
            disabled={disabled}
            draggable={false}
            onClick={stop}
            onDoubleClick={stop}
            onDragStart={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onMouseDown={stop}
            onPointerDown={stop}
            onTouchStart={stop}
            ref={buttonRef}
            type="button"
          >
            {swatch}
          </button>
        ) : (
          swatch
        )}
      </AntdColorPicker>
    </div>
  );
};

export default ColorPicker;
