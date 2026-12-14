import React, { useState } from 'react';

import { Segmented, Switch } from 'antd';

import en from '@core/app/lang/en';
import { useStorageStore } from '@core/app/stores/storageStore';
import { type Dimensions, project, type RotaryObject, withOffset } from '@core/app/svgedit/rotary/geometry';
import { defaultRing, innerSetup, type Ring, signedTilt, validRing } from '@core/app/svgedit/rotary/ring';
import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';

import styles from './index.module.scss';
import RingSize from './RingSize';

interface RotaryObjectFieldsProps {
  chuck: boolean;
  onChange: (next: Dimensions) => void;
  value: Dimensions;
  width?: number;
}

const profiles = {
  cone: 'M7 3L29 8C34 8 34 20 29 20L7 25C1 25 1 3 7 3ZM7 3C14 3 14 25 7 25',
  cylinder: 'M7 5H29C35 5 35 23 29 23H7C1 23 1 5 7 5ZM7 5C13 5 13 23 7 23',
  ring: 'M4 11a14 7 0 1 0 28 0a14 7 0 1 0 -28 0M4 11v6a14 7 0 0 0 28 0v-6M8 11a10 4 0 1 0 20 0a10 4 0 1 0 -20 0',
  sphere: 'M7 14a11 11 0 1 0 22 0a11 11 0 1 0 -22 0M18 3C11 3 11 25 18 25C25 25 25 3 18 3',
};

