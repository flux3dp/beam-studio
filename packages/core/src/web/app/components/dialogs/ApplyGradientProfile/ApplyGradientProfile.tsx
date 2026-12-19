import React, { useEffect, useMemo, useRef, useState } from 'react';

import { ClockCircleOutlined, SlidersOutlined } from '@ant-design/icons';
import { Button, Checkbox, Select, Spin } from 'antd';
import { sprintf } from 'sprintf-js';

import GeneratorDialog, { GeneratorWorkspace } from '@core/app/components/Generators/GeneratorDialog';
import GeneratorFooter from '@core/app/components/Generators/GeneratorFooter';
import type { Prepared } from '@core/helpers/gradient-calibration/bitmap';
import { applyMapping, prepareBitmap } from '@core/helpers/gradient-calibration/bitmap';
import { loadProfiles } from '@core/helpers/gradient-calibration/library';
import type { Mapping, View } from '@core/helpers/gradient-calibration/mapping';
import { compileMapping, paintPreview } from '@core/helpers/gradient-calibration/mapping';
import { limits, validSetting } from '@core/helpers/gradient-calibration/model';

import styles from './Apply.module.scss';
import { labels } from './copy';

function Preview({ map, pass, prepared, view }: { map: Mapping; pass?: number; prepared: Prepared; view: View }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { height, width } = prepared.preview;

  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    const pixels = ctx.createImageData(width, height);

    paintPreview(pixels, prepared.source, map, view, pass);
    ctx.putImageData(pixels, 0, 0);
  }, [height, map, pass, prepared.source, view, width]);

  return (
    <figure>
      <figcaption>
        {labels()[view]}
        {pass !== undefined && ' · ' + sprintf(labels().pass, pass + 1)}
      </figcaption>
      <div className={styles.surface}>
        <canvas aria-label={labels()[view]} data-testid={'gradient-' + view} height={height} ref={ref} width={width} />
      </div>
    </figure>
  );
}

const readLibrary = () => {
  try {
    return loadProfiles();
  } catch {
    return null;
  }
};

