import { create } from 'zustand';

import alertCaller from '@core/app/actions/alert-caller';
import progress from '@core/app/actions/progress-caller';
import { MM_TO_SCENE } from '@core/app/components/beambox/InnerEngraving/utils/coordinates';
import { getEngravableBox } from '@core/app/components/beambox/InnerEngraving/utils/engravable';
import type { StlObject, StlTransform } from '@core/app/stores/stlStore';
import { useStlStore } from '@core/app/stores/stlStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { processImageWithAiJson } from '@core/helpers/api/ai-image-process';
import i18n from '@core/helpers/i18n';
import imageEdit from '@core/helpers/image-edit';
import { attributeMap } from '@core/helpers/layer/layer-config-helper';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { PHOTO_3D_ATTR, PHOTO_TO_3D_ATTR } from '../constants';
import { getStlEngravingParams } from '../engravingParams';
import { getPhotoTextureUrl } from '../photoPlane';
import { applyPhotoPointCloud } from '../photoPointCloud';
import { loadRasterData } from '../photoPointCloudGenerator';
import { encodePointCloud } from '../pointCloud';

import { DEPTH_SOURCE_FORMAT_VERSION, depthSourceFromApi, encodeDepthSource } from './depthSource';
import { downscalePhoto } from './downscalePhoto';
import type { PhotoTo3dSize } from './generate';
import { MAX_PHOTO_TO_3D_CELLS, PhotoTo3dError } from './generate';
import { restoreCutOut } from './restoreCutOut';
import { PhotoTo3dCancelledError, runPhotoTo3d } from './runPhotoTo3d';

/** AI credits for one conversion; recomputing with other parameters is free. */
export const PHOTO_TO_3D_COST = 0.06;
export const DEFAULT_SHARPEN = { amount: 1, radius: 4 } as const;
export const SHARPEN_AMOUNT_LIMIT = { max: 5, min: 0 } as const;
export const SHARPEN_RADIUS_LIMIT = { max: 20, min: 0.5 } as const;

/** The roll-off is a share of the photo's width: 4 mm, the only value tested, was on a 100 mm photo. */
export const DEFAULT_EDGE_ROUND_PERCENT = 0;
/** % of the width; 10 mm on that 100 mm photo. */
export const EDGE_ROUND_LIMIT = { max: 10, min: 0 } as const;

/** The relief's default depth as a share of its width, capped by the engravable height. */
const THICKNESS_RATIO = 0.22;

/** The object's own parameters; the point spacing comes from its layer. */
export interface PhotoTo3dSettings {
  /** Roll-off width as a share of the object's width, in %, so a resize keeps the look. */
  edgeRoundPercent: number;
  sharpenAmount: number;
  sharpenRadius: number;
}

interface PhotoTo3dResponse {
  depth: string;
  height: number;
  /** PNG, base64; only when the background was removed. */
  image: null | string;
  mask: string;
  width: number;
}

/** Ids of the objects whose point cloud is being computed; the options panel shows them as updating. */
export const usePhotoTo3dBusy = create<{ ids: string[] }>(() => ({ ids: [] }));

const setBusy = (id: string, busy: boolean) =>
  usePhotoTo3dBusy.setState(({ ids }) => ({
    ids: busy ? [...ids.filter((value) => value !== id), id] : ids.filter((value) => value !== id),
  }));

export const isPhotoTo3d = (elem: Element): boolean => elem.hasAttribute(PHOTO_TO_3D_ATTR.marker);

const readNumber = (elem: Element, attr: string, fallback: number) => {
  const value = Number(elem.getAttribute(attr));

  return elem.hasAttribute(attr) && Number.isFinite(value) ? value : fallback;
};

export const getPhotoTo3dSettings = (elem: Element): PhotoTo3dSettings => ({
  edgeRoundPercent: readNumber(elem, PHOTO_TO_3D_ATTR.edgeRound, 0),
  sharpenAmount: readNumber(elem, PHOTO_TO_3D_ATTR.sharpenAmount, DEFAULT_SHARPEN.amount),
  sharpenRadius: readNumber(elem, PHOTO_TO_3D_ATTR.sharpenRadius, DEFAULT_SHARPEN.radius),
});

