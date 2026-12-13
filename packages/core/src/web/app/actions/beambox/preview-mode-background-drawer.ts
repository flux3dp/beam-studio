import Constant from '@core/app/actions/beambox/constant';
import { getAddOnInfo } from '@core/app/constants/addOn';
import NS from '@core/app/constants/namespaces';
import type { PreviewPhotoTime } from '@core/app/stores/cameraPreview';
import { setCameraPreviewState, useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import {
  clearBackgroundImage,
  getBackgroundUrl,
  setBackgroundImage,
  setMaskImage,
} from '@core/app/svgedit/canvasBackground';
import workareaManager from '@core/app/svgedit/workarea';
import { getAbsRect } from '@core/helpers/boundary-helper';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getOS } from '@core/helpers/getOS';
import i18n from '@core/helpers/i18n';
import { loadPreviewImage, previewCanvasBlob } from '@core/helpers/image/previewImage';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { CameraParameters } from '@core/interfaces/Camera';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const canvasEventEmitter = eventEmitterFactory.createEventEmitter('canvas');
const IOS_CANVAS_LIMIT = 16777216;

class PreviewModeBackgroundDrawer {
  private hybridDescText?: SVGTextElement;
  private rotaryPreviewBoundaryText?: SVGTextElement;
  private previewDescText?: SVGTextElement;
  private openBottomDescText?: SVGTextElement;
  private _isFullWorkareaDrawn = false;

  protected canvas: HTMLCanvasElement;
  protected canvasRatio = 1;
  protected cameraCanvasUrl: string;
  protected coordinates: { maxX: number; maxY: number; minX: number; minY: number };
  protected cameraOffset: CameraParameters | null;
  private isSessionOpen = false;
  private generation = 0;
  private pendingDraw: Promise<void> = Promise.resolve();

  // Preserve capture order without detaching draw failures from the request that started them.
  private queueDraw = (draw: (isCurrent: () => boolean) => Promise<void>) => {
    const generation = this.generation;
    const isCurrent = () => generation === this.generation;
    const result = this.pendingDraw.then(async () => {
      if (!isCurrent()) return;

      try {
        await draw(isCurrent);
      } catch (error) {
        // A stale rejection would make the preview controller end the new session.
        if (isCurrent()) throw error;
      }
    });

    // Only the queue recovers here. The caller receives the original result, including any failure.
    this.pendingDraw = result.catch(() => {});

    return result;
  };

  private invalidateDraws = () => {
    this.generation += 1;
    this.pendingDraw = Promise.resolve();
  };

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvasRatio = 1;
    this.cameraCanvasUrl = '';
    this.coordinates = { maxX: 0, maxY: 0, minX: 10000, minY: 10000 };
    this.cameraOffset = null;