export default function RotaryObjectFields({ chuck, onChange, value, width = 0 }: RotaryObjectFieldsProps) {
  const { rotary_object: t = en.rotary_object!, rotary_settings: labels } = useI18n();
  const isInch = useStorageStore((state) => state.isInch);
  const [invalid, setInvalid] = useState(false);
  const id = width ? 'preview-rotary-' : 'document-rotary-';
  const { object } = value;
  const { diameter, length, offsetX, right, shape } = project(value, chuck, width);
  const sphere = shape === 'sphere';
  const patch = (changes: Partial<RotaryObject>) => onChange({ ...value, object: { ...object, ...changes } });
  const ring = object.ring ?? defaultRing;
  const inner = ring.surface === 'inner';
  const setup = innerSetup(ring, width);
  const format = (mm: number) => (isInch ? (mm / 25.4).toFixed(4) + ' in' : mm.toFixed(2) + ' mm');
  const patchRing = (changes: Partial<Ring>) => {
    const next = { ...ring, ...changes };

    if (!validRing(next)) {
      setInvalid(true);

      return;
    }

    setInvalid(false);
    patch({ ring: next });
  };
  const changeDiameter = (d: number) => (chuck ? onChange({ diameter: d, object }) : patch({ rollerDiameter: d }));
  const field = (key: string, label: string, n: number, apply: (n: number) => void, auto = false) => {
    const scale = key === 'circumference' ? Math.PI : 1;

    return (
      <div className={styles.line}>
        <label htmlFor={id + key}>{label}</label>
        <UnitInput
          allowExpression
          data-testid={'rotary-' + key}
          displayFractionDigits={isInch ? 4 : 2}
          id={id + key}
          isInch={isInch}
          max={10000 * scale}
          min={
            key === 'offset'
              ? -10000
              : shape === 'ring' && key === 'diameter'
                ? ring.innerDiameter + 0.02
                : 0.01 * scale
          }
          onChange={(v) => {
            if (v === null || !Number.isFinite(v)) return;

            setInvalid(false);
            apply(v);
          }}
          onOutOfRange={() => setInvalid(true)}
          outOfRange="reject"
          placeholder={auto ? t.auto : undefined}
          precision={isInch ? 4 : 2}
          step={isInch ? 0.254 : 0.1}
          suffix={isInch ? 'in' : 'mm'}
          value={auto ? null : n}
        />
      </div>
    );
  };

  return (
    <div className={styles.fields} data-shape={shape === 'ring' ? shape : undefined}>
      {chuck && (
        <div aria-label={t.shape} className={styles.shapes} role="group">
          {(['cylinder', 'cone', 'sphere', 'ring'] as const).map((key) => (
            <button
              aria-pressed={key === shape}
              data-testid={'rotary-' + key}
              key={key}
              onClick={() => {
                if (key === shape) return;

                setInvalid(false);
                patch({
                  shape: key,
                  ...(key === 'ring' ? { ring } : {}),
                  ...(key === 'cone' && object.rightDiameter === null
                    ? { rightDiameter: Math.max(0.01, diameter * 0.75) }
                    : {}),
                });
              }}
              type="button"
            >
              <svg
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                viewBox="0 0 36 28"
                width="32"
              >
                <path d={profiles[key]} />
              </svg>
              {t[key]}
            </button>
          ))}
        </div>
      )}
      {shape === 'ring' ? (
        <>
          <div className={styles.line} id={id + 'surface'}>
            <span>{t.ring_surface}</span>
            <Segmented
              aria-label={t.ring_surface}
              onChange={(surface: Ring['surface']) => patchRing({ surface })}
              options={[
                { label: t.ring_face_inner, value: 'inner' },
                { label: t.ring_face_outer, value: 'outer' },
              ]}
              value={ring.surface}
            />
          </div>
          <RingSize id={id + 'size'} isInch={isInch} onChange={patchRing} ring={ring} />
          {field('inner', t.ring_inner, ring.innerDiameter, (innerDiameter) =>
            patchRing({ innerDiameter, preset: null }),
          )}
          {field('width', t.ring_width, ring.width, (width) => patchRing({ width }))}
          {field('thickness', t.ring_thickness, ring.thickness, (thickness) => patchRing({ thickness }))}
          {field('diameter', t.ring_outer, diameter, (outer) =>
            patchRing({ thickness: (outer - ring.innerDiameter) / 2 }),
          )}
          <div className={styles.perimeter}>
            <span>{inner ? t.ring_inner_perimeter : t.ring_perimeter}</span>
            <output id={id + 'perimeter'}>{format(Math.PI * (inner ? ring.innerDiameter : diameter))}</output>
          </div>
          {inner ? (
            <>
              <div className={styles.line} id={id + 'entry'}>
                <span className={styles.entry}>
                  {t.ring_entry}
                  <svg aria-hidden="true" fill="none" height="30" viewBox="-18 -15 36 30" width="36">
                    <path d="M-18 0H18" opacity="0.4" stroke="currentColor" strokeDasharray="2 2" />
                    <g transform={'rotate(' + -signedTilt(ring) + ')'}>
                      <path d="M-14 0H14" stroke="currentColor" />
                      <path d="M-4 -9H4V-6H-4ZM-4 6H4V9H-4Z" fill="currentColor" />
                      <circle cx={ring.entry === 'right' ? 14 : -14} cy="0" fill="var(--bs-action)" r="2.2" />
                    </g>
                  </svg>
                </span>
                <Segmented
                  aria-label={t.ring_entry}
                  onChange={(entry: Ring['entry']) => patchRing({ entry })}
                  options={[
                    { label: t.ring_left, value: 'left' },
                    { label: t.ring_right, value: 'right' },
                  ]}
                  value={ring.entry}
                />
              </div>
              <div className={styles.line}>
                <label htmlFor={id + 'tilt'}>{t.ring_tilt}</label>
                <UnitInput
                  data-testid="rotary-tilt"
                  displayFractionDigits={1}
                  id={id + 'tilt'}
                  isInch={false}
                  max={89}
                  min={0}
                  onChange={(tilt) => {
                    if (tilt !== null) patchRing({ tilt });
                  }}
                  onOutOfRange={() => setInvalid(true)}
                  outOfRange="reject"
                  precision={1}
                  step={1}
                  suffix="°"
                  value={ring.tilt}
                />
              </div>
              <div className={styles.guidance} role="status">
                <div className={styles.perimeter}>
                  <span>
                    {width ? t.ring_min : t.ring_full_min} {setup.minimum.toFixed(1)}°
                  </span>
                  {width > 0 && (
                    <span>
                      {t.ring_focus} {format(setup.heightChange)}
                    </span>
                  )}
                </div>
                <div className={styles.hint}>{t.ring_inner_note}</div>
              </div>
            </>
          ) : (
            <div className={styles.hint}>{t.ring_note}</div>
          )}
        </>
      ) : (
        <>
          {field(
            'diameter',
            shape === 'cone' ? t.left : shape === 'sphere' ? t.sphere_diameter : labels.object_diameter,
            diameter,
            changeDiameter,
          )}
          {shape === 'cone'
            ? field('right', t.right, right, (rightDiameter) => patch({ rightDiameter }))
            : field('circumference', labels.circumference, Math.PI * diameter, (v) => changeDiameter(v / Math.PI))}
        </>
      )}
      {chuck && shape !== 'sphere' && shape !== 'ring' && (
        <>
          {field(
            'length',
            t.length,
            length,
            (length) => patch({ length }),
            shape === 'cylinder' && !object.length && !width,
          )}
          {shape === 'cylinder' && object.length !== null && (
            <button className={styles.auto} onClick={() => patch({ length: null })} type="button">
              {t.length} · {t.auto}
            </button>
          )}
        </>
      )}
      {chuck &&
        field('offset', t.offset, offsetX, (offsetX) => onChange({ ...value, object: withOffset(object, offsetX) }))}
      {invalid && (
        <div className={styles.alert} role="alert">
          {t.invalid}
        </div>
      )}
      {(shape === 'cone' || sphere) && (
        <>
          <div className={styles.line}>
            <label htmlFor={id + 'warp'}>{sphere ? t.sphere_warp : t.auto_warp}</label>
            <Switch
              checked={sphere ? object.sphereWarp : object.autoWarp}
              data-testid="rotary-warp"
              id={id + 'warp'}
              onChange={(on) => patch(sphere ? { sphereWarp: on } : { autoWarp: on })}
              size="small"
            />
          </div>
          <div className={styles.hint}>{sphere ? t.sphere_warp_hint : t.warp_hint}</div>
        </>
      )}
      {!chuck && <div className={styles.hint}>{t.roller_hint}</div>}
    </div>
  );
}