/** The relief's world size: the photo's local size and thickness through the object's scale. */
const getWorldSize = (elem: Element, transform: StlTransform, thickness: number): PhotoTo3dSize => {
  const [sx, sy, sz] = transform.scale.map(Math.abs);

  return {
    depth: thickness * sz,
    height: Number(elem.getAttribute(PHOTO_3D_ATTR.height)) * sy,
    width: Number(elem.getAttribute(PHOTO_3D_ATTR.width)) * sx,
  };
};

const getGrid = ({ height, width }: PhotoTo3dSize, pointSpacing: number) =>
  `${Math.max(1, Math.round(width / pointSpacing))},${Math.max(1, Math.round(height / pointSpacing))}`;

/** The dot grid a converted photo's cloud should be on now; null for anything else. */
const getCurrentGrid = (elem: Element): null | string => {
  const object = useStlStore.getState().objects[elem.id];

  if (!isPhotoTo3d(elem) || !object?.depthSource) return null;

  const thickness = readNumber(elem, PHOTO_TO_3D_ATTR.thickness, 1);

  return getGrid(getWorldSize(elem, object.transform, thickness), getStlEngravingParams(elem).pointSpacing);
};

/**
 * Whether the point cloud no longer matches its dot grid: the layer's point spacing changed, or the
 * object was resized in X or Y. A Z resize only scales the relief and never needs a recompute.
 */
export const isPhotoTo3dStale = (elem: Element): boolean => {
  const grid = getCurrentGrid(elem);

  return grid !== null && elem.getAttribute(PHOTO_TO_3D_ATTR.grid) !== grid;
};

/**
 * Compute the BSPC point cloud of a photo from its depth.
 * @returns the binary and the dot grid it was computed on
 */
const computeCloud = async (
  elem: SVGImageElement,
  depthSource: ArrayBuffer,
  transform: StlTransform,
  thickness: number,
  settings: PhotoTo3dSettings,
  source = getPhotoTextureUrl(elem),
  current = () => true,
): Promise<{ buffer: ArrayBuffer; grid: string }> => {
  if (!source) throw new Error('Photo has no image source');

  const { pointSpacing } = getStlEngravingParams(elem);
  const size = getWorldSize(elem, transform, thickness);
  const image = await loadRasterData(source);

  // runPhotoTo3d cancels a worker for the same id. Check before starting
  // one, since texture decoding itself can finish out of order.
  if (!current()) throw new PhotoTo3dCancelledError();

  const pixels = { data: image.data, height: image.height, width: image.width };
  const { edgeRoundPercent, ...sharpen } = settings;
  const points = await runPhotoTo3d(elem.id, {
    depthSource,
    params: { ...sharpen, edgeRoundMm: (size.width * edgeRoundPercent) / 100, pointSpacing },
    pixels,
    size,
  });
  const [sx, sy, sz] = transform.scale.map(Math.abs);

  // world mm → the object's local mm, Z centred on the photo plane's position
  for (let i = 0; i < points.length; i += 3) {
    points[i] /= sx;
    points[i + 1] /= sy;
    points[i + 2] = points[i + 2] / sz - thickness / 2;
  }

  return { buffer: encodePointCloud(points), grid: getGrid(size, pointSpacing) };
};

const setAttributes = (batch: IBatchCommand, elem: Element, attrs: Record<string, string>) => {
  const oldValues: Record<string, null | string> = {};

  Object.entries(attrs).forEach(([key, value]) => {
    oldValues[key] = elem.getAttribute(key);
    elem.setAttribute(key, value);
  });
  batch.addSubCommand(new history.ChangeElementCommand(elem, oldValues));
};

const settingAttrs = (settings: PhotoTo3dSettings): Record<string, string> => ({
  [PHOTO_TO_3D_ATTR.edgeRound]: String(settings.edgeRoundPercent),
  [PHOTO_TO_3D_ATTR.sharpenAmount]: String(settings.sharpenAmount),
  [PHOTO_TO_3D_ATTR.sharpenRadius]: String(settings.sharpenRadius),
});

