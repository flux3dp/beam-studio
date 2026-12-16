import React, { useId, useRef, useState } from 'react';

import { Button, Checkbox, Typography } from 'antd';
import { sprintf } from 'sprintf-js';

import constant from '@core/app/actions/beambox/constant';
import Input from '@core/app/widgets/Input';
import useI18n from '@core/helpers/useI18n';

import styles from './CropPanel.module.scss';
import type { CustomCrop } from './customCrop';
import { centerCrop, cropLimits, moveCrop, resizeCrop, simpleRatio, validLength } from './customCrop';

interface CustomCropProps {
  crop: CustomCrop;
  disabled: boolean;
  onChange: (crop: CustomCrop) => void;
}

const moves: Record<string, [number, number]> = {
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
};

export const CustomCropFrame = ({ crop, disabled, onChange }: CustomCropProps) => {
  const { bounds, box, invalid } = crop;
  const t = useI18n().beambox.photo_edit_panel;
  const drag = useRef<null | { crop: CustomCrop; id: number; x: number; y: number }>(null);

  return (
    <div className={styles.mask}>
      <div
        aria-disabled={disabled || invalid}
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
        aria-label={t.crop_size}
        className={styles.frame}
        onKeyDown={(event) => {
          const move = moves[event.key];

          if (!move || disabled || invalid) return;

          event.preventDefault();
          event.stopPropagation();
          onChange(moveCrop(crop, ...move));
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerDown={(event) => {
          if (event.button !== 0 || disabled || invalid || drag.current) return;

          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { crop, id: event.pointerId, x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          const start = drag.current;

          if (!start || event.pointerId !== start.id || disabled || invalid) return;

          const size = event.currentTarget.parentElement!.getBoundingClientRect();

          if (!size.width || !size.height) return;

          onChange(
            moveCrop(
              start.crop,
              ((event.clientX - start.x) * bounds.width) / size.width,
              ((event.clientY - start.y) * bounds.height) / size.height,
            ),
          );
        }}
        role="group"
        style={{
          height: `${(box.height / bounds.height) * 100}%`,
          left: `${((box.x - bounds.x) / bounds.width) * 100}%`,
          top: `${((box.y - bounds.y) / bounds.height) * 100}%`,
          width: `${(box.width / bounds.width) * 100}%`,
        }}
        tabIndex={disabled || invalid ? -1 : 0}
      />
    </div>
  );
};

interface CustomCropControlsProps extends CustomCropProps {
  unit: string;
}

export const CustomCropControls = ({ crop, disabled, onChange, unit }: CustomCropControlsProps) => {
  const {
    beambox: {
      photo_edit_panel: t,
      right_panel: { object_panel },
    },
    global,
  } = useI18n();
  const { accepted, box, invalid, pixelSize, ratio, requested, rounded } = crop;
  const precision = unit === 'mm' ? 2 : 4;
  const dots = constant.dpmm * (unit === 'mm' ? 1 : 25.4);
  const [raw, setRaw] = useState<{ height?: string; width?: string }>({});
  const [announcement, setAnnouncement] = useState('');
  const errorId = useId();
  const length = (value: number) => value.toFixed(precision);
  // Floor the suggested maximum so entering the displayed limit always fits.
  const maximum = (value: number) => length(Math.floor(value * 10 ** precision + 1e-8) / 10 ** precision);
  const size = (area: typeof requested, format = length) =>
    `${format((area.width * pixelSize.width) / dots)} × ${format((area.height * pixelSize.height) / dots)} ${unit}`;
  const actual = `${size(box)} · ${box.width} × ${box.height} px`;
  const step = ratio && simpleRatio(ratio);
  // Show the largest request that fits at this center. Pixel snapping still
  // checks the original image bounds so a fractional limit never drops a pixel.
  const available = cropLimits(crop);
  const limits = ratio
    ? {
        height: Math.min(available.height, available.width / ratio),
        width: Math.min(available.width, available.height * ratio),
      }
    : available;

  return (
    <>
      <div className={styles.dimensions}>
        {(['width', 'height'] as const).map((axis) => {
          const scale = pixelSize[axis] / dots;
          const value = requested[axis];
          const invalidField = invalid && !validLength(value, limits[axis]);

          return (
            <label key={axis}>
              {global[axis]}
              <Input
                aria-describedby={invalidField ? errorId : undefined}
                aria-invalid={invalidField}
                aria-label={`${global[axis]} (${unit})`}
                disabled={disabled}
                inputMode="decimal"
                onBlur={() => setAnnouncement(invalid ? '' : actual)}
                onChange={(event) => {
                  const text = event.target.value;

                  setRaw({ ...(ratio ? {} : raw), [axis]: text });
                  onChange(resizeCrop(crop, axis, text ? Number(text) / scale : Number.NaN));
                }}
                onFocus={(event) => event.target.select()}
                onPressEnter={() => setAnnouncement(invalid ? '' : actual)}
                status={invalidField ? 'error' : undefined}
                step={unit === 'mm' ? 0.01 : 0.0001}
                suffix={unit}
                type="number"
                value={raw[axis] ?? (Number.isFinite(value) ? length(value * scale) : '')}
              />
            </label>
          );
        })}
      </div>
      <div className={styles.options}>
        <Checkbox
          checked={Boolean(ratio)}
          disabled={disabled || (invalid && !ratio)}
          onChange={(event) =>
            onChange({ ...crop, ratio: event.target.checked ? requested.width / requested.height : null })
          }
        >
          {object_panel.lock_aspect}
          {ratio && (step ? ` ${step.width} : ${step.height}` : ` ${Number(ratio.toFixed(4))} : 1`)}
        </Checkbox>
        <Button disabled={disabled} onClick={() => onChange(centerCrop(crop))}>
          {t.crop_center}
        </Button>
      </div>
      {invalid ? (
        <Typography.Text id={errorId} role="alert" type="danger">
          {sprintf(t.crop_limits, size(limits, maximum))}
        </Typography.Text>
      ) : (
        <>
          <div className={styles.options}>
            <span className={styles.label}>{t.crop_actual}</span>
            <output aria-label={`${t.crop_actual} ${actual}`} aria-live="off" className={styles.size}>
              {actual}
            </output>
          </div>
          {rounded && (
            <Checkbox
              checked={accepted}
              disabled={disabled}
              onChange={(event) => onChange({ ...crop, accepted: event.target.checked })}
            >
              {t.crop_round}
            </Checkbox>
          )}
        </>
      )}
      <span aria-live="polite" className={styles['visually-hidden']} role="status">
        {announcement}
      </span>
    </>
  );
};
