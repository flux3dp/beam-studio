import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { AimOutlined, CameraOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button, InputNumber, Select, Spin, Switch, Tooltip } from 'antd';
import { useShallow } from 'zustand/shallow';

import ConfigSlider from '@core/app/components/beambox/RightPanel/ConfigPanel/ConfigSlider';
import RotaryObjectFields from '@core/app/components/RotaryObject';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { dimensions, isChuck } from '@core/app/svgedit/rotary/document';
import {
  axialWidth,
  type Dimensions,
  exceedsLength,
  obscured,
  overlaps,
  poleMargin,
  project as projectStock,
  ringOf,
  touchesPole,
  withOffset,
  withTilt,
} from '@core/app/svgedit/rotary/geometry';
import workareaManager from '@core/app/svgedit/workarea';
import { detectWithOnnx, isOnnxAvailable } from '@core/helpers/contour/detectContours';
import useI18n from '@core/helpers/useI18n';

import type { Part } from '../AssemblyLab/types';
import useProject from '../AssemblyLab/useProject';
import { usePreviewLabels } from '../usePreviewLabels';

import { linkedPaint } from './linkedPaint';
import { type Appearance, chooseTint, type Finish, finishes, tints } from './materials';
import styles from './ObjectPreview.module.scss';
import PieceColors from './PieceColors';
import { rotaryMesh } from './rotary';
import RotaryViewBar, { type RotaryView } from './RotaryViewBar';
import RotationSlider, { type RotationHandle } from './RotationSlider';
import { runModel } from './runModel';
import { createScene, type Model } from './scene';
import { decodeArtwork, snapshot } from './snapshot';
import type { Bounds, CameraStock } from './types';

const swatches = ['clear', 'aqua', 'black', 'blue', 'red', 'amber'] as const;

function canUseCamera() {
  const host = localStorage.getItem('swiftrayHost') || 'localhost';

  return ['127.0.0.1', '[::1]', 'localhost'].includes(host) && isOnnxAvailable();
}

async function cameraInput(
  url: string,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
): Promise<CameraStock> {
  if (!/^(blob:|data:image\/)/.test(url) || !canUseCamera()) throw new Error('Camera unavailable');

  const blob = await (await fetch(url, { signal })).blob();

  signal.throwIfAborted();

  const detections = await detectWithOnnx(blob, {
    onProgress: (done, total) => {
      if (!signal.aborted && total > 0) onProgress(Math.round((100 * done) / total));
    },
  });

  signal.throwIfAborted();

  const photo = await createImageBitmap(blob);

  return {
    bed: { height: workareaManager.modelHeight / 10, width: workareaManager.width / 10 },
    contours: detections.map(({ contour }) => contour),
    photo,
  };
}

async function buildArtwork(input: Awaited<ReturnType<typeof snapshot>>, signal: AbortSignal) {
  let engraving: ImageBitmap | undefined;

  try {
    if (input.engraving && typeof createImageBitmap === 'function' && typeof OffscreenCanvas !== 'undefined') {
      try {
        const image = await decodeArtwork(input.engraving, signal);

        engraving = await createImageBitmap(image);
      } catch (error) {
        signal.throwIfAborted();
        console.warn('Engraving mask unavailable', error);
      }
    }

    return await runModel({ artwork: input.artwork, engraving, outlines: input.outlines }, signal);
  } finally {
    engraving?.close();
  }
}

function size({ height, width }: Bounds) {
  return [width, height].map((length) => Math.round(length * 100) / 100).join(' × ') + ' mm';
}

interface ObjectPreviewProps {
  action?: React.ReactNode;
  appearances: Map<string, Appearance>;
  canvasId: string;
  parts: Part[];
  rotary: boolean;
}