export const alertPhotoTo3dError = (error: unknown): void => {
  const t = i18n.lang.inner_engraving_settings;
  const message =
    error instanceof PhotoTo3dError
      ? {
          flat: t.photo_to_3d_flat,
          'no-points': t.photo_to_3d_no_points,
          'too-many-points': t.photo_to_3d_too_many_points,
        }[error.reason]
      : `${t.photo_to_3d_failed}${error instanceof Error ? `: ${error.message}` : ''}`;

  alertCaller.popUpError({ message });
};

/** The dot grid a photo would be dithered on, before charging for it: refuse what can never fit. */
export const checkPhotoTo3dSize = (elem: SVGImageElement): boolean => {
  const object = useStlStore.getState().objects[elem.id];

  if (!object) return false;

  const [columns, rows] = getGrid(getWorldSize(elem, object.transform, 0), getStlEngravingParams(elem).pointSpacing)
    .split(',')
    .map(Number);

  return columns * rows <= MAX_PHOTO_TO_3D_CELLS;
};

/**
 * A depth that was paid for but could not become a point cloud yet (too many points, say), kept for
 * the session so trying again with another point spacing or size does not charge again.
 * The two background choices use different input masks. Keep both until conversion succeeds.
 */
type PaidDepth = { depthSource: ArrayBuffer; image: null | string; source: string };

const unusedDepth = new WeakMap<SVGImageElement, Map<boolean, PaidDepth>>();
const converting = new WeakSet<SVGImageElement>();

const getPhotoSource = (elem: SVGImageElement): null | string =>
  elem.getAttribute('origImage') || getPhotoTextureUrl(elem);

const cachedDepth = (elem: SVGImageElement, removeBackground: boolean) => {
  const entry = unusedDepth.get(elem)?.get(removeBackground);

  return entry && entry.source === getPhotoSource(elem) ? entry : undefined;
};

export const hasUnusedDepth = (elem: SVGImageElement, removeBackground: boolean) =>
  Boolean(cachedDepth(elem, removeBackground));

const fetchDepth = async (
  elem: SVGImageElement,
  removeBackground: boolean,
): Promise<null | { depthSource: ArrayBuffer; image: null | string }> => {
  const source = getPhotoSource(elem);

  if (!source) return null;

  const cached = cachedDepth(elem, removeBackground);

  if (cached) return cached;

  const t = i18n.lang.inner_engraving_settings;
  const progressId = 'photo-to-3d';
  // a cold start of the depth model queues for up to two minutes; the bar holds at 95% past that
  const estimateMs = 60_000;
  const startTime = performance.now();

  progress.openSteppingProgress({ caption: t.photo_to_3d, id: progressId, message: t.photo_to_3d_processing });

  const timer = setInterval(() => {
    progress.update(progressId, {
      percentage: Math.min(95, Math.round(((performance.now() - startTime) / estimateMs) * 100)),
    });
  }, 500);

  try {
    // the depth is sampled by position, so the photo goes up small; the canvas keeps the full one
    const blob = await downscalePhoto(await (await fetch(source)).blob());
    const response = await processImageWithAiJson<PhotoTo3dResponse>(blob, {
      cost: PHOTO_TO_3D_COST,
      endpoint: '/api/photo-to-3d',
      formData: { remove_background: removeBackground ? '1' : '0' },
      // the server allows 5 minutes, a cold start and a background removal fit well inside
      timeout: 1000 * 60 * 4.5,
    });

    if (!response) return null;

    const result = { depthSource: encodeDepthSource(depthSourceFromApi(response)), image: response.image };

    const cache = unusedDepth.get(elem) ?? new Map<boolean, PaidDepth>();

    cache.set(removeBackground, { ...result, source });
    unusedDepth.set(elem, cache);

    return result;
  } finally {
    clearInterval(timer);
    progress.popById(progressId);
  }
};

const toPngBlob = (base64: string): Blob => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);

  return new Blob([bytes], { type: 'image/png' });
};