    this.updateCanvasSize();
    canvasEventEmitter.on('model-changed', this.updateCanvasSize);
    useStorageStore.subscribe(
      (state) => state['active-lang'],
      () => this.updateLang(),
    );
  }

  private updateRatio() {
    const { modelHeight, width } = workareaManager;

    // if is IOS system (web version), set ratio for canvas limit
    if (navigator.maxTouchPoints > 1 && getOS() === 'MacOS') {
      if (width * modelHeight > IOS_CANVAS_LIMIT) {
        this.canvasRatio = Math.floor(1000 * Math.sqrt(IOS_CANVAS_LIMIT / (width * modelHeight))) / 1000;
      }
    }
  }

  private updateLang = () => {
    const lang = i18n.lang.beambox.left_panel;

    if (this.rotaryPreviewBoundaryText) {
      this.rotaryPreviewBoundaryText.textContent = lang.unpreviewable_area;
    }

    if (this.previewDescText) {
      this.previewDescText.textContent = lang.unpreviewable_area;
    }

    if (this.hybridDescText) {
      this.hybridDescText.textContent = lang.diode_blind_area;
    }

    if (this.openBottomDescText) {
      this.openBottomDescText.textContent = lang.borderless_blind_area;
    }
  };

  start(cameraOffset?: CameraParameters) {
    if (cameraOffset) {
      this.cameraOffset = cameraOffset;
    } else {
      this.cameraOffset = null;
    }

    const currentCanvasRatio = this.canvasRatio;

    this.updateRatio();

    if (!useGlobalPreferenceStore.getState()['keep-preview-result'] || currentCanvasRatio !== this.canvasRatio) {
      this.updateCanvasSize();
    } else {
      this.invalidateDraws();
    }

    this.isSessionOpen = true;
  }

  end() {
    this.invalidateDraws();
    this.isSessionOpen = false;
  }

  /** Auto full-area previews can arrive outside a manual session. Takes ownership of both exposure URLs. */
  async drawFullWorkarea(
    imgUrl: string,
    {
      capturedAt = Date.now(),
      isCancelled,
      maskUrl,
    }: {
      capturedAt?: number;
      isCancelled?: () => boolean;
      maskUrl?: string;
    } = {},
  ): Promise<boolean> {
    const generation = this.generation;
    const isCurrent = () => generation === this.generation && !isCancelled?.();
    let drawn = false;

    try {
      await this.queueDraw(async () => {
        if (!isCurrent()) return;

        const blob = await this.preprocessFullWorkareaImg(imgUrl, isCurrent);

        if (!blob || !isCurrent()) return;

        this.drawBlobToBackground(blob, { capturedAt, type: 'replace' }, maskUrl);
        drawn = true;
      });
    } finally {
      URL.revokeObjectURL(imgUrl);

      if (!drawn && maskUrl) URL.revokeObjectURL(maskUrl);
    }

    if (!drawn) return false;

    // Keep the existing settling interval before a preview consumer reads the SVG background.
    await new Promise<void>((resolve) => setTimeout(resolve, 1000));

    return isCurrent();
  }

  /**
   * drawImageToCanvas
   * @param sourceCanvas
   * @param x x center in px
   * @param y y center in px
   * @param opts {
   *   @param opacityMerge: boolean whether to merge the image overlapping part with opacity
   *   @param callback: () => void callback function after the image is drawn
   *   @param capturedAt: when the camera photo was taken (ms); omit for non-photo draws (masks, recomposites),
   *     which leave the preview photo time unchanged
   * }
   */
  drawImageToCanvas = async (
    sourceCanvas: HTMLCanvasElement,
    x: number,
    y: number,
    {
      callback,
      capturedAt,
      opacityMerge = false,
    }: { callback?: () => void; capturedAt?: number; opacityMerge?: boolean } = {},
  ): Promise<void> => {
    await this.queueDraw(async (isCurrent) => {
      if (!this.isSessionOpen) return;

      const { height, width } = sourceCanvas;
      const { canvasRatio } = this;
      const minX = (x - width / 2) * canvasRatio;
      const maxX = (x + width / 2) * canvasRatio;
      const minY = (y - height / 2) * canvasRatio;
      const maxY = (y + height / 2) * canvasRatio;

      if (maxX > this.coordinates.maxX) {
        this.coordinates.maxX = maxX;
      }

      if (minX < this.coordinates.minX) {
        this.coordinates.minX = Math.max(minX, 0);
      }

      if (maxY > this.coordinates.maxY) {
        this.coordinates.maxY = maxY;
      }

      if (minY < this.coordinates.minY) {
        this.coordinates.minY = Math.max(minY, 0);
      }

      if (!opacityMerge) {
        this.canvas.getContext('2d')!.drawImage(sourceCanvas, minX, minY, width * canvasRatio, height * canvasRatio);
      } else {
        if (canvasRatio < 1) {
          const scaledCanvas = document.createElement('canvas');

          scaledCanvas.width = width * canvasRatio;
          scaledCanvas.height = height * canvasRatio;

          const scaledContext = scaledCanvas.getContext('2d', { willReadFrequently: true })!;

          scaledContext.drawImage(sourceCanvas, 0, 0, width * canvasRatio, height * canvasRatio);

          sourceCanvas = scaledCanvas;
        }

        const sourceCtx = sourceCanvas.getContext('2d', { willReadFrequently: true })!;
        const sourceData = sourceCtx.getImageData(0, 0, width * canvasRatio, height * canvasRatio);
        const mainContext = this.canvas.getContext('2d', { willReadFrequently: true })!;
        const mainImageData = mainContext.getImageData(minX, minY, width * canvasRatio, height * canvasRatio);

        for (let i = 0; i < mainImageData.data.length; i += 4) {
          const imgA = sourceData.data[i + 3];
          const mainA = Math.min(mainImageData.data[i + 3], 255 - imgA);
          const newA = imgA + mainA;

          mainImageData.data[i + 3] = newA;

          if (newA > 0) {
            mainImageData.data[i] = (sourceData.data[i] * imgA + mainImageData.data[i] * mainA) / newA;
            mainImageData.data[i + 1] = (sourceData.data[i + 1] * imgA + mainImageData.data[i + 1] * mainA) / newA;
            mainImageData.data[i + 2] = (sourceData.data[i + 2] * imgA + mainImageData.data[i + 2] * mainA) / newA;
          }
        }
        mainContext.putImageData(mainImageData, minX, minY);
      }

      const blob = await previewCanvasBlob(this.canvas);

      if (!isCurrent()) return;

      this.drawBlobToBackground(blob, capturedAt === undefined ? undefined : { capturedAt, type: 'extend' });

      if (callback) setTimeout(callback, 1000);
    });
  };

  /**
   * change the size of the canvas (which also clear the canvas)
   */
  updateCanvasSize = () => {
    const { modelHeight, width } = workareaManager;

    this.clear();
    this.canvas.width = Math.round(width * this.canvasRatio);
    this.canvas.height = Math.round(modelHeight * this.canvasRatio);
    this.resetBoundary();
  };

  resetBoundary() {
    const previewBoundary = document.getElementById('previewBoundary');

    if (previewBoundary) {
      previewBoundary.remove();
      this.drawBoundary();
    }
  }

  setTextStyle(text: SVGTextElement) {
    text.setAttribute('font-weight', 'bold');
    text.setAttribute('fill', '#fff');
    text.setAttribute('stroke', '#666');
    text.setAttribute('stroke-width', '5');
    text.setAttribute('paint-order', 'stroke');
  }

  drawBoundary() {
    const boundaryGroup = document.createElementNS(NS.SVG, 'g');
    const fixedSizeSvg = document.getElementById('fixedSizeSvg');
    const { expansion, height, maxY, minY, modelHeight, width } = workareaManager;

    if (!fixedSizeSvg) {
      return;
    }

    boundaryGroup.id = 'previewBoundary';
    boundaryGroup.setAttribute('style', 'pointer-events:none');
    fixedSizeSvg.insertBefore(boundaryGroup, fixedSizeSvg.firstChild);

    const d = getAbsRect(0, minY, width, 0) + getAbsRect(0, modelHeight, width, maxY);

    if (d) {
      const rotaryPreviewBoundary = document.createElementNS(NS.SVG, 'path');

      rotaryPreviewBoundary.setAttribute('d', d);
      rotaryPreviewBoundary.setAttribute('fill', '#CCC');
      rotaryPreviewBoundary.setAttribute('fill-opacity', '0.4');
      boundaryGroup.appendChild(rotaryPreviewBoundary);

      const rotaryPreviewBoundaryText = document.createElementNS(NS.SVG, 'text') as SVGTextElement;

      rotaryPreviewBoundaryText.setAttribute('font-size', expansion[1] ? '400' : '100');
      rotaryPreviewBoundaryText.textContent = i18n.lang.beambox.left_panel.unpreviewable_area;
      this.setTextStyle(rotaryPreviewBoundaryText);
      boundaryGroup.appendChild(rotaryPreviewBoundaryText);

      const { height: textH, width: textW } = rotaryPreviewBoundaryText.getBBox();
      const x = (width - textW) / 2;
      const y = expansion[1] ? height - (expansion[1] - textH) / 2 : (textH - expansion[0]) / 2;

      rotaryPreviewBoundaryText.setAttribute('x', x.toString());
      rotaryPreviewBoundaryText.setAttribute('y', y.toString());
      this.rotaryPreviewBoundaryText = rotaryPreviewBoundaryText;
    }

    if (this.cameraOffset) {
      const color = 'rgba(204,204,204,0.8)';
      const stripeColor = 'rgba(102,102,102,0.8)';
      const stripeWidth = 60;
      const uncapturabledHeight =
        this.cameraOffset.y * Constant.dpmm - (Constant.camera.imgHeight * this.cameraOffset.scaleRatioY) / 2;
      const borderTop = document.createElementNS(NS.SVG, 'rect');
      const borderPattern = document.createElementNS(NS.SVG, 'pattern');
      const patternRect = document.createElementNS(NS.SVG, 'rect');
      const patternLine = document.createElementNS(NS.SVG, 'line');
      const descText = document.createElementNS(NS.SVG, 'text');

      borderPattern.id = 'border-pattern';
      borderPattern.setAttribute('width', stripeWidth.toString());
      borderPattern.setAttribute('height', stripeWidth.toString());
      borderPattern.setAttribute('patternUnits', 'userSpaceOnUse');
      borderPattern.setAttribute('patternTransform', 'rotate(45 100 100)');

      patternRect.id = 'pattern-rect';
      patternRect.setAttribute('width', stripeWidth.toString());
      patternRect.setAttribute('height', stripeWidth.toString());
      patternRect.setAttribute('fill', color);

      patternLine.id = 'pattern-line';
      patternLine.setAttribute('x1', '0');
      patternLine.setAttribute('y1', '0');
      patternLine.setAttribute('x2', '0');
      patternLine.setAttribute('y2', stripeWidth.toString());
      patternLine.setAttribute('stroke', stripeColor);
      patternLine.setAttribute('stroke-width', stripeWidth.toString());
      patternLine.setAttribute('patternUnits', 'userSpaceOnUse');

      borderTop.setAttribute('width', width.toString());
      borderTop.setAttribute('height', uncapturabledHeight.toString());
      borderTop.setAttribute('x', '0');
      borderTop.setAttribute('y', '0');
      borderTop.setAttribute('fill', 'url(#border-pattern)');

      descText.setAttribute('font-size', '60');
      descText.setAttribute('x', ((uncapturabledHeight - 60) / 2).toString());
      descText.setAttribute('y', ((uncapturabledHeight + 60) / 2 - 10).toString());
      this.setTextStyle(descText as SVGTextElement);
      descText.textContent = i18n.lang.beambox.left_panel.unpreviewable_area;
      borderPattern.appendChild(patternRect);
      borderPattern.appendChild(patternLine);
      boundaryGroup.appendChild(borderTop);

      const documentState = useDocumentStore.getState();

      if (documentState['enable-diode'] && getAddOnInfo(workareaManager.model).hybridLaser) {
        const { hybridBorder, hybridDescText } = this.getHybridModulePreviewBoundary(uncapturabledHeight);

        boundaryGroup.appendChild(hybridBorder);
        boundaryGroup.appendChild(hybridDescText);
      } else if (documentState.borderless) {
        const { openBottomBoundary, openBottomDescText } = this.getOpenBottomModulePreviewBoundary(uncapturabledHeight);

        boundaryGroup.appendChild(openBottomBoundary);
        boundaryGroup.appendChild(openBottomDescText);
      }

      boundaryGroup.appendChild(borderPattern);
      boundaryGroup.appendChild(descText);
      this.previewDescText = descText;
    }
  }

  clearBoundary() {
    document.getElementById('previewBoundary')?.remove();
  }

  get isFullWorkareaDrawn() {
    return this._isFullWorkareaDrawn;
  }

  isClean() {
    return this.cameraCanvasUrl === '';
  }

  clear() {
    this.invalidateDraws();
    this.resetCoordinates();
    this._isFullWorkareaDrawn = false;

    // A tile can have painted pixels before its first blob (and hence cameraCanvasUrl) exists.
    // Resetting the buffer avoids allocating a 2D context on an unused canvas at startup.
    const { width } = this.canvas;

    this.canvas.width = width;

    if (this.cameraCanvasUrl) {
      clearBackgroundImage();
      URL.revokeObjectURL(this.cameraCanvasUrl);
      this.cameraCanvasUrl = '';
    }

    setCameraPreviewState({ backgroundUrl: '', isClean: true, previewPhotoTime: undefined });
  }

  async getCameraCanvasUrl({ useCache = true }: { useCache?: boolean } = {}): Promise<string> {
    const generation = this.generation;
    const original = this.cameraCanvasUrl;
    const url = await getBackgroundUrl(this.canvas.width, this.canvas.height, { useCache });

    // Uncached reads feed a live operation (e.g. switching to region preview). A new session may
    // keep the same photo, but it must never inherit a pending operation from the previous session.
    if (!useCache && generation !== this.generation) {
      if (url && url !== original) URL.revokeObjectURL(url);

      throw new Error('Camera preview changed');
    }

    return url;
  }

  /**
   * Whether a polygon (workarea px) runs along canvas that has never been previewed, i.e. the
   * object it outlines is cut off by the edge of the previewed area. One readback of the polygon's
   * bbox, then the alpha is sampled every `step` px along each edge in a 5×5 window so a boundary
   * that coincides with the preview edge is caught.
   */
  isPolygonCutByPreviewEdge = (polygon: Array<[number, number]>, step = 10): boolean => {
    const ctx = this.canvas.getContext('2d');

    if (!ctx || polygon.length < 2) return false;

    const ratio = this.canvasRatio;
    const bounds = polygon.reduce(
      (acc, [x, y]) => ({
        maxX: Math.max(acc.maxX, x * ratio),
        maxY: Math.max(acc.maxY, y * ratio),
        minX: Math.min(acc.minX, x * ratio),
        minY: Math.min(acc.minY, y * ratio),
      }),
      { maxX: -Infinity, maxY: -Infinity, minX: Infinity, minY: Infinity },
    );
    const x0 = Math.max(0, Math.floor(bounds.minX) - 2);
    const y0 = Math.max(0, Math.floor(bounds.minY) - 2);
    const x1 = Math.min(this.canvas.width, Math.ceil(bounds.maxX) + 3);
    const y1 = Math.min(this.canvas.height, Math.ceil(bounds.maxY) + 3);
    const w = x1 - x0;
    const h = y1 - y0;

    if (w < 1 || h < 1) return false;

    const { data } = ctx.getImageData(x0, y0, w, h);
    const isTransparentNear = (px: number, py: number): boolean => {
      const cx = Math.round(px * ratio) - x0;
      const cy = Math.round(py * ratio) - y0;

      for (let y = Math.max(0, cy - 2); y <= Math.min(h - 1, cy + 2); y++) {
        for (let x = Math.max(0, cx - 2); x <= Math.min(w - 1, cx + 2); x++) {
          if (data[(y * w + x) * 4 + 3] < 128) return true;
        }
      }

      return false;
    };

    for (let i = 0; i < polygon.length; i++) {
      const [ax, ay] = polygon[i];
      const [bx, by] = polygon[(i + 1) % polygon.length];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));

      for (let k = 0; k < n; k++) {
        if (isTransparentNear(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n)) return true;
      }
    }

    return false;
  };

  /**
   * Crop of the accumulated preview canvas; the rect is in workarea canvas px
   * and clamped to the canvas bounds. Reads the canvas directly, so the crop
   * reflects a just-drawn capture even before the background url updates.
   * @returns the crop as a png blob, the clamped crop origin `x`/`y` in
   * workarea px, and `ratio` = blob px per workarea px (the canvasRatio,
   * below 1 only when the canvas is downscaled on iOS)
   */
  getCanvasCrop = (
    x: number,
    y: number,
    width: number,
    height: number,
  ): Promise<null | { blob: Blob; ratio: number; x: number; y: number }> => {
    const ratio = this.canvasRatio;
    const left = Math.max(0, Math.round(x * ratio));
    const top = Math.max(0, Math.round(y * ratio));
    const right = Math.min(this.canvas.width, Math.round((x + width) * ratio));
    const bottom = Math.min(this.canvas.height, Math.round((y + height) * ratio));

    if (right - left < 1 || bottom - top < 1) return Promise.resolve(null);

    const cropCanvas = document.createElement('canvas');

    cropCanvas.width = right - left;
    cropCanvas.height = bottom - top;
    cropCanvas
      .getContext('2d')!
      .drawImage(this.canvas, left, top, right - left, bottom - top, 0, 0, right - left, bottom - top);

    return new Promise((resolve) => {
      cropCanvas.toBlob((blob) => resolve(blob ? { blob, ratio, x: left / ratio, y: top / ratio } : null), 'image/png');
    });
  };

  getCoordinates() {
    return this.coordinates;
  }

  resetCoordinates() {
    this.coordinates.maxX = 0;
    this.coordinates.maxY = 0;
    this.coordinates.minX = 10000;
    this.coordinates.minY = 10000;
  }

  private updatePhotoTime = (capture?: { capturedAt: number; type: 'extend' | 'replace' }) => {
    if (!capture) return;

    const { capturedAt, type } = capture;
    const current = useCameraPreviewStore.getState().previewPhotoTime;
    let next: PreviewPhotoTime;

    if (type === 'replace' || current === undefined) {
      next = { first: capturedAt, last: capturedAt };
    } else if (current === 'unknown') {
      return;
    } else {
      next = { first: Math.min(current.first, capturedAt), last: Math.max(current.last, capturedAt) };
    }

    setCameraPreviewState({ previewPhotoTime: next });
  };

  private drawBlobToBackground = (
    blob: Blob,
    capture?: { capturedAt: number; type: 'extend' | 'replace' },
    maskUrl?: string,
  ) => {
    const url = URL.createObjectURL(blob);

    this._isFullWorkareaDrawn = capture?.type === 'replace';

    // Never combine the new light exposure with a previous capture's mask.
    if (this._isFullWorkareaDrawn) clearBackgroundImage();

    setBackgroundImage(url);

    if (maskUrl) setMaskImage(maskUrl, 'fbm2Camera');

    if (this.cameraCanvasUrl) URL.revokeObjectURL(this.cameraCanvasUrl);

    this.cameraCanvasUrl = url;
    setCameraPreviewState({ backgroundUrl: url, isClean: false });
    this.updatePhotoTime(capture);
    // notify progressive-preview listeners (e.g. the Print and Cut dialog)
    // each time a capture is drawn; the url is revoked on the next draw
    canvasEventEmitter.emit('preview-background-updated', this.cameraCanvasUrl);
  };

  setCanvasUrl = async (url: string, opts?: { loadToCanvas?: boolean }): Promise<void> => {
    // Unmasked getCameraCanvasUrl({ useCache: false }) borrows the current URL.
    if (url && url === this.cameraCanvasUrl) return;

    if (!url) throw new Error('Missing camera preview image');

    if (opts?.loadToCanvas) {
      const generation = this.generation;
      const previous = this.cameraCanvasUrl;
      const img = await loadPreviewImage(url);

      if (generation !== this.generation || previous !== this.cameraCanvasUrl) {
        throw new Error('Camera preview changed');
      }

      const ctx = this.canvas.getContext('2d');

      if (!ctx) throw new Error('Could not create camera preview canvas');

      // Replace all pixels, including transparency, only after the composite has decoded.
      ctx.save();
      try {
        ctx.globalCompositeOperation = 'copy';
        ctx.drawImage(img, 0, 0, this.canvas.width, this.canvas.height);
      } finally {
        ctx.restore();
      }
    }

    this.invalidateDraws();
    clearBackgroundImage();
    setBackgroundImage(url);

    if (this.cameraCanvasUrl) URL.revokeObjectURL(this.cameraCanvasUrl);

    this.cameraCanvasUrl = url;
    setCameraPreviewState({ backgroundUrl: url, isClean: false });

    // a recomposite keeps the time of the photos it is made of; imagery from nowhere has no known time
    if (useCameraPreviewStore.getState().previewPhotoTime === undefined) {
      setCameraPreviewState({ previewPhotoTime: 'unknown' });
    }
  };

  preprocessFullWorkareaImg = async (imgUrl: string, isCurrent: () => boolean): Promise<Blob | null> => {
    const img = await loadPreviewImage(imgUrl);

    if (!isCurrent()) return null;

    // Stage the new photo separately so an interrupted or failed encode cannot pollute the next region preview.
    const canvas = document.createElement('canvas');

    canvas.width = this.canvas.width;
    canvas.height = this.canvas.height;

    const ctx = canvas.getContext('2d');

    if (!ctx) throw new Error('Could not create camera preview canvas');

    const imageRatio = 10 / 5; // canvas dpmm / photo dpmm
    const width = img.naturalWidth * imageRatio;
    const height = img.naturalHeight * imageRatio;

    ctx.drawImage(img, 0, 0, width, height);

    const blob = await previewCanvasBlob(canvas);

    if (!isCurrent()) return null;

    this.canvas = canvas;
    this.coordinates = { maxX: width, maxY: height, minX: 0, minY: 0 };

    return blob;
  };

  getOpenBottomModulePreviewBoundary(uncapturabledHeight: number) {
    const svgdoc = document.getElementById('svgcanvas')!.ownerDocument;
    const openBottomBoundary = svgdoc.createElementNS(NS.SVG, 'rect');
    const openBottomDescText = svgdoc.createElementNS(NS.SVG, 'text');
    const { height, width } = workareaManager;

    svgCanvas.assignAttributes(openBottomBoundary, {
      fill: 'url(#border-pattern)',
      height,
      style: 'pointer-events:none',
      width: Constant.borderless.safeDistance.X * Constant.dpmm,
      x: width - Constant.borderless.safeDistance.X * Constant.dpmm,
      y: 0,
    });

    this.setTextStyle(openBottomDescText as SVGTextElement);
    svgCanvas.assignAttributes(openBottomDescText, {
      'font-size': 60,
      'text-anchor': 'end',
      x: width - (uncapturabledHeight - 60) / 2,
      y: (uncapturabledHeight + 60) / 2 - 10,
    });
    openBottomDescText.textContent = i18n.lang.beambox.left_panel.borderless_blind_area;
    this.openBottomDescText = openBottomDescText;

    return { openBottomBoundary, openBottomDescText };
  }

  getHybridModulePreviewBoundary(uncapturabledHeight: number) {
    const svgdoc = document.getElementById('svgcanvas')!.ownerDocument;
    const hybridBorder = svgdoc.createElementNS(NS.SVG, 'rect');
    const hybridDescText = svgdoc.createElementNS(NS.SVG, 'text') as SVGTextElement;
    const { height, width } = workareaManager;

    svgCanvas.assignAttributes(hybridBorder, {
      fill: 'url(#border-pattern)',
      height,
      style: 'pointer-events:none',
      width: Constant.diode.safeDistance.X * Constant.dpmm,
      x: width - Constant.diode.safeDistance.X * Constant.dpmm,
      y: 0,
    });
    svgCanvas.assignAttributes(hybridDescText, {
      'font-size': 60,
      style: 'pointer-events:none',
      'text-anchor': 'end',
      x: width - (uncapturabledHeight - 60) / 2,
      y: (uncapturabledHeight + 60) / 2 - 10,
    });
    this.setTextStyle(hybridDescText);
    hybridDescText.textContent = i18n.lang.beambox.left_panel.diode_blind_area;
    this.hybridDescText = hybridDescText;

    return { hybridBorder, hybridDescText };
  }
}

const previewModeBackgroundDrawer = new PreviewModeBackgroundDrawer();

export default previewModeBackgroundDrawer;