export default function ObjectPreview({ action, appearances, canvasId, parts, rotary }: ObjectPreviewProps) {
  const labels = usePreviewLabels();
  const materials = useI18n().beambox.right_panel.laser_panel.dropdown.materials;
  const url = useCameraPreviewStore((state) => (state.isClean || state.isDrawing ? '' : state.backgroundUrl));
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<null | ReturnType<typeof createScene>>(null);
  const [original, setOriginal] = useState<Model & { ringDetail: boolean }>();
  const [capture, setCapture] = useState<Model & { url: string }>();
  const [percent, setPercent] = useState<number>();
  const [appearance, setAppearance] = useState<Appearance>(
    () =>
      appearances.get(canvasId) ?? {
        colors: false,
        material: 'wood',
        relief: true,
        thickness: 3,
        tint: 'aqua',
        transparency: 0,
      },
  );
  const { colors, relief, thickness, tint, transparency } = appearance;
  const [ringMaterial, setRingMaterial] = useState<Finish>('metal');
  const [view, setView] = useState<RotaryView>({ showChuck: true, spinning: false, standing: false });
  const selected = transparency === 100 ? 'clear' : tint;
  const change = (patch: Partial<Appearance>) => {
    const next = { ...appearance, ...patch };

    appearances.set(canvasId, next);
    setAppearance(next);
  };
  const [piece, selectPiece] = useState(-1);
  const [failed, setFailed] = useState(false);
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const artwork = useRef<Bounds | null>(null);
  const photographed = camera && capture?.url === url ? capture : undefined;
  const { rotary_object: t, rotary_settings: rotaryLabels } = useI18n();
  const inch = useStorageStore((state) => state.isInch);
  const chuck = useDocumentStore(isChuck);
  const settings = useDocumentStore(useShallow(dimensions));
  const [drag, setDrag] = useState<null | number>(null);
  const [tiltDraft, setTiltDraft] = useState<null | number>(null);
  const rotation = useRef<RotationHandle>(null);
  const rotate = useCallback((degrees: number) => scene.current?.setRotation(degrees), []);
  const stopSpin = useCallback(() => setView((v) => (v.spinning ? { ...v, spinning: false } : v)), []);
  const input = useMemo(() => {
    if (tiltDraft !== null) return { ...settings, object: withTilt(settings.object, tiltDraft) };

    return drag === null ? settings : { ...settings, object: withOffset(settings.object, drag) };
  }, [drag, settings, tiltDraft]);
  const saveObject = (next: Dimensions) => {
    const patch = next.diameter === settings.diameter ? {} : { 'rotary-chuck-obj-d': next.diameter };

    useDocumentStore.getState().update({ ...patch, 'rotary-object': next.object });
    currentFileManager.setHasUnsavedChanges(true);
  };
  const ringDetail = rotary && chuck && settings.object.shape === 'ring';
  const art = original?.rotaryArt ? (artwork.current ?? undefined) : undefined;
  const projection = useMemo(() => art && projectStock(input, chuck, art.width), [art, chuck, input]);
  const { coneTilt, diameter, innerDiameter, length, right, ringTilt, shape } = projection ?? {};
  const inside = ringTilt !== undefined;
  const material = shape === 'ring' ? ringMaterial : appearance.material;
  const model = useMemo(() => {
    if (!original || !diameter || !length || !right || !shape) return photographed ?? original;

    const geometry = rotaryMesh({
      autoWarp: false,
      diameter,
      innerDiameter,
      length,
      offsetX: 0,
      right,
      ringTilt: inside ? 0 : undefined,
      shape,
    });

    return {
      ...original,
      chuck: chuck ? { diameter, innerDiameter, length, right, shape } : undefined,
      data: { ...original.data, ...geometry },
      ring: shape === 'ring',
    };
  }, [chuck, diameter, innerDiameter, inside, length, original, photographed, right, shape]);
  const limit =
    projection && art
      ? Math.max(
          0,
          Math.floor((projection.length - axialWidth(projection, art.width) - 2 * poleMargin(projection)) * 50 + 1e-6) /
            100,
        )
      : 0;
  const ringWarning =
    shape === 'ring' &&
    projection &&
    art &&
    (exceedsLength(projection, art.width) ? t.ring_outside : obscured(projection, art.width) ? t.ring_blocked : null);
  const offset = projection?.offsetX ?? 0;
  const committedOffset = ringOf(settings.object)?.offsetX ?? settings.object.offsetX;
  const commitOffset = (offsetX: number) => {
    if (offsetX !== committedOffset) saveObject({ ...settings, object: withOffset(settings.object, offsetX) });
  };
  const offsetText = inch ? (offset / 25.4).toFixed(4) + ' in' : offset.toFixed(2) + ' mm';
  const { project, save, tooLarge } = useProject(parts, labels.assembly.assembly);
  const paint = useMemo(
    () => linkedPaint(appearance, canvasId, model?.data.pieces ?? [], parts, project),
    [appearance, canvasId, model, parts, project],
  );
  const busy = !failed && (!model || (camera && !photographed));
  const available = Boolean(url) && canUseCamera();

  useEffect(() => {
    // Keep the current preview visible while switching raster density. Changes
    // within a profile (including inner/outer and live tilt) reuse both maps.
    if (original?.ringDetail === ringDetail || failed) return;

    const controller = new AbortController();
    const { signal } = controller;

    const build = async () => {
      const input = await snapshot(signal, ringDetail ? 'ring' : rotary ? 'rotary' : 'flat');

      signal.throwIfAborted();

      const [data, image] = await Promise.all([buildArtwork(input, signal), decodeArtwork(input.texture, signal)]);

      if (signal.aborted) return;

      artwork.current = input.artwork;
      setOriginal({
        data,
        engraving: Boolean(input.engraving),
        image,
        printing: input.printing,
        ringDetail,
        rotaryArt: rotary ? input.textureBox : undefined,
      });

      if (!original && !appearances.has(canvasId)) {
        setAppearance((previous) => ({
          ...previous,
          material: input.material,
          thickness: input.thickness,
          tint: input.tint,
        }));
      }
    };

    build().catch((error) => {
      if (signal.aborted) return;

      console.warn('3D preview unavailable', error);
      setFailed(true);
      controller.abort();
    });

    return () => controller.abort();
  }, [appearances, canvasId, failed, original, ringDetail, rotary]);

  useEffect(() => {
    if (!camera || !original || !artwork.current || photographed) return;

    const controller = new AbortController();
    const { signal } = controller;
    const bounds = artwork.current;
    const detect = async () => {
      const input = await cameraInput(url, signal, setPercent);

      try {
        const data = await runModel({ artwork: bounds, camera: input, outlines: [] }, signal);

        // The camera changes the blank, not the artwork UVs. Reuse its baked slopes.
        if (!signal.aborted) {
          setCapture({
            ...original,
            data: { ...data, flatCoverage: original.data.flatCoverage, relief: original.data.relief },
            url,
          });
        }
      } finally {
        input.photo.close();
      }
    };

    setPercent(undefined);
    detect().catch(() => {
      if (signal.aborted) return;

      setCameraError(true);
      setCamera(false);
    });

    return () => controller.abort();
  }, [camera, original, photographed, url]);

  useEffect(() => {
    if (!model || !canvas.current) return;

    try {
      scene.current = createScene(canvas.current, model, selectPiece, (angle) => rotation.current?.sync(angle));
      scene.current.setRotation(rotation.current?.angle ?? 0);
    } catch (error) {
      console.warn('3D renderer unavailable', error);
      setFailed(true);
    }

    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, [model]);

  useEffect(() => {
    scene.current?.update(shape === 'ring' ? { ...paint.appearance, material } : paint.appearance, piece, projection);
  }, [material, model, paint, piece, projection, shape]);

  useEffect(() => {
    if (rotary) scene.current?.setRotaryView(view, ringTilt ?? coneTilt);
  }, [coneTilt, model, ringTilt, rotary, view]);

  const retry = () => {
    setCamera(false);
    setCameraError(false);
    setFailed(false);
    setOriginal(undefined);
    setCapture(undefined);
  };

  return (
    <>
      <div aria-busy={busy} className={styles.stage}>
        <canvas aria-label={labels.model} ref={canvas} role="img" />
        {busy && (
          <div className={styles.status} role="status">
            <Spin size="small" />
            {camera ? labels.camera : labels.loading}
            {camera && percent !== undefined && <span>{percent}%</span>}
          </div>
        )}
        {failed && (
          <div className={styles.status} role="alert">
            {labels.failed}
            <Button onClick={retry}>{labels.retry}</Button>
          </div>
        )}
        {projection && !failed && <RotaryViewBar chuck={chuck} onChange={setView} view={view} />}
        {projection && !failed && (
          <div className={styles.placement} data-pair={chuck}>
            {ringWarning && (
              <span className={styles.warning} role="alert">
                {ringWarning}
              </span>
            )}
            {chuck && (
              <div className={styles.slider}>
                <span className={styles.offsetLabel} title={t.drag}>
                  {t.offset}
                  <span>{t.preview_only}</span>
                </span>
                <output>{offsetText}</output>
                <button
                  aria-label={t.center_art}
                  disabled={!offset}
                  id="preview-rotary-center"
                  onClick={() => commitOffset(0)}
                  title={t.center_art}
                  type="button"
                >
                  <svg
                    aria-hidden="true"
                    fill="none"
                    height="16"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.4"
                    viewBox="0 0 16 16"
                    width="16"
                  >
                    <path d="M8 2v12M1 8h4L3 6m2 2-2 2m12-2h-4l2-2m-2 2 2 2" />
                  </svg>
                </button>
                <div className={styles.rail}>
                  <ConfigSlider
                    ariaDescribedBy="preview-rotary-offset-note"
                    ariaLabel={t.offset}
                    ariaValueText={offsetText}
                    disabled={!limit}
                    id="preview-rotary-drag"
                    max={limit || 1}
                    min={-limit || -1}
                    onChange={commitOffset}
                    onPreview={setDrag}
                    step={0.01}
                    value={limit ? committedOffset : 0}
                  />
                </div>
              </div>
            )}
            <RotationSlider onManual={stopSpin} onRotate={rotate} ref={rotation} />
          </div>
        )}
        {model && !failed && (
          <div className={styles.controls}>
            <button
              aria-label={labels.fit}
              onClick={() => {
                rotation.current?.reset();
                scene.current?.reset();
              }}
              title={labels.fit}
              type="button"
            >
              <ReloadOutlined />
            </button>
            <button
              aria-label={labels.front}
              onClick={() => scene.current?.reset(true)}
              title={labels.front}
              type="button"
            >
              <AimOutlined />
            </button>
            <span>{labels.guidance}</span>
          </div>
        )}
      </div>
      <aside aria-label={labels.stock} className={styles.panel}>
        <div className={styles.title}>{rotary ? (chuck ? rotaryLabels.chuck : rotaryLabels.roller) : labels.stock}</div>
        {rotary && (
          <section>
            <RotaryObjectFields
              chuck={chuck}
              onChange={saveObject}
              onTiltPreview={setTiltDraft}
              value={input}
              width={art?.width}
            />
            {chuck && <span>{t.saved}</span>}
            {projection && art && !ringWarning && (
              <div className={styles.warning} role="status">
                {exceedsLength(projection, art.width)
                  ? t.outside
                  : touchesPole(projection, art.width)
                    ? t.sphere_pole
                    : overlaps(projection, art)
                      ? t.overlap
                      : null}
              </div>
            )}
          </section>
        )}
        <section>
          <span>{labels.dimensions}</span>
          <strong>{model ? size(art ?? model.data.bounds) : '—'}</strong>
          {action}
        </section>
        <section>
          <label htmlFor="preview-material">{labels.material}</label>
          <Select<Finish>
            disabled={!model || Boolean(photographed)}
            id="preview-material"
            onChange={(value) => (shape === 'ring' ? setRingMaterial(value) : change({ material: value }))}
            options={(Object.keys(finishes) as Finish[]).map((key) => ({
              label: (
                <span className={styles.swatch}>
                  <i
                    className={key === 'acrylic' && selected === 'clear' ? styles.clear : undefined}
                    style={{ backgroundColor: key === 'acrylic' ? tints[tint] : finishes[key].color }}
                  />
                  {materials[key]}
                </span>
              ),
              value: key,
            }))}
            value={material}
          />
          {material === 'acrylic' && !photographed && (
            <div className={styles.acrylic}>
              <div className={styles.row}>
                <span>{labels.acrylic.color}</span>
                <span>{labels.acrylic[selected]}</span>
              </div>
              <div aria-label={labels.acrylic.color} className={styles.tints} role="group">
                {swatches.map((choice) => (
                  <Tooltip key={choice} title={labels.acrylic[choice]}>
                    <button
                      aria-label={labels.acrylic[choice]}
                      aria-pressed={selected === choice}
                      disabled={!model}
                      id={'preview-tint-' + choice}
                      onClick={() => change(chooseTint(choice, appearance))}
                      type="button"
                    >
                      {choice === 'clear' ? (
                        <i className={styles.clear} />
                      ) : (
                        <i style={{ background: tints[choice] }} />
                      )}
                    </button>
                  </Tooltip>
                ))}
              </div>
              <div className={styles.row}>
                <label htmlFor="preview-transparency">{labels.acrylic.transparency}</label>
                <output htmlFor="preview-transparency">{transparency}%</output>
              </div>
              <input
                aria-valuetext={transparency === 100 ? labels.acrylic.clear : transparency + '%'}
                disabled={!model}
                id="preview-transparency"
                max={100}
                min={0}
                onChange={(event) => change({ transparency: event.currentTarget.valueAsNumber })}
                type="range"
                value={transparency}
              />
            </div>
          )}
          {!rotary && (
            <div className={styles.row}>
              <label htmlFor="preview-thickness">{labels.thickness}</label>
              <InputNumber
                disabled={!model}
                id="preview-thickness"
                max={50}
                min={0.1}
                onChange={(value) => value && change({ thickness: value })}
                precision={1}
                step={0.5}
                suffix="mm"
                value={thickness}
              />
            </div>
          )}
          {model?.data.relief && (
            <div className={styles.row}>
              <label htmlFor="preview-engraving-relief">{labels.relief}</label>
              <Switch
                checked={relief}
                id="preview-engraving-relief"
                onChange={(value) => change({ relief: value })}
                size="small"
              />
            </div>
          )}
          <div className={styles.row}>
            <label htmlFor="preview-layer-colors">{labels.colors}</label>
            <Switch
              checked={colors}
              disabled={!model}
              id="preview-layer-colors"
              onChange={(value) => change({ colors: value })}
              size="small"
            />
          </div>
        </section>
        {model && !photographed && model.data.pieces.length > 0 && (
          <PieceColors
            appearance={paint.appearance}
            names={paint.names}
            onChange={(key, color) => {
              const result = paint.change(key, color);

              if ('project' in result) save(result.project);
              else change(result.patch);
            }}
            onSelect={selectPiece}
            pieces={model.data.pieces}
            selected={piece}
          />
        )}
        {tooLarge && <p role="alert">{labels.assembly.limit}</p>}
        {!rotary && url && (
          <section>
            <div className={styles.row}>
              <label htmlFor="preview-camera">
                <CameraOutlined /> {labels.camera}
              </label>
              <Switch
                checked={camera}
                disabled={!original || (!available && !camera)}
                id="preview-camera"
                onChange={(enabled) => {
                  setCameraError(false);
                  setCamera(enabled);
                }}
                size="small"
              />
            </div>
            <span role="status">
              {cameraError ? labels.camera_error : available ? labels.camera_hint : labels.camera_offline}
            </span>
            {photographed && (
              <span className={styles.swatch}>
                <i style={{ background: photographed.data.cameraColor }} />
                {photographed.data.cameraColor}
              </span>
            )}
          </section>
        )}
        <p>{rotary ? t.scores : labels.estimate}</p>
      </aside>
    </>
  );
}
