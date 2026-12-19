import React, { useState } from 'react';

import { Segmented, Switch } from 'antd';

import { useStorageStore } from '@core/app/stores/storageStore';
import {
  type Dimensions,
  levelAngle,
  MAX_CONE_TILT,
  project,
  projectionScale,
  type RotaryObject,
  withOffset,
} from '@core/app/svgedit/rotary/geometry';
import { defaultRing, innerSetup, type Ring, validRing } from '@core/app/svgedit/rotary/ring';
import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';

import styles from './index.module.scss';
import RingHelp from './RingHelp';
import RingSize from './RingSize';
import TiltControl from './TiltControl';

interface RotaryObjectFieldsProps {
  chuck: boolean;
  onChange: (next: Dimensions) => void;
  onTiltPreview?: (angle: null | number) => void;
  value: Dimensions;
  width?: number;
}

const ringFields = {
  circumference: null,
  diameter: 'outer',
  inner: 'inner',
  length: null,
  offset: 'offset',
  right: null,
  thickness: 'thickness',
  width: 'width',
} as const;

const profiles = {
  cone: 'M7 3L29 8C34 8 34 20 29 20L7 25C1 25 1 3 7 3ZM7 3C14 3 14 25 7 25',
  cylinder: 'M7 5H29C35 5 35 23 29 23H7C1 23 1 5 7 5ZM7 5C13 5 13 23 7 23',
  ring: 'M4 11a14 7 0 1 0 28 0a14 7 0 1 0 -28 0M4 11v6a14 7 0 0 0 28 0v-6M8 11a10 4 0 1 0 20 0a10 4 0 1 0 -20 0',
  sphere: 'M7 14a11 11 0 1 0 22 0a11 11 0 1 0 -22 0M18 3C11 3 11 25 18 25C25 25 25 3 18 3',
};

export default function RotaryObjectFields({
  chuck,
  onChange,
  onTiltPreview,
  value,
  width = 0,
}: RotaryObjectFieldsProps) {
  const { rotary_object: t, rotary_settings: labels } = useI18n();
  const isInch = useStorageStore((state) => state.isInch);
  const [invalid, setInvalid] = useState(false);
  const id = width ? 'preview-rotary-' : 'document-rotary-';
  const [draft, setDraft] = useState<null | number>(null);
  const { object } = value;
  const projection = project(value, chuck, width);
  const { diameter, length, offsetX, right, shape } = projection;
  const level = levelAngle(projection);
  const sphere = shape === 'sphere';
  const patch = (changes: Partial<RotaryObject>) => onChange({ ...value, object: { ...object, ...changes } });
  const currentRing = object.ring ?? defaultRing;
  const ring = draft !== null ? { ...currentRing, tilt: draft } : currentRing;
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
  const field = (key: keyof typeof ringFields, label: string, n: number, apply: (n: number) => void, auto = false) => {
    const scale = key === 'circumference' ? Math.PI : 1;
    const topic = shape === 'ring' && ringFields[key];

    return (
      <div className={styles.line}>
        {topic ? (
          <RingHelp htmlFor={id + key} ring={ring} title={label} topic={topic} />
        ) : (
          <label htmlFor={id + key}>{label}</label>
        )}
        <UnitInput
          allowExpression
          aria-describedby={key === 'offset' ? id + 'offset-note' : undefined}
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
    <div className={styles.fields} data-shape={shape === 'cone' || shape === 'ring' ? shape : undefined}>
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
                    ? { rightDiameter: Math.max(0.01, (chuck ? value.diameter : object.rollerDiameter) * 0.75) }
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
            <RingHelp ring={ring} title={t.ring_surface} topic="surface" />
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
            // UnitInput has already checked the lower bound. Subtracting
            // the diameters can put an exact 0.01 mm wall just below it.
            patchRing({ thickness: Math.max(0.01, (outer - ring.innerDiameter) / 2) }),
          )}
          <div className={styles.perimeter}>
            <RingHelp ring={ring} title={inner ? t.ring_inner_perimeter : t.ring_perimeter} topic="perimeter" />
            <output id={id + 'perimeter'}>{format(Math.PI * (inner ? ring.innerDiameter : diameter))}</output>
          </div>
          {inner ? (
            <>
              <div className={styles.line} id={id + 'entry'}>
                <RingHelp ring={ring} title={t.ring_entry} topic="entry" />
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
              <TiltControl
                entry={ring.entry}
                id={id + 'tilt'}
                label={t.ring_tilt}
                onChange={(tilt) => patchRing({ tilt })}
                onInvalid={() => setInvalid(true)}
                onPreview={onTiltPreview ?? setDraft}
                value={ring.tilt}
              >
                <RingHelp htmlFor={id + 'tilt'} ring={ring} title={t.ring_tilt} topic="tilt" />
              </TiltControl>
              <div className={styles.line}>
                <RingHelp htmlFor={id + 'ring-warp'} ring={ring} title={t.ring_warp} topic="warp" />
                <Switch
                  checked={ring.warp !== false}
                  data-testid="rotary-ring-warp"
                  id={id + 'ring-warp'}
                  onChange={(warp) => patchRing({ warp })}
                  size="small"
                />
              </div>
              <div className={styles.guidance} role="status">
                <div className={styles.perimeter}>
                  <RingHelp ring={ring} title={width ? t.ring_min : t.ring_full_min} topic="minimum" />
                  <output>{setup.minimum.toFixed(1)}°</output>
                </div>
                {width > 0 && (
                  <div className={styles.perimeter}>
                    <RingHelp ring={ring} title={t.ring_focus} topic="focus" />
                    <output>{format(setup.heightChange)}</output>
                  </div>
                )}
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
      {shape === 'cone' && (
        <>
          <TiltControl
            id={id + 'cone-tilt'}
            label={t.ring_tilt}
            onChange={(coneTilt) => {
              setInvalid(false);
              patch({ coneTilt });
            }}
            onInvalid={() => setInvalid(true)}
            onPreview={onTiltPreview ?? setDraft}
            value={draft ?? projection.coneTilt ?? 0}
          >
            <label htmlFor={id + 'cone-tilt'}>{t.ring_tilt}</label>
          </TiltControl>
          <button
            className={styles.level}
            disabled={Math.abs(level) > MAX_CONE_TILT}
            id={id + 'level'}
            onClick={() => {
              setInvalid(false);
              patch({ coneTilt: level });
            }}
            type="button"
          >
            {t.level}
            <strong>
              {level > 0 ? '+' : ''}
              {level.toFixed(1)}°
            </strong>
          </button>
          <div className={styles.hint}>{t.cone_hint}</div>
          {projectionScale(projection) <= 1e-6 && (
            <div className={styles.alert} role="alert">
              {t.cone_invalid}
            </div>
          )}
        </>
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
      {chuck && (
        <>
          {field('offset', t.offset, offsetX, (offsetX) => onChange({ ...value, object: withOffset(object, offsetX) }))}
          <div className={styles.hint} id={id + 'offset-note'}>
            {t.offset_hint}
          </div>
        </>
      )}
      {invalid && (
        <div className={styles.alert} role="alert">
          {t.invalid}
        </div>
      )}
      {!chuck && <div className={styles.hint}>{t.roller_hint}</div>}
    </div>
  );
}
