import React, { useEffect, useRef, useState } from 'react';

import { CameraOutlined, ExperimentOutlined, FileImageOutlined, UploadOutlined } from '@ant-design/icons';
import { Button, Checkbox, Input, Spin, Tag } from 'antd';

import { saveProfile } from '@core/helpers/gradient-calibration/library';
import type { Chart, Profile, Source } from '@core/helpers/gradient-calibration/model';
import { analyzeGradient } from '@core/helpers/swiftray-gradient';

import GeneratorField from '../GeneratorField';

import { Artwork } from './ChartPanel';
import { libraryError, messages } from './copy';
import Curves, { Settings } from './Curves';
import styles from './Gradient.module.scss';
import { hasPreview, readPhoto } from './photo';

interface Analysis {
  canvas: HTMLCanvasElement;
  rows: Profile['rows'];
  source: Source;
}

export function useAnalysis(chart: Chart, onSaved: (profile: Profile) => void, onEdit: () => void) {
  const t = messages();
  const [result, setResult] = useState<Analysis>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [verified, setVerified] = useState(false);
  const [active, setActive] = useState(0);
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => request.current?.abort(), []);

  const clear = () => {
    request.current?.abort();
    setResult(undefined);
    setPending(false);
    setError('');
    setVerified(false);
    setActive(0);
  };
  const start = async (source: Source, file?: File) => {
    clear();

    const controller = new AbortController();

    request.current = controller;

    const { signal } = controller;

    setPending(true);
    try {
      const canvas = await readPhoto(chart, source, file);

      if (signal.aborted) return;

      const ctx = canvas.getContext('2d');

      if (!ctx) throw new Error('input');

      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const { corners, rows } = await analyzeGradient(
        image,
        { columns: chart.columns, count: chart.settings.length },
        signal,
      );

      if (signal.aborted) return;

      ctx.lineWidth = Math.max(2, Math.min(canvas.width, canvas.height) / 180);
      ctx.strokeStyle = '#16a085';
      for (const [x, y] of corners) {
        ctx.beginPath();
        ctx.arc(x, y, ctx.lineWidth * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      setName([chart.material.trim(), source === 'demo' ? t.demo : ''].filter(Boolean).join(' · ').slice(0, 64));
      setResult({ canvas, rows, source });
    } catch (e) {
      if (signal.aborted) return;

      const reason = e instanceof Error ? e.message : '';

      setError(reason === 'contrast' || reason === 'markers' || reason === 'engine' ? t[reason] : t.input);
    } finally {
      if (!signal.aborted) setPending(false);
    }
  };
  const save = () => {
    if (!result || !verified) return;

    try {
      onSaved(saveProfile(name.trim(), chart, result.source, result.rows));
      clear();
    } catch (e) {
      setError(libraryError(e));
    }
  };
  const available = hasPreview();
  const preview = (
    <section
      className={styles.preview}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();

        const file = e.dataTransfer.files[0];

        if (file) void start('file', file);
      }}
    >
      {pending ? (
        <div className={styles.center} role="status">
          <Spin />
          {t.analyzing}
        </div>
      ) : result ? (
        <>
          <div className={styles.caption}>
            {t[result.source]} {result.source === 'demo' && <Tag color="warning">{t.simulated}</Tag>}
          </div>
          <Artwork canvas={result.canvas} />
          <Curves active={active} row={result.rows[active]} />
        </>
      ) : (
        <div className={styles.center}>
          <FileImageOutlined className={styles.icon} />
          <strong>{t.drop}</strong>
          <span>{t.guide}</span>
          {error && (
            <div className={styles.error} role="alert">
              {error}
            </div>
          )}
          <Button icon={<UploadOutlined />} onClick={() => input.current?.click()} type="primary">
            {error ? t.retry : t.choose}
          </Button>
          <div className={styles.buttons}>
            <Button
              disabled={!available}
              icon={<CameraOutlined />}
              id="gradient-camera"
              onClick={() => void start('camera')}
            >
              {t.camera}
            </Button>
            <Button icon={<ExperimentOutlined />} id="gradient-demo" onClick={() => void start('demo')}>
              {t.demo}
            </Button>
          </div>
          {!available && <small>{t.noCamera}</small>}
        </div>
      )}
      <input
        accept="image/png,image/jpeg"
        hidden
        id="gradient-file"
        onChange={(e) => {
          const file = e.target.files?.[0];

          e.target.value = '';

          if (file) void start('file', file);
        }}
        ref={input}
        type="file"
      />
    </section>
  );
  const settings = (
    <>
      <div className={styles.line}>
        <strong>{t.layout}</strong>
        <Button id="gradient-edit" onClick={onEdit} size="small" type="link">
          {t.edit}
        </Button>
      </div>
      <Settings active={active} chart={chart} onSelect={result ? setActive : undefined} />
      {result && (
        <>
          <GeneratorField id="gradient-name" label={t.name}>
            {(props) => (
              <Input
                {...props}
                maxLength={64}
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
                value={name}
              />
            )}
          </GeneratorField>
          <Checkbox checked={verified} id="gradient-confirm" onChange={(e) => setVerified(e.target.checked)}>
            {t.confirm}
          </Checkbox>
        </>
      )}
      {result && error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}
      {!result && <div className={styles.hint}>{t.privacy}</div>}
    </>
  );
  const actions = (
    <>
      {(result || pending) && <Button onClick={clear}>{pending ? t.cancel : t.retry}</Button>}
      {result && (
        <Button disabled={!verified || !name.trim()} id="gradient-save" onClick={save} type="primary">
          {t.save}
        </Button>
      )}
    </>
  );

  return { actions, clear, preview, settings };
}
