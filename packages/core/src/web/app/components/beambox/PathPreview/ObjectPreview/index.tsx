import React, { useEffect, useMemo, useRef, useState } from 'react';

import { AimOutlined, CameraOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button, InputNumber, Select, Spin, Switch, Tooltip } from 'antd';

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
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
  appearances: Map<string, Appearance>;
  canvasId: string;
  parts: Part[];
}

export default function ObjectPreview({ appearances, canvasId, parts }: ObjectPreviewProps) {
  const labels = usePreviewLabels();
  const materials = useI18n().beambox.right_panel.laser_panel.dropdown.materials;
  const url = useCameraPreviewStore((state) => (state.isClean || state.isDrawing ? '' : state.backgroundUrl));
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<null | ReturnType<typeof createScene>>(null);
  const [original, setOriginal] = useState<Model>();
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
  const { colors, material, relief, thickness, tint, transparency } = appearance;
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
  const model = photographed ?? original;
  const { project, save, tooLarge } = useProject(parts, labels.assembly.assembly);
  const paint = useMemo(
    () => linkedPaint(appearance, canvasId, model?.data.pieces ?? [], parts, project),
    [appearance, canvasId, model, parts, project],
  );
  const busy = !failed && (!model || (camera && !photographed));
  const available = Boolean(url) && canUseCamera();

  useEffect(() => {
    if (original || failed) return;

    const controller = new AbortController();
    const { signal } = controller;

    const build = async () => {
      const input = await snapshot(signal);

      signal.throwIfAborted();

      const [data, image] = await Promise.all([buildArtwork(input, signal), decodeArtwork(input.texture, signal)]);

      if (signal.aborted) return;

      artwork.current = input.artwork;
      setOriginal({ data, engraving: Boolean(input.engraving), image, printing: input.printing });

      if (!appearances.has(canvasId)) {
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
  }, [appearances, canvasId, failed, original]);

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
      scene.current = createScene(canvas.current, model, selectPiece);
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
    scene.current?.update(paint.appearance, piece);
  }, [model, paint, piece]);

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
        {model && !failed && (
          <div className={styles.controls}>
            <button aria-label={labels.fit} onClick={() => scene.current?.reset()} title={labels.fit} type="button">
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
        <div className={styles.title}>{labels.stock}</div>
        <section>
          <span>{labels.dimensions}</span>
          <strong>{model ? size(model.data.bounds) : '—'}</strong>
        </section>
        <section>
          <label htmlFor="preview-material">{labels.material}</label>
          <Select<Finish>
            disabled={!model || Boolean(photographed)}
            id="preview-material"
            onChange={(value) => change({ material: value })}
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
        {url && (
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
        <p>{labels.estimate}</p>
      </aside>
    </>
  );
}