/**
 * Turn a photo plane into a point cloud from its depth, in one undo step.
 *
 * The depth comes from flux-id (charged once; a failure is not charged). With the background
 * removed, the photo itself is replaced by the cut-out first, as the image actions' background
 * removal does, so the dots follow the subject. The relief gets a depth of 22% of its width, capped
 * by the engravable height, and is moved up or down to fit it.
 * @returns whether the photo was converted
 */
export const convertPhotoTo3d = async (
  elem: SVGImageElement,
  {
    removeBackground,
    sharpenAmount,
    sharpenRadius,
  }: { removeBackground: boolean; sharpenAmount: number; sharpenRadius: number },
): Promise<boolean> => {
  const object = useStlStore.getState().objects[elem.id];

  if (!object || object.kind !== 'photo' || isPhotoTo3d(elem) || converting.has(elem)) return false;

  // A long-running upload can finish in another document with the same object id.
  const source = getPhotoSource(elem);
  const texture = getPhotoTextureUrl(elem);
  const id = elem.id;
  const spacing = getStlEngravingParams(elem).pointSpacing;
  const current = () =>
    document.getElementById(id)?.isSameNode(elem) &&
    useStlStore.getState().objects[id] === object &&
    !isPhotoTo3d(elem) &&
    !elem.closest('[data-lock="true"],.lock') &&
    getPhotoSource(elem) === source &&
    getPhotoTextureUrl(elem) === texture &&
    getStlEngravingParams(elem).pointSpacing === spacing;

  if (!current()) return false;

  if (!checkPhotoTo3dSize(elem)) {
    alertCaller.popUpError({ message: i18n.lang.inner_engraving_settings.photo_to_3d_too_large });

    return false;
  }

  converting.add(elem);

  let pendingUrl: string | undefined;

  try {
    const depth = await fetchDepth(elem, removeBackground);

    if (!depth || !current()) return false;

    let cutOut: null | Record<string, string> = null;

    if (depth.image) {
      const { isFullColor } = imageEdit.getImageAttributes(elem);
      // the cut-out is as small as the photo was sent; its transparency goes onto the full photo
      const photo = await (await fetch(getPhotoSource(elem)!)).blob();
      const blobUrl = URL.createObjectURL(await restoreCutOut(photo, toPngBlob(depth.image)));

      pendingUrl = blobUrl;

      const threshold = 254;
      const base64Img = await imageEdit.generateBase64Image(blobUrl, true, threshold, isFullColor);

      cutOut = {
        'data-no-bg': 'true',
        'data-shading': 'true',
        'data-threshold': String(threshold),
        origImage: blobUrl,
        'xlink:href': base64Img,
      };
    }

    const box = getEngravableBox();
    const widthMm = Number(elem.getAttribute(PHOTO_3D_ATTR.width)) * Math.abs(object.transform.scale[0]);
    const maxThickness = box.isValid ? box.height / MM_TO_SCENE : Infinity;
    const thickness = Math.min(widthMm * THICKNESS_RATIO, maxThickness);
    const [x, y, z] = object.transform.position;
    const half = (thickness * MM_TO_SCENE) / 2;
    const fittedZ = box.isValid
      ? Math.min(Math.max(z, box.center[2] - box.height / 2 + half), box.center[2] + box.height / 2 - half)
      : z;
    const transform: StlTransform = {
      ...object.transform,
      position: [x, y, fittedZ],
      scale: [object.transform.scale[0], object.transform.scale[1], 1],
    };
    const settings: PhotoTo3dSettings = {
      edgeRoundPercent: DEFAULT_EDGE_ROUND_PERCENT,
      sharpenAmount,
      sharpenRadius,
    };
    const { buffer, grid } = await computeCloud(
      elem,
      depth.depthSource,
      transform,
      thickness,
      settings,
      cutOut?.['xlink:href'] ?? getPhotoTextureUrl(elem),
      () => Boolean(current()),
    );

    if (!current()) return false;

    const batch = new history.BatchCommand('Photo to 3D');

    try {
      if (cutOut) setAttributes(batch, elem, cutOut);

      setAttributes(batch, elem, {
        ...settingAttrs(settings),
        [PHOTO_TO_3D_ATTR.grid]: grid,
        [PHOTO_TO_3D_ATTR.marker]: String(DEPTH_SOURCE_FORMAT_VERSION),
        [PHOTO_TO_3D_ATTR.thickness]: String(thickness),
      });
      applyPhotoPointCloud(id, buffer, { depthSource: depth.depthSource, parentCmd: batch, transform });
      undoManager.addCommandToHistory(batch);
    } catch (error) {
      batch.unapply();
      throw error;
    }

    pendingUrl = undefined;
    unusedDepth.delete(elem);

    return true;
  } catch (error) {
    // the depth stays cached for another try
    if (!(error instanceof PhotoTo3dCancelledError)) alertPhotoTo3dError(error);

    return false;
  } finally {
    if (pendingUrl) URL.revokeObjectURL(pendingUrl);

    converting.delete(elem);
  }
};