export default function ApplyGradientProfile({ elem, onClose }: { elem: SVGElement; onClose: () => void }) {
  const t = labels();
  const [profiles] = useState(readLibrary);
  const [id, setId] = useState(profiles?.[0]?.id);
  const [selected, setSelected] = useState<number[]>([0]);
  const [pass, setPass] = useState(-1);
  const [prepared, setPrepared] = useState<Prepared>();
  const [error, setError] = useState('');
  const [step, setStep] = useState<number>();
  const job = useRef<AbortController | null>(null);
  const busy = step !== undefined;
  const profile = profiles?.find((item) => item.id === id);
  const map = useMemo(
    () => (profile && selected.length ? compileMapping(profile, selected) : null),
    [profile, selected],
  );

  useEffect(() => {
    const controller = new AbortController();

    if (profiles?.length) {
      void prepareBitmap(elem, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setPrepared(result);
        })
        .catch((e: unknown) => {
          const message = e instanceof Error ? e.message : '';

          if (!controller.signal.aborted) {
            setError(message === 'large' ? t.large : message === 'stale' ? t.stale : t.image);
          }
        });
    }

    return () => {
      controller.abort();
      job.current?.abort();
    };
  }, [elem, profiles, t]);

  const close = () => {
    job.current?.abort();
    onClose();
  };
  const apply = async () => {
    if (!prepared || !profile || !map || job.current) return;

    const controller = new AbortController();

    job.current = controller;
    setStep(0);
    try {
      await applyMapping(prepared, profile, map, setStep, controller.signal);

      if (!controller.signal.aborted) onClose();
    } catch (e) {
      if (!controller.signal.aborted) {
        const message = e instanceof Error ? e.message : '';

        setError(message === 'stale' ? t.stale : message === 'empty' ? t.blank : t.error);
        setStep(undefined);
      }
    } finally {
      job.current = null;
    }
  };

  const changeLayers = (indices: number[]) => {
    setSelected(indices);
    setPass(-1);

    if (error === t.blank) setError('');
  };

  const incompatible =
    profile && (!limits().supported || selected.some((index) => !validSetting(profile.chart.settings[index])));
  const preview = (
    <section className={styles.preview}>
      {!profiles ? (
        <p role="alert">{t.storage}</p>
      ) : !profile ? (
        <div className={styles.empty}>
          <SlidersOutlined />
          <strong>{t.empty}</strong>
          <span>{t.need}</span>
          <Button
            onClick={async () => {
              const { showGradientCalibrationGenerator } = await import(
                '@core/app/components/Generators/GradientCalibration'
              );

              close();
              showGradientCalibrationGenerator();
            }}
            type="primary"
          >
            {t.add}
          </Button>
        </div>
      ) : !prepared ? (
        error ? (
          <p role="alert">{error}</p>
        ) : (
          <div role="status">
            <Spin /> {t.loading}
          </div>
        )
      ) : map ? (
        <>
          <div className={styles.gallery}>
            {(['original', 'mapped', 'before', 'after'] as const).map((view) => (
              <Preview
                key={view}
                map={map}
                pass={view === 'mapped' && pass >= 0 ? pass : undefined}
                prepared={prepared}
                view={view}
              />
            ))}
          </div>
          <div className={styles.legend}>
            <span>{sprintf(t.compare, selected[0] + 1)}</span>
            {selected.length > 1 && (
              <span className={styles.warning} role="status">
                <ClockCircleOutlined /> {sprintf(t.time, selected.length, selected.length)}
              </span>
            )}
          </div>
        </>
      ) : (
        <span role="status">{t.none}</span>
      )}
    </section>
  );

  return (
    <GeneratorDialog
      footer={
        <GeneratorFooter
          reset={
            prepared ? (
              error || incompatible ? (
                <span className={styles.warning} role="alert">
                  {error || t.invalid}
                </span>
              ) : (
                <span className={styles.hint}>{t.undo}</span>
              )
            ) : undefined
          }
        >
          <Button onClick={close}>{t.cancel}</Button>
          {profile && (
            <Button
              aria-live="polite"
              data-testid="gradient-commit"
              disabled={!prepared || !map || !!incompatible || !!error}
              loading={busy}
              onClick={apply}
              type="primary"
            >
              {busy ? sprintf(t.processing, Math.min(step + 1, selected.length), selected.length) : t.apply}
            </Button>
          )}
        </GeneratorFooter>
      }
      large
      maskClosable={false}
      onCancel={close}
      open
      recenterOnResize
      title={t.action}
    >
      {profile && profiles ? (
        <GeneratorWorkspace preview={preview}>
          <div className={styles.settings} data-testid="gradient-apply">
            <label htmlFor="gradient-profile">{t.material}</label>
            <Select
              data-testid="gradient-profile-select"
              disabled={busy}
              id="gradient-profile"
              onChange={(next) => {
                setId(next);
                changeLayers([0]);
              }}
              optionRender={(option) => <span className={styles.option}>{option.label}</span>}
              options={profiles.map((p) => ({ label: p.name, value: p.id }))}
              value={id}
              virtual={false}
            />
            <div className={styles.info}>
              <span className={styles.hint}>{profile.chart.material}</span>
              {profile.source === 'demo' && <span className={styles.warning}>{t.demo}</span>}
            </div>
            <div className={styles.heading}>
              <strong id="gradient-layers">{t.layers}</strong>
              <div className={styles.hint}>{t.guidance}</div>
            </div>
            <div aria-labelledby="gradient-layers" className={styles.choices} role="group">
              {profile.chart.settings.map(({ power, speed }, index) => {
                const checked = selected.includes(index);

                return (
                  <Checkbox
                    checked={checked}
                    className={styles.choice}
                    data-testid={'gradient-pass-' + index}
                    disabled={busy}
                    key={index}
                    onChange={() => {
                      changeLayers(
                        checked ? selected.filter((i) => i !== index) : [...selected, index].sort((a, b) => a - b),
                      );
                    }}
                  >
                    <span className={styles.row}>
                      <span className={styles.badge}>{index + 1}</span>
                      <span>
                        {power}% · {speed} mm/s
                        <span className={styles.hint}>
                          {t.range} 0–{(profile.rows[index].contrast * 100).toFixed(1)}%
                        </span>
                      </span>
                    </span>
                  </Checkbox>
                );
              })}
            </div>
            {map && selected.length > 1 && (
              <div className={styles.filter}>
                <label htmlFor="gradient-output">{t.preview}</label>
                <Select
                  disabled={busy}
                  id="gradient-output"
                  onChange={setPass}
                  options={[
                    { label: t.all, value: -1 },
                    ...map.passes.map(({ end, index, start }) => ({
                      label: sprintf(t.pass, index + 1) + ' · ' + start + '–' + end,
                      value: index,
                    })),
                  ]}
                  value={pass}
                />
              </div>
            )}
          </div>
        </GeneratorWorkspace>
      ) : (
        preview
      )}
    </GeneratorDialog>
  );
}
