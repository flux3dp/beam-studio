import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { Button, ConfigProvider, InputNumber, Segmented, Select, Slider } from 'antd';
import { createPortal } from 'react-dom';
import { sprintf } from 'sprintf-js';

import { buildProjection } from '@core/app/components/ObjectList/projection';
import { getScopedLayers } from '@core/app/components/ObjectList/scope';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { canPickPath, commitCurve } from '@core/app/svgedit/text/curve/commands';
import { arcCurve, measureText, pathCurve } from '@core/app/svgedit/text/curve/model';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';

import { previewCurve } from './preview';
import styles from './TextCurve.module.scss';

let nextId: () => string;

getSVGAsync(({ Canvas }) => {
  nextId = Canvas.getNextId;
});

interface TextCurveProps {
  mobile: boolean;
  onClose: () => void;
  text: SVGTextElement;
}

export default function TextCurve({ mobile, onClose, text }: TextCurveProps) {
  const lang = useI18n();
  const t = lang.beambox.right_panel.object_panel.text_curve;
  const panel = useRef<HTMLElement>(null);
  const metrics = useMemo(() => measureText(text), [text]);
  const [diameter, setDiameter] = useState<null | number>(metrics.diameter);
  const [down, setDown] = useState(false);
  const [mode, setMode] = useState<'arc' | 'paths'>('arc');
  const [key, setKey] = useState<string>();
  const options = useMemo(() => {
    if (mode !== 'paths') return [];

    const { layers } = buildProjection(getScopedLayers(), {
      currentLayerName: layerManager.getCurrentLayerName(),
      root: document.getElementById('svgcontent'),
      tagNames: lang.topbar.tag_names,
    });

    return layers.flatMap((layer) => {
      if (layer.isHidden || layer.isLocked) return [];

      return layer.objects.flatMap(({ element, key: value, label, suffix }) =>
        canPickPath(element)
          ? [{ label: [label, suffix, '·', layer.displayName].filter(Boolean).join(' '), path: element, value }]
          : [],
      );
    });
  }, [lang, mode]);
  const selected = options.find((item) => item.value === key) ?? options[0];
  const invalid = !diameter || diameter < metrics.min;
  const curve = useMemo(() => {
    const transform = text.getAttribute('transform') || undefined;

    if (mode === 'paths') {
      if (!selected) return null;

      const mapped = pathCurve(selected.path, text);
      const probe = selected.path.cloneNode(false) as SVGPathElement;

      probe.removeAttribute('transform');
      probe.setAttribute('d', mapped.d);

      if (!mapped.d || probe.getTotalLength() < metrics.advance) return null;

      return { ...mapped, transform };
    }

    if (invalid) return null;

    return { ...arcCurve(metrics, diameter!, down), transform };
  }, [diameter, down, invalid, metrics, mode, selected, text]);

  useLayoutEffect(() => {
    if (curve) return previewCurve(text, curve);
  }, [curve, text]);

  useEffect(() => {
    panel.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !panel.current?.querySelector('.ant-select-open')) {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', onKey, true);

    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const body = (
    <section
      aria-label={t.title}
      className={mobile ? styles.mobile : styles.panel}
      id="text-curve-panel"
      ref={panel}
      tabIndex={-1}
    >
      <strong>{t.title}</strong>
      <Segmented<'arc' | 'paths'>
        block
        onChange={setMode}
        options={(['arc', 'paths'] as const).map((value) => ({ label: t[value], value }))}
        value={mode}
      />
      {mode === 'arc' ? (
        <>
          <div className={styles.pair}>
            {(['up', 'down'] as const).map((direction) => (
              <button
                aria-pressed={down === (direction === 'down')}
                className={styles.choice}
                key={direction}
                onClick={() => setDown(direction === 'down')}
                type="button"
              >
                <svg aria-hidden="true" fill="none" height="24" viewBox="0 0 48 24" width="48">
                  <path
                    d={direction === 'down' ? 'M4 5 Q24 33 44 5' : 'M4 19 Q24 -9 44 19'}
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="2"
                  />
                  {[4, 44].map((x) => (
                    <circle cx={x} cy={direction === 'down' ? 5 : 19} fill="currentColor" key={x} r="2.5" />
                  ))}
                </svg>
                {t[direction]}
              </button>
            ))}
          </div>
          <div>
            <div className={styles.field}>
              <label htmlFor="curve-diameter">{t.diameter}</label>
              <InputNumber<number>
                id="curve-diameter"
                onChange={setDiameter}
                precision={1}
                status={invalid ? 'error' : undefined}
                value={diameter}
              />
            </div>
            <ConfigProvider
              theme={{
                token: { colorPrimary: '#494949', colorPrimaryBorder: '#7c7c7c', colorPrimaryBorderHover: '#494949' },
              }}
            >
              <Slider
                aria-label={t.diameter}
                max={metrics.diameter * 4}
                min={metrics.min}
                onChange={setDiameter}
                step={0.1}
                value={diameter ?? metrics.min}
              />
            </ConfigProvider>
          </div>
          <span aria-live="polite" className={styles.hint}>
            {invalid ? sprintf(t.minimum, metrics.min) : t.guide}
          </span>
        </>
      ) : (
        <>
          {selected && (
            <Select
              aria-label={t.paths}
              onChange={setKey}
              optionFilterProp="label"
              options={options}
              showSearch
              value={selected.value}
            />
          )}
          <span aria-live="polite" className={styles.hint}>
            {!selected ? t.empty : curve ? t.linked : t.short}
          </span>
        </>
      )}
      <div className={styles.pair}>
        <Button onClick={onClose}>{lang.global.cancel}</Button>
        <Button
          disabled={!curve}
          onClick={() => {
            if (curve) commitCurve(text, curve, nextId);

            onClose();
          }}
          type="primary"
        >
          {lang.global.apply}
        </Button>
      </div>
    </section>
  );

  return mobile ? createPortal(body, document.body) : body;
}