/** Each object's latest point cloud computation: an earlier one that ends after it is dropped. */
const latestRuns = new Map<string, symbol>();

/**
 * What a converted photo's point cloud is computed from, besides settings passed in: when any of it
 * changes while the cloud computes (an undo of the conversion or of a resize, say), the result is for
 * an object that is no longer there.
 */
const getInputs = (elem: SVGImageElement) => {
  const object = useStlStore.getState().objects[elem.id];

  return {
    depthSource: object?.depthSource,
    key: JSON.stringify([
      elem.isConnected && isPhotoTo3d(elem),
      getPhotoTo3dSettings(elem),
      readNumber(elem, PHOTO_TO_3D_ATTR.thickness, 1),
      object?.transform.scale,
      getStlEngravingParams(elem).pointSpacing,
    ]),
  };
};

/**
 * Recompute a converted photo's point cloud with changed settings, or for its current point spacing
 * and size when `changes` is empty.
 *
 * Only the latest computation of an object is applied, and only if the object is still what it was
 * computed for; any other ends with `PhotoTo3dCancelledError` and changes nothing.
 * @param mode `new` records its own undo step; `append` folds into the latest one (the resize or
 * spacing change that made the cloud stale); `none` records nothing (right before sending a job: the
 * cloud is a function of the settings, the size and the layer, so undo stays consistent)
 */
export const updatePhotoTo3d = async (
  elem: SVGImageElement,
  changes: Partial<PhotoTo3dSettings>,
  mode: 'append' | 'new' | 'none',
): Promise<boolean> => {
  const object: StlObject | undefined = useStlStore.getState().objects[elem.id];

  if (!object?.depthSource || !isPhotoTo3d(elem)) return false;

  const settings = { ...getPhotoTo3dSettings(elem), ...changes };
  const thickness = readNumber(elem, PHOTO_TO_3D_ATTR.thickness, 1);
  const run = Symbol(elem.id);
  const inputs = getInputs(elem);

  latestRuns.set(elem.id, run);
  // busy until the new settings are on the element: the options panel reads them back when it ends
  setBusy(elem.id, true);

  try {
    const { buffer, grid } = await computeCloud(
      elem,
      object.depthSource,
      object.transform,
      thickness,
      settings,
      undefined,
      () => latestRuns.get(elem.id) === run,
    );
    const current = getInputs(elem);

    if (latestRuns.get(elem.id) !== run || current.depthSource !== inputs.depthSource || current.key !== inputs.key) {
      throw new PhotoTo3dCancelledError();
    }

    const batch = new history.BatchCommand('Update photo to 3D');

    setAttributes(batch, elem, { ...settingAttrs(settings), [PHOTO_TO_3D_ATTR.grid]: grid });
    applyPhotoPointCloud(elem.id, buffer, { parentCmd: batch });

    if (mode === 'new') {
      undoManager.addCommandToHistory(batch);
    } else if (mode === 'append') {
      // the step that made the cloud stale was recorded on the object (a resize) or on its layer (the
      // point spacing)
      const layer = getObjectLayer(elem)?.elem;

      undoManager.appendCommandToLast(batch, batch.getText(), layer ? [elem, layer] : elem);
    }
  } finally {
    // a newer computation keeps the object busy until it ends
    if (latestRuns.get(elem.id) === run) {
      latestRuns.delete(elem.id);
      setBusy(elem.id, false);
    }
  }

  return true;
};

