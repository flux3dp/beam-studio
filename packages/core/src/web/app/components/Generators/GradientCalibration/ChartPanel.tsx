import React, { useMemo } from 'react';

import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Input } from 'antd';

import { renderChart } from '@core/helpers/gradient-calibration/chart';
import type { Chart, Setting } from '@core/helpers/gradient-calibration/model';
import { chartSize, limits } from '@core/helpers/gradient-calibration/model';

import { PreviewHeading } from '../GeneratorDialog';
import GeneratorField from '../GeneratorField';

import { messages } from './copy';
import styles from './Gradient.module.scss';

export function Artwork({ canvas }: { canvas: HTMLCanvasElement }) {
  return (
    <div
      className={styles.artwork}
      ref={(node) => {
        if (node) node.replaceChildren(canvas);
      }}
    />
  );
}

const dimensions = (chart: Chart) => {
  const { height, width } = chartSize(chart);

  return `${width} × ${height} mm`;
};

export function ChartPreview({ chart }: { chart: Chart }) {
  const t = messages();
  // The preview's raster depends only on the patch arrangement. Keep physical dimensions separate.
  const { columns, settings } = chart;
  const { height, width } = limits();
  const canvas = useMemo(() => renderChart({ columns, material: '', settings, size: 1 }), [columns, settings]);

  return (
    <section className={styles.preview}>
      <PreviewHeading>
        {Number.isFinite(chart.size) && chart.size > 0 ? dimensions(chart) : '—'} · {t.area} {width} × {height} mm
      </PreviewHeading>
      <Artwork canvas={canvas} />
      <div className={styles.legend}>
        <span>0</span>
        <div className={styles.ramp} />
        <span>255</span>
        {t.steps}
      </div>
    </section>
  );
}

interface ChartPanelProps {
  chart: Chart;
  onChange: (chart: Chart) => void;
}

export default function ChartPanel({ chart, onChange }: ChartPanelProps) {
  const t = messages();
  const { maxSpeed, minSpeed } = limits();
  const update = (patch: Partial<Chart>) => onChange({ ...chart, ...patch });
  const add = () => {
    const power = [50, 40, 30, 20, 10].find((value) => chart.settings.every((s) => s.power !== value))!;

    update({ settings: [...chart.settings, { power, speed: chart.settings[0].speed }] });
  };
  const number = (index: number, key: keyof Setting, label: string, min: number, max: number) => (
    <input
      aria-label={`${label} ${index + 1}`}
      id={`gradient-${key}-${index}`}
      max={max}
      min={min}
      onChange={(e) =>
        update({ settings: chart.settings.map((s, i) => (i === index ? { ...s, [key]: e.target.valueAsNumber } : s)) })
      }
      step="any"
      type="number"
      value={Number.isFinite(chart.settings[index][key]) ? chart.settings[index][key] : ''}
    />
  );

  return (
    <>
      <GeneratorField
        hint={!chart.material.trim() ? t.invalidMaterial : undefined}
        id="gradient-material"
        label={t.material}
      >
        {(props) => (
          <Input
            {...props}
            maxLength={64}
            onChange={(e) => update({ material: e.target.value })}
            placeholder={t.example}
            required
            value={chart.material}
          />
        )}
      </GeneratorField>
      <div className={styles.fields}>
        <GeneratorField id="gradient-size" label={t.size}>
          {(props) => (
            <input
              {...props}
              max={10}
              min={2}
              onChange={(e) => update({ size: e.target.valueAsNumber })}
              step={0.5}
              type="number"
              value={Number.isFinite(chart.size) ? chart.size : ''}
            />
          )}
        </GeneratorField>
        <GeneratorField id="gradient-columns" label={t.columns}>
          {(props) => (
            <select {...props} onChange={(e) => update({ columns: Number(e.target.value) })} value={chart.columns}>
              {[16, 32, 64, 256].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          )}
        </GeneratorField>
      </div>
      <div className={styles.section}>
        {t.settings}
        <span className={styles.hint}>{chart.settings.length} / 4</span>
      </div>
      <div className={styles.settings}>
        <span />
        <span>{t.power}</span>
        <span>{t.speed}</span>
        <span />
        {chart.settings.map((_, i) => (
          <React.Fragment key={i}>
            <strong className={styles.badge}>{i + 1}</strong>
            {number(i, 'power', t.power, 1, 100)}
            {number(i, 'speed', t.speed, minSpeed, maxSpeed)}
            <Button
              aria-label={`${t.remove} ${i + 1}`}
              disabled={chart.settings.length === 1}
              icon={<DeleteOutlined />}
              id={`gradient-remove-${i}`}
              onClick={() => update({ settings: chart.settings.filter((_, j) => i !== j) })}
              type="text"
            />
          </React.Fragment>
        ))}
      </div>
      <Button
        disabled={chart.settings.length >= 4}
        icon={<PlusOutlined />}
        id="gradient-add"
        onClick={add}
        type="dashed"
      >
        {t.add}
      </Button>
      <div className={styles.hint}>{t.caution}</div>
    </>
  );
}
