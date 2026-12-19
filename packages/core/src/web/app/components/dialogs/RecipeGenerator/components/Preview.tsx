import React, { useMemo, useRef, useState } from 'react';

import {
  CoffeeOutlined,
  EditOutlined,
  EyeOutlined,
  FullscreenOutlined,
  MinusOutlined,
  PlusOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { InputNumber, Spin } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';
import PreviewModes from '@core/app/components/Generators/PreviewModes';
import useI18n from '@core/helpers/useI18n';

import { withPaperProject } from '../builders/geometry';
import { clearDiameterMm, suggestCoasterSize } from '../builders/ornaments';
import { PREVIEW_COLORS, SCENE_PER_MM } from '../constants';
import type { CoasterForm, Dimensions, RecipeBuild } from '../types';

import styles from './Preview.module.scss';
import WoodPreview from './WoodPreview';

type Mode = 'design' | 'wood';

interface PreviewProps {
  build: null | RecipeBuild;
  coaster?: CoasterForm;
  decorated: boolean;
  dimensions: Dimensions | null;
  editingTrim: boolean;
  isStale: boolean;
  onResize: (size: number) => void;
  status: null | string;
  subject: string;
}

const Preview = ({
  build,
  coaster,
  decorated,
  dimensions,
  editingTrim,
  isStale,
  onResize,
  status,
  subject,
}: PreviewProps): React.JSX.Element => {
  const {
    beambox,
    generators,
    global: { editing },
    recipe_generator: t,
    simplify_preview,
    support,
  } = useI18n();
  const [cup, setCup] = useState(false);
  const [cupMm, setCupMm] = useState(60);
  const [marginMm, setMarginMm] = useState(2);
  const reservedDiameter = Number((cupMm + 2 * marginMm).toFixed(1));
  const [zoom, setZoom] = useState(1);
  const [origin, setOrigin] = useState({ x: 0.5, y: 0.5 });
  const drag = useRef<null | { x: number; y: number }>(null);
  const [mode, setMode] = useState<Mode>('wood');
  // During a rebuild or invalid edit the dimensions must still describe the drawing on screen.
  const size = build ?? dimensions;
  const sizeText = size ? `${size.widthMm} × ${size.heightMm}\u00A0mm` : '';
  const modeTitle = mode === 'wood' ? t.wood_preview : generators.general.design_preview;
  const heading = isStale ? t.previous_preview : modeTitle;
  const width = (build?.widthMm ?? 0) * SCENE_PER_MM;
  const height = (build?.heightMm ?? 0) * SCENE_PER_MM;
  const pad = Math.max(width, height) * (coaster ? 0.045 : 0.06);
  const focusTrim = editingTrim && decorated;
  const showCup = coaster && editingTrim && cup && mode === 'wood';
  const cupLimit = useMemo(() => {
    if (!showCup || !build?.rimCount || isStale || status) return null;

    return withPaperProject(() => clearDiameterMm(build.engrave.slice(-(build.rimCount ?? 0)), width));
  }, [showCup, build, width, isStale, status]);
  const over = cupLimit !== null && reservedDiameter > cupLimit;
  // Round down so we never promise a placement tolerance the rim cannot clear.
  const perSide = (diameter: number) => Math.floor(((cupLimit ?? 0) - diameter) * 5 + 1e-6) / 10;
  const suggestion = useMemo(() => {
    if (!coaster || !over || cupLimit === null) return null;

    return withPaperProject(() => suggestCoasterSize(coaster, width / SCENE_PER_MM, reservedDiameter, cupLimit));
  }, [coaster, over, cupLimit, reservedDiameter, width]);
  const centre = { x: 0.5, y: 0.5 };
  const reset = () => {
    setOrigin(centre);
    setZoom(1);
  };
  const inspect = () => setOrigin(focusTrim && coaster ? { x: 0.5, y: 0.2 } : centre);
  const spanX = (width + 2 * pad) / zoom;
  const spanY = (height + 2 * pad) / zoom;
  const limit = (v: number) => Math.min(1 - 0.5 / zoom, Math.max(0.5 / zoom, v));
  const x = limit(origin.x);
  const y = limit(origin.y);
  const move = (dx: number, dy: number) => setOrigin({ x: limit(x + dx), y: limit(y + dy) });
  const hasEngraving = Boolean(build?.engrave.length);
  const operations = hasEngraving ? `${t.engrave}, ${t.cut}` : t.cut;

  return (
    <div className={classNames(styles.preview, { [styles.plate]: !coaster })}>
      <PreviewHeading heading={heading}>{sizeText}</PreviewHeading>
      {coaster && editingTrim && mode === 'wood' && (
        <div className={styles.cup}>
          <button
            aria-pressed={cup}
            onClick={() => {
              setCup(!cup);
              reset();
            }}
            type="button"
          >
            <CoffeeOutlined aria-hidden />
            {t.details.trim.cup}
          </button>
          {cup && (
            <InputNumber
              aria-label={t.details.trim.cup}
              max={150}
              min={20}
              onChange={(v) => v !== null && setCupMm(v)}
              precision={1}
              prefix="Ø"
              status={over ? 'error' : undefined}
              suffix="mm"
              value={cupMm}
            />
          )}
          {cup && decorated && (
            <div className={styles.allowance}>
              <label htmlFor="recipe-cup-margin">{t.details.trim.margin}</label>
              <InputNumber
                id="recipe-cup-margin"
                max={10}
                min={0}
                onChange={(v) => v !== null && setMarginMm(v)}
                precision={1}
                step={0.5}
                suffix="mm"
                value={marginMm}
              />
            </div>
          )}
          {cupLimit !== null && (
            <div className={styles.limit} role="status">
              {over ? (
                <>
                  <span className={styles.overlap}>
                    <WarningOutlined aria-hidden />{' '}
                    {marginMm > 0
                      ? sprintf(t.details.trim.insufficient, Number((reservedDiameter - cupLimit).toFixed(1)))
                      : sprintf(t.details.trim.overlap, Number((cupMm - cupLimit).toFixed(1)))}
                  </span>
                  <span>
                    Ø {reservedDiameter} mm &gt; Ø {cupLimit} mm
                  </span>
                  {suggestion !== null && (
                    <button
                      id="recipe-fit-cup"
                      onClick={() => {
                        reset();
                        onResize(suggestion);
                      }}
                      type="button"
                    >
                      {sprintf(t.details.trim.resize, suggestion)}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <span>
                    {t.details.trim.clear} Ø {cupLimit} mm
                  </span>
                  <span>
                    {t.details.trim.slack} {perSide(cupMm)} mm
                  </span>
                  {marginMm > 0 && (
                    <span>
                      {t.details.trim.remaining} {perSide(reservedDiameter)} mm
                    </span>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
      <div className={classNames(styles.canvas, { [styles.stale]: isStale })}>
        {build ? (
          <svg
            aria-label={`${subject}, ${heading}: ${sizeText.replace('\u00A0', ' ')}. ${operations}`}
            className={zoom > 1 ? styles.magnified : styles.inspect}
            onClick={(e) => {
              if (zoom !== 1) return;

              const matrix = e.currentTarget.getScreenCTM();

              if (!matrix) return;

              const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());

              setOrigin({ x: (point.x + pad) / (width + pad * 2), y: (point.y + pad) / (height + pad * 2) });
              setZoom(2);
            }}
            onKeyDown={(e) => {
              if (zoom === 1 || !e.key.startsWith('Arrow')) return;

              e.preventDefault();

              const step = 0.2 / zoom;

              move(
                e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
                e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0,
              );
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onPointerDown={(e) => {
              if (zoom === 1) return;

              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              if (!drag.current || zoom === 1) return;

              const scale = e.currentTarget.getScreenCTM()?.a ?? 1;

              move(
                (drag.current.x - e.clientX) / scale / (width + pad * 2),
                (drag.current.y - e.clientY) / scale / (height + pad * 2),
              );
              drag.current = { x: e.clientX, y: e.clientY };
            }}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            tabIndex={zoom > 1 ? 0 : undefined}
            viewBox={`${x * (width + 2 * pad) - pad - spanX / 2} ${y * (height + 2 * pad) - pad - spanY / 2} ${spanX} ${spanY}`}
          >
            {mode === 'wood' ? (
              <>
                <WoodPreview build={build} />
                {showCup && decorated && marginMm > 0 && (
                  <circle
                    cx={width / 2}
                    cy={height / 2}
                    fill="none"
                    pointerEvents="none"
                    r={((cupMm + marginMm) * SCENE_PER_MM) / 2}
                    stroke={over ? '#d64c3c' : '#28689e'}
                    strokeOpacity=".28"
                    strokeWidth={marginMm * SCENE_PER_MM}
                  />
                )}
                {showCup && (
                  <circle
                    cx={width / 2}
                    cy={height / 2}
                    fill="white"
                    fillOpacity=".78"
                    r={(cupMm * SCENE_PER_MM) / 2}
                    stroke="#6c6c6c"
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </>
            ) : (
              <>
                {build.engrave.map((d, index) => (
                  <path d={d} data-operation="engrave" fill={PREVIEW_COLORS.engrave} key={`engrave-${index}`} />
                ))}
                {build.cut.map((d, index) => (
                  <path
                    d={d}
                    data-operation="cut"
                    fill="none"
                    key={`cut-${index}`}
                    stroke={PREVIEW_COLORS.cut}
                    strokeDasharray="4 3"
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </>
            )}
          </svg>
        ) : status ? (
          <Spin delay={200} />
        ) : (
          <span className={styles.empty}>
            <WarningOutlined aria-hidden />
            {t.errors.build_failed}
          </span>
        )}
      </div>
      <div className={styles.legend}>
        <span role="status">{status}</span>
        {!status && zoom > 1 && <span>{simplify_preview.inspect}</span>}
        {!status && mode === 'design' && build && (
          <>
            {hasEngraving && (
              <span className={styles.entry}>
                <span className={styles.engrave} />
                {t.engrave}
              </span>
            )}
            <span className={styles.entry}>
              <span className={styles.cut} />
              {t.cut}
            </span>
          </>
        )}
      </div>
      <div className={styles.toolbar}>
        <PreviewModes<Mode>
          onChange={setMode}
          options={[
            { icon: <EyeOutlined />, label: t.wood_preview, value: 'wood' },
            { icon: <EditOutlined />, label: support.stamp.design, value: 'design' },
          ]}
          value={mode}
        />
        {build && (
          <div className={styles.zoom}>
            <button
              aria-label={editing.zoom_out}
              disabled={zoom === 1}
              onClick={() => setZoom(zoom / 2)}
              title={editing.zoom_out}
              type="button"
            >
              <MinusOutlined aria-hidden />
            </button>
            <button
              aria-label={editing.reset_view}
              onClick={() => {
                setZoom(1);
                setOrigin({ x: 0.5, y: 0.5 });
              }}
              title={editing.reset_view}
              type="button"
            >
              {zoom}×
            </button>
            {zoom > 1 && (
              <button
                aria-label={beambox.zoom_block.fit_to_window}
                onClick={reset}
                title={beambox.zoom_block.fit_to_window}
                type="button"
              >
                <FullscreenOutlined aria-hidden />
              </button>
            )}
            <button
              aria-label={editing.zoom_in}
              disabled={zoom === 8}
              onClick={() => {
                if (zoom === 1) inspect();

                setZoom(zoom * 2);
              }}
              title={editing.zoom_in}
              type="button"
            >
              <PlusOutlined aria-hidden />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Preview;
