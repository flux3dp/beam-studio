import React, { useMemo, useRef } from 'react';

import { LeftOutlined, RightOutlined, SlidersOutlined, StopOutlined } from '@ant-design/icons';
import { Checkbox, InputNumber } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import { plateMotif, plateStrip, rimMotif } from '../builders/flourishes';
import { compound, withPaperProject } from '../builders/geometry';
import { coasterOutline, makeFrame, stripWidth, trimLayout } from '../builders/ornaments';
import type { CoasterShape, Dimensions, Flourish, FrameStyle, Ornament, TrimSettings } from '../types';

import Choices from './Choices';
import styles from './Frames.module.scss';

interface FramesProps {
  coaster?: CoasterShape;
  dimensions: Dimensions | null;
  editing: boolean;
  holes?: boolean;
  onChange: (value: Ornament) => void;
  onToggle: () => void;
  textInk?: string;
  value: Ornament;
}

// Reuse the cut perimeter for each swatch so curves, corners and scallops agree.
const previews = new Map<CoasterShape, string>();

export function OutlineIcon({ shape, trim }: { shape: CoasterShape; trim?: FrameStyle }) {
  let d = previews.get(shape);

  if (!d) {
    d = withPaperProject(() => coasterOutline(shape, 100).pathData);
    previews.set(shape, d);
  }

  return (
    <svg fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth={trim ? 5 : 6} viewBox="-8 -8 116 116">
      {trim === 'corner' ? (
        <path d="M0 30V12L12 0H36M64 0H88L100 12V30M0 70V88L12 100H36M64 100H88L100 88V70" />
      ) : (
        <path d={d} strokeDasharray={trim === 'bead' ? '0.1 14' : undefined} strokeLinecap="round" />
      )}
      {trim === 'double' && <path d={d} strokeLinecap="round" transform="translate(12 12) scale(.76)" />}
    </svg>
  );
}

const samples = new Map<string, string>();
const collection: Flourish[] = ['laurel', 'fleur', 'deco', 'spark', 'wave', 'alpine'];

function Sample({ accent, beaded = false, coaster }: { accent: Flourish; beaded?: boolean; coaster?: CoasterShape }) {
  const key = accent + (coaster ?? '') + (beaded ? 'bead' : '');
  let path = samples.get(key);

  if (!path) {
    path = withPaperProject(() => {
      if (!coaster) return plateStrip(accent, 450, 60, false, beaded).pathData;

      const layout = trimLayout({ frame: beaded ? 'bead' : undefined, trim: { accent, depth: 6 } }, 600, 600, coaster);

      const edge = (inset: number) => coasterOutline(coaster, 600, inset);

      return makeFrame(layout, edge, 600, 600, coaster).at(-1) ?? '';
    });
    samples.set(key, path);
  }

  return (
    <svg aria-hidden fill="currentColor" viewBox={coaster ? '-15 -15 630 630' : '-240 -36 480 72'}>
      {coaster && (
        <path
          d={previews.get(coaster)}
          fill="none"
          opacity=".45"
          stroke="currentColor"
          strokeWidth="1.5"
          transform="scale(6)"
        />
      )}
      <path d={path} stroke={coaster ? 'currentColor' : 'none'} strokeWidth="2" />
    </svg>
  );
}

// A complete contour would be only a few pixels high on compact screens.
// Show one engraved repeat at a useful size, without the plate's leader lines.
function RimDetail({ accent }: { accent: Flourish }) {
  const portrait = accent === 'alpine' || accent === 'fleur';
  const path = useMemo(
    () => withPaperProject(() => (portrait ? plateMotif(accent, false) : rimMotif(accent, false))),
    [accent, portrait],
  );

  return (
    <svg aria-hidden fill="currentColor" viewBox={portrait ? '-175 -36 350 72' : '-90 -36 180 72'}>
      <path d={path} />
    </svg>
  );
}

interface AdjustProps {
  disabled?: boolean;
  id: string;
  label: string;
  max: number;
  min: number;
  onChange: (value: number) => void;
  value: number;
}

function Adjust({ disabled, id, label, max, min, onChange, value }: AdjustProps) {
  return (
    <div className={styles.adjust}>
      <label htmlFor={id}>{label}</label>
      <input
        aria-label={label}
        aria-valuetext={`${value} mm`}
        className={styles.range}
        disabled={disabled}
        max={max}
        min={min}
        onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
        step={0.1}
        type="range"
        value={value}
      />
      <InputNumber
        controls={false}
        disabled={disabled}
        id={id}
        max={max}
        min={min}
        onChange={(v) => {
          if (v !== null) onChange(v);
        }}
        precision={1}
        step={0.1}
        suffix="mm"
        value={value}
      />
    </div>
  );
}