const findStale = (): SVGImageElement[] =>
  Array.from(document.querySelectorAll<SVGImageElement>(`#svgcontent image[${PHOTO_TO_3D_ATTR.marker}]`)).filter(
    isPhotoTo3dStale,
  );

/** Resolves once no point cloud is being computed. */
const waitForIdle = (): Promise<void> =>
  new Promise((resolve) => {
    if (usePhotoTo3dBusy.getState().ids.length === 0) {
      resolve();

      return;
    }

    const unsubscribe = usePhotoTo3dBusy.subscribe(({ ids }) => {
      if (ids.length > 0) return;

      unsubscribe();
      resolve();
    });
  });

/**
 * Bring every photo-to-3D point cloud up to date before a job is sent: wait for the ones being
 * computed (a value just typed in the options panel, a resize just made), then recompute the stale
 * ones. A cloud that cannot be computed throws, so the job fails rather than sending an old cloud
 * that no longer matches the object.
 */
export const refreshStalePhotoTo3d = async (): Promise<void> => {
  await waitForIdle();

  for (const elem of findStale()) {
    await updatePhotoTo3d(elem, {}, 'none');
  }
};

/** A resize or a spacing change settles before the point cloud follows it. */
export const STALE_DELAY_MS = 500;

/**
 * Keep the point clouds current while the 3D canvas is mounted: once a layer's point spacing or an
 * object's size has settled, every stale cloud is recomputed and folded into the step that made it
 * stale. The spacing is edited on the layer tab, where no object panel is mounted, so a component of
 * the selected object could not do this. An object whose cloud is still being computed waits for it.
 * A grid the cloud could not be computed on (too many points) is reported once and left alone until
 * the spacing or the size changes again; the cloud stays stale and is tried once more before a job.
 * @returns a function that stops watching
 */
export const watchStalePhotoTo3d = (): (() => void) => {
  let timer: null | ReturnType<typeof setTimeout> = null;
  const failed = new Map<SVGImageElement, string>();

  const refresh = (mode: 'append' | 'none' = 'append') => {
    timer = null;

    const { ids: busy } = usePhotoTo3dBusy.getState();

    const stale = findStale();

    // Returning to a matching grid requires no job but clears a past
    // failure, so changing back to the failed spacing retries normally.
    for (const elem of failed.keys()) {
      if (failed.get(elem) !== getCurrentGrid(elem) || !elem.isConnected || !isPhotoTo3dStale(elem)) {
        failed.delete(elem);
      }
    }

    stale
      .map((elem) => ({ elem, grid: getCurrentGrid(elem) as string }))
      .filter(({ elem, grid }) => !busy.includes(elem.id) && failed.get(elem) !== grid)
      .forEach(async ({ elem, grid }) => {
        try {
          await updatePhotoTo3d(elem, {}, mode);
          failed.delete(elem);
        } catch (error) {
          if (error instanceof PhotoTo3dCancelledError) return;

          failed.set(elem, grid);
          alertPhotoTo3dError(error);
        }
      });
  };
  const schedule = () => {
    if (timer) clearTimeout(timer);

    timer = setTimeout(refresh, STALE_DELAY_MS);
  };

  // A reopened project may already have a stale grid. No user command
  // caused this initial check, so keep it out of the undo stack.
  timer = setTimeout(() => refresh('none'), STALE_DELAY_MS);

  const observer = new MutationObserver(schedule);

  observer.observe(document.getElementById('svgcontent') ?? document.body, {
    attributeFilter: [attributeMap.stlPointSpacing],
    attributes: true,
    subtree: true,
  });

  const unsubscribeObjects = useStlStore.subscribe((state, previous) => {
    if (state.objects !== previous.objects) schedule();
  });
  // a cloud that was busy when its turn came is looked at again once the computation is over
  const unsubscribeBusy = usePhotoTo3dBusy.subscribe((state, previous) => {
    if (state.ids.length < previous.ids.length) schedule();
  });

  return () => {
    observer.disconnect();
    unsubscribeObjects();
    unsubscribeBusy();

    if (timer) clearTimeout(timer);
  };
};