export default function Frames({
  coaster,
  dimensions,
  editing,
  holes,
  onChange,
  onToggle,
  textInk,
  value,
}: FramesProps) {
  const {
    global,
    my_assets,
    recipe_generator: {
      coaster: { none },
      details,
    },
  } = useI18n();
  const t = details.trim;
  const controls = useRef<HTMLDivElement>(null);
  const { heightMm, widthMm } = dimensions ?? { heightMm: 40, widthMm: 90 };
  const layout = trimLayout(value, widthMm * 10, heightMm * 10, coaster, holes);
  const { accent, depth, depthMax, hasRule, inset, insetMax, pitch, rule, weight } = layout;
  const inkWidth = useMemo(
    () => (textInk && editing && !coaster ? withPaperProject(() => compound(textInk).bounds.width) : widthMm * 10),
    [coaster, editing, textInk, widthMm],
  );
  const stripMm = Number((stripWidth(layout, widthMm * 10, inkWidth) / 10).toFixed(1));
  const change = (patch: TrimSettings, frame: FrameStyle | undefined = rule) => {
    const trim = { ...value.trim, accent, ...patch };

    onChange({
      frame: frame === 'none' ? undefined : frame,
      trim: trim.accent || (frame && frame !== 'none') ? trim : undefined,
    });
  };
  const ruleLabel = rule && rule !== 'none' ? details[rule] : undefined;

  if (!editing) {
    return (
      <button className={styles.open} id="recipe-edit-trim" onClick={onToggle} type="button">
        <span>{details.frame}</span>
        {accent ? (
          <Sample accent={accent} beaded={rule === 'bead' && accent === 'spark'} coaster={coaster} />
        ) : hasRule ? (
          <OutlineIcon shape={coaster ?? 'rounded-square'} trim={rule} />
        ) : (
          <span aria-hidden className={styles.example}>
            <Sample accent="laurel" coaster={coaster} />
            <Sample accent="deco" coaster={coaster} />
          </span>
        )}
        <span>{[ruleLabel, accent && t[accent]].filter(Boolean).join(' · ') || none}</span>
        <RightOutlined aria-hidden />
      </button>
    );
  }

  return (
    <section aria-label={details.frame} className={styles.panel}>
      <div className={styles.header}>
        <button id="recipe-trim-back" onClick={onToggle} type="button">
          <LeftOutlined aria-hidden />
          {global.back}
        </button>
        <strong>{details.frame}</strong>
        {(hasRule || accent) && (
          <button
            aria-label={t.adjust}
            className={styles.jump}
            onClick={() => {
              controls.current?.scrollIntoView({ block: 'start' });
              controls.current?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus({ preventScroll: true });
            }}
            title={t.adjust}
            type="button"
          >
            <SlidersOutlined aria-hidden />
            <span>{[ruleLabel, accent && t[accent]].filter(Boolean).join(' · ') || t.adjust}</span>
          </button>
        )}
        <button
          disabled={!hasRule && !accent}
          onClick={() => onChange({ frame: undefined, trim: undefined })}
          type="button"
        >
          {t.reset}
        </button>
      </div>
      <Choices<FrameStyle>
        id="recipe-frame"
        label={t.border}
        onChange={(frame) => change({}, frame)}
        options={(['none', 'line', 'double', 'bead', 'corner'] as const)
          .filter((frame) => !coaster || frame !== 'corner')
          .map((frame) => ({
            icon:
              frame === 'none' ? (
                <StopOutlined />
              ) : coaster ? (
                <OutlineIcon shape={coaster} trim={frame} />
              ) : (
                <svg fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" viewBox="0 0 32 32">
                  {frame === 'corner' ? (
                    <path d="M2 13V9L5 6H12M20 6H27L30 9V13M2 19V23L5 26H12M20 26H27L30 23V19" />
                  ) : (
                    <rect
                      height="20"
                      rx="2"
                      strokeDasharray={frame === 'bead' ? '0.1 4' : undefined}
                      width="28"
                      x="2"
                      y="6"
                    />
                  )}
                  {frame === 'double' && <rect height="13" rx="1" strokeWidth="1" width="21" x="5.5" y="9.5" />}
                </svg>
              ),
            label: frame === 'none' ? none : details[frame],
            value: frame,
          }))}
        value={rule ?? 'none'}
      />
      <div
        aria-label={t.accent}
        className={classNames(styles.gallery, { [styles.round]: coaster })}
        id="recipe-accent"
        role="radiogroup"
      >
        <div className={styles.heading}>
          <span>
            {t.accent} <small>({collection.length})</small>
          </span>
          <label>
            <input
              checked={!accent}
              name="recipe-accent"
              onChange={() => change({ accent: undefined })}
              type="radio"
              value="none"
            />
            {accent ? sprintf(my_assets.remove_named, t.accent) : none}
          </label>
        </div>
        {collection.map((style) => (
          <label className={styles.sample} key={style}>
            <input
              checked={accent === style}
              name="recipe-accent"
              onChange={() => change({ accent: style, bodyWidth: undefined })}
              type="radio"
              value={style}
            />
            <Sample accent={style} beaded={rule === 'bead' && style === 'spark'} coaster={coaster} />
            {coaster && (
              <span aria-hidden className={styles.detail}>
                <RimDetail accent={style} />
              </span>
            )}
            <span>{t[style]}</span>
          </label>
        ))}
      </div>
      {(accent || hasRule) && (
        <div className={styles.controls} ref={controls}>
          {accent && !coaster && (
            <div className={styles.placement}>
              {t.position}
              <div aria-label={t.position} role="radiogroup">
                {(['top', 'bottom', 'both'] as const).map((position) => (
                  <label key={position}>
                    <input
                      checked={(value.trim?.position ?? 'both') === position}
                      name="recipe-position"
                      onChange={() => change({ position })}
                      type="radio"
                      value={position}
                    />
                    {t[position]}
                  </label>
                ))}
              </div>
            </div>
          )}
          {accent && coaster && (
            <div className={styles.placement}>
              {t.pattern}
              <div aria-label={t.pattern} role="radiogroup">
                {(['sparse', 'full'] as const).map((option) => (
                  <label key={option}>
                    <input
                      checked={Boolean(value.trim?.sparse) === (option === 'sparse')}
                      name="rim-pattern"
                      onChange={() => change({ sparse: option === 'sparse' })}
                      type="radio"
                      value={option}
                    />
                    {accent === 'alpine' ? (option === 'sparse' ? t.peaks : t.forest) : t[option]}
                  </label>
                ))}
              </div>
            </div>
          )}
          {accent && (
            <Adjust
              id="trim-depth"
              label={t.depth}
              max={depthMax / 10}
              min={2.5}
              onChange={(depth) => change({ depth })}
              value={depth / 10}
            />
          )}
          {accent && !coaster && (
            <>
              <div className={styles.linkage}>
                <Checkbox
                  checked={!layout.hideLines}
                  id="trim-lines"
                  onChange={(e) => change({ hideLines: !e.target.checked })}
                >
                  {t.lines}
                </Checkbox>
                <Checkbox
                  checked={!layout.hideLines && layout.span === undefined}
                  disabled={layout.hideLines}
                  id="trim-auto"
                  onChange={(e) => change({ span: e.target.checked ? undefined : stripMm })}
                >
                  {t.auto}
                </Checkbox>
              </div>
              {layout.hideLines ? (
                <Adjust
                  id="trim-body-width"
                  label={t.width}
                  max={layout.bodyMax / 10}
                  min={layout.bodyMin / 10}
                  onChange={(bodyWidth) => change({ bodyWidth })}
                  value={layout.bodyWidth / 10}
                />
              ) : (
                <Adjust
                  disabled={layout.span === undefined}
                  id="trim-width"
                  label={t.width}
                  max={layout.spanMax / 10}
                  min={layout.spanMin / 10}
                  onChange={(span) => change({ span })}
                  value={stripMm}
                />
              )}
            </>
          )}
          {accent && !coaster && hasRule && (
            <Adjust
              id="trim-gap"
              label={t.gap}
              max={layout.gapMax / 10}
              min={0.8}
              onChange={(gap) => change({ gap })}
              value={layout.gap / 10}
            />
          )}
          <Adjust
            id="trim-inset"
            label={t.inset}
            max={insetMax / 10}
            min={1.2}
            onChange={(inset) => change({ inset })}
            value={inset / 10}
          />
          {hasRule &&
            (rule === 'bead' ? (
              <>
                <Adjust
                  id="trim-diameter"
                  label={t.diameter}
                  max={1.5}
                  min={0.7}
                  onChange={(diameter) => change({ diameter })}
                  value={value.trim?.diameter ?? 1.1}
                />
                <Adjust
                  id="trim-pitch"
                  label={t.pitch}
                  max={8}
                  min={2.4}
                  onChange={(pitch) => change({ pitch })}
                  value={pitch / 10}
                />
              </>
            ) : (
              <Adjust
                id="trim-weight"
                label={t.weight}
                max={0.7}
                min={0.4}
                onChange={(weight) => change({ weight })}
                value={weight / 10}
              />
            ))}
        </div>
      )}
    </section>
  );
}
