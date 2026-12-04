import constant from '@core/app/actions/beambox/constant';
import exportFuncs from '@core/app/actions/beambox/export-funcs';
import { BLACK_PIXEL_PNG, BLACK_PIXEL_THRESHOLD } from '@core/app/components/dialogs/MaterialTestGeneratorPanel/constants';
import { getTextSetting } from '@core/app/components/dialogs/MaterialTestGeneratorPanel/TextSetting';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { EngraveDpiValue } from '@core/app/constants/resolutions';
import { valueDpiMap } from '@core/app/constants/resolutions';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import createNewText from '@core/app/svgedit/text/createNewText';
import { getStorage, setStorage } from '@core/app/stores/storageStore';
import workareaManager from '@core/app/svgedit/workarea';
import { applyModuleBaseConfig, writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { createLayer } from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { ConfigKey } from '@core/interfaces/ILayerConfig';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import type { Point } from './machine';
import type { Head } from './types';
import type { CouponSpec } from './constants';
import { engraveOrder, rowOf } from './utils/coupon';
import type { CouponPlan } from './utils/coupon';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const { dpmm } = constant;
/** Parameter keys of a coupon axis that are layer settings, by the name the layer config uses. */
const LAYER_KEYS: Record<string, Extract<ConfigKey, 'dottingTime' | 'frequency' | 'power' | 'pulseWidth' | 'speed'>> = {
  dottingTime: 'dottingTime',
  frequency: 'frequency',
  // a layer has one power: the dot tests and the line tests each write theirs to it
  linePower: 'power',
  power: 'power',
  pulseWidth: 'pulseWidth',
  speed: 'speed',
};

const canvasOf = (width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
  const canvas = document.createElement('canvas');

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);

  return { canvas, ctx };
};

/** One gray all over; `percent` 100 is black. */
const grayImage = (percent: number): string => {
  const { canvas, ctx } = canvasOf(8, 8);
  const level = Math.round(255 * (1 - Math.min(100, Math.max(0, percent)) / 100));

  ctx.fillStyle = `rgb(${level},${level},${level})`;
  ctx.fillRect(0, 0, 8, 8);

  return canvas.toDataURL('image/png');
};

/** 5 x 7 dot letters, for the line of text under a strip's bars: just the ones "The Quick hold dull" needs. */
const GLYPHS: Record<string, string[]> = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  c: ['00000', '00000', '01110', '10000', '10000', '10001', '01110'],
  d: ['00001', '00001', '01101', '10011', '10001', '10001', '01111'],
  e: ['00000', '00000', '01110', '10001', '11111', '10000', '01110'],
  h: ['10000', '10000', '10110', '11001', '10001', '10001', '10001'],
  i: ['00100', '00000', '01100', '00100', '00100', '00100', '01110'],
  k: ['10000', '10000', '10010', '10100', '11000', '10100', '10010'],
  l: ['01100', '00100', '00100', '00100', '00100', '00100', '01110'],
  o: ['00000', '00000', '01110', '10001', '10001', '10001', '01110'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  u: ['00000', '00000', '10001', '10001', '10001', '10011', '01101'],
};
const STRIP_TEXT = 'The Quick hold dull';

/**
 * Bars of a strip, mm from its left edge: [start, width]. Two wide ones and two narrow ones, because the
 * exporter treats a row of dots by its length: 20 dots or more is a long run (its last dots are only visited),
 * fewer a short one (it waits on its last dot). At 40 % and 500 DPI a row of a 4 mm bar has about 31 dots and
 * one of a 1 mm bar about 8, so each kind is plainly one or the other (a 2 mm bar, about 16, was all short; a
 * 3 mm one, about 24, would be now this, now that). Blanks of 4 and 8 mm follow the wide bars, where a trail
 * has room to show and to end; 2 mm separates the narrow ones.
 */
export const STRIP_BARS: Array<[number, number]> = [
  [0, 4],
  [8, 4],
  [20, 1],
  [23, 1],
];

/**
 * The layout of test63 with test115's line of text, 20 px to the mm. Top 5 mm: bars of 40 % gray (STRIP_BARS).
 * Below, the text in black, a letter 5 x 7 pixels of 0.2 mm: short runs, each letter starting after a gap,
 * which is where a weak run start and an overdone run end show first.
 */
const stripImage = (widthMm: number, heightMm: number): string => {
  const scale = 20;
  const { canvas, ctx } = canvasOf(Math.round(widthMm * scale), Math.round(heightMm * scale));

  ctx.fillStyle = 'rgb(153,153,153)';
  STRIP_BARS.forEach(([x, width]) => ctx.fillRect(x * scale, 0, width * scale, 5 * scale));
  ctx.fillStyle = '#000';

  const pixel = 4; // 0.2 mm
  const top = Math.round(5.6 * scale);

  [...STRIP_TEXT].forEach((char, n) => {
    (GLYPHS[char] ?? GLYPHS[' ']).forEach((line, r) => {
      [...line].forEach((bit, c) => {
        if (bit === '1') ctx.fillRect((n * 6 + c) * pixel, top + r * pixel, pixel, pixel);
      });
    });
  });

  return canvas.toDataURL('image/png');
};

/**
 * Thin vertical lines `gapMm` apart on white, 20 px to the mm, each 0.1 mm wide: at any resolution a line is
 * a column of single dots, and every one of them is reached by a jump of about the spacing.
 */
const fenceImage = (sizeMm: number, gapMm: number): string => {
  const scale = 20;
  const size = Math.round(sizeMm * scale);
  const { canvas, ctx } = canvasOf(size, size);
  const step = Math.max(4, Math.round(gapMm * scale));

  ctx.fillStyle = '#000';

  for (let x = 0; x + 2 <= size; x += step) ctx.fillRect(x, 0, 2, size);

  return canvas.toDataURL('image/png');
};

const imageSize = (href: string): Promise<{ height: number; width: number }> =>
  new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => resolve({ height: image.naturalHeight, width: image.naturalWidth });
    image.onerror = () => reject(new Error('圖片讀不出來'));
    image.src = href;
  });

/**
 * Engraves nothing: draws a grid coupon on the editor canvas the way the material test generator does (one
 * layer per cell, an image the head dots or runs as lines), converts the canvas through the product's own
 * export, and takes everything off the canvas again. The canvas has to be empty beforehand -- whatever else
 * is on it would be part of the task.
 *
 * Layers are engraved last-created first. So the cells are created in reverse -- the job then goes through
 * the grid as it reads, row by row from the top left, where the axes put the weakest cell, and can be stopped
 * before it reaches a setting the material does not stand --
 * and the warm-up block, which only exists to absorb a job's first list coming out without light, is created
 * last. (Read from the exporter's layer loop, not yet seen on a machine.) Cells marked `skipped` are left out.
 */
export const generateCouponTask = async ({
  cellKind,
  colLabels = true,
  devSettings = {},
  fileOrigin,
  fixed = {},
  direction,
  head,
  picture,
  plan,
  rows,
  tileMm,
  title,
}: {
  cellKind: CouponSpec['cellKind'];
  /** whether this job engraves the column letters (a coupon run as several jobs gets them once) */
  colLabels?: boolean;
  /** every job setting this export runs with (exportPresets couponDevSettings); the stored developer settings are set aside */
  devSettings?: Record<string, unknown>;
  fileOrigin: Point;
  /** values every cell shares: what earlier tests chose */
  fixed?: Record<string, number>;
  /** how rows are swept: one way left to right, one way right to left, or alternately; the layer's default when not given */
  direction?: 'both' | 'lr' | 'rl';
  head: Head;
  /** the tester's image for a 'picture' coupon, as a data URL */
  picture?: string;
  plan: CouponPlan;
  /** engrave only these rows (1-based); the others belong to other jobs of the same coupon */
  rows?: number[];
  /** side of one frame of a 'frames' coupon, mm */
  tileMm?: number;
  title: string;
}): Promise<{ task: Blob; timeCostS: number }> => {
  const module = head === 'GALVO_CO2' ? LayerModule.GALVO_CO2 : LayerModule.GALVO_MOPA;
  const batchCmd = new history.BatchCommand('Parameter Test Coupon');
  const px = (mm: number): number => mm * dpmm;
  const newLayer = (name: string): Element => {
    const { layer } = createLayer(name, { initConfig: true, parentCmd: batchCmd });

    writeDataLayer(layer, 'module', module);
    applyModuleBaseConfig(layer, module, { parentCmd: batchCmd });

    return layer;
  };
  const writeValues = (layer: Element, values: Record<string, number>): void => {
    Object.entries(values).forEach(([key, value]) => {
      // the layer keeps its resolution as a named step; a value that is not one of them is left alone
      if (key === 'dpi' && valueDpiMap[value as EngraveDpiValue]) writeDataLayer(layer, 'dpi', valueDpiMap[value as EngraveDpiValue]);
      else if (LAYER_KEYS[key]) writeDataLayer(layer, LAYER_KEYS[key], value);
    });

    // Job settings a cell varies go on its layer as overrides, which the exporter applies on top of the job's
    // (swiftray galvo-layer-overrides.h). The attribute lives only as long as the coupon is on the canvas.
    const overrides = Object.fromEntries(
      Object.entries(values)
        .filter(([key]) => key.startsWith('galvo_'))
        // the exporter reads a switch only from a JSON boolean
        .map(([key, value]) => [key, key === 'galvo_start_comp' ? Boolean(value) : value]),
    );

    if (Object.keys(overrides).length) layer.setAttribute('data-galvoOverrides', JSON.stringify(overrides));
  };
  const addImage = (href: string, x: number, y: number, width: number, height: number, shading: boolean): void => {
    const image = svgCanvas.addSvgElementFromJson({
      attr: {
        'data-ratiofixed': true,
        // dithered -> one dot per dark pixel at the layer's dotting time; binarised -> line runs at its speed
        'data-shading': shading,
        // A shaded image keeps only what is darker than its threshold (helpers/grayscale.ts): 254, the value the
        // editor gives a gradient image, keeps every gray; 128 would turn everything lighter than mid gray white.
        'data-threshold': shading ? 254 : BLACK_PIXEL_THRESHOLD,
        height: px(height),
        id: svgCanvas.getNextId(),
        origImage: href,
        preserveAspectRatio: 'none',
        style: 'pointer-events:inherit',
        width: px(width),
        x: px(fileOrigin.x + x),
        y: px(fileOrigin.y + y),
      },
      curStyles: false,
      element: 'image',
    });

    svgCanvas.setHref(image, href);
  };
  const addBlock = (x: number, y: number, size: number): void => addImage(BLACK_PIXEL_PNG, x, y, size, size, cellKind !== 'lines' && cellKind !== 'frames');
  const strip = cellKind === 'strip' ? stripImage(plan.cellMm, plan.cellHeightMm) : '';
  const pictureSize = cellKind === 'picture' ? await imageSize(picture ?? '') : null;
  const addCell = (cell: CouponPlan['cells'][number]): void => {
    const size = plan.cellMm;

    if (cellKind === 'strip') addImage(strip, cell.x, cell.y, size, plan.cellHeightMm, true);
    else if (cellKind === 'fence') addImage(fenceImage(size, cell.values.lineGap ?? 1), cell.x, cell.y, size, size, true);
    else if (cellKind === 'gray') {
      addImage(grayImage(Object.values(cell.values).reduce((sum, v) => sum + v, 0)), cell.x, cell.y, size, size, true);
    } else if (cellKind === 'picture' && pictureSize) {
      // as large as the cell takes it, its proportions kept, in the middle
      const k = size / Math.max(pictureSize.width, pictureSize.height);
      const [w, h] = [pictureSize.width * k, pictureSize.height * k];

      addImage(picture!, cell.x + (size - w) / 2, cell.y + (size - h) / 2, w, h, true);
    } else addBlock(cell.x, cell.y, size);
  };
  // the coupon's own axes say nothing to a layer where they are not settings (a gray, a picture)
  const cellValues = (values: Record<string, number>): Record<string, number> =>
    cellKind === 'gray' || cellKind === 'picture' ? {} : values;

  try {
    const mine = plan.cells.filter((c) => !rows || rows.includes(rowOf(c)));
    // as the grid reads; the axes run weakest first, a gray ladder light to dark
    const order = engraveOrder(mine);

    if (!order.length) throw new Error('試片上沒有要打的格子');

    // Four outlines of one tile each, side by side, a layer apiece: an object that fits a field is engraved
    // from one park, so each frame is drawn from its own centre and a shared edge is drawn twice. In each
    // corner of each frame a block run as lines, 3 mm in: where the four frames meet, four corners of the lens.
    if (cellKind === 'frames') {
      const tile = tileMm ?? plan.cellMm / 2;
      const [cell] = order;
      const block = 4;
      const inset = 3;

      // last created is engraved first: top left, top right, bottom left, bottom right
      [
        [1, 1],
        [0, 1],
        [1, 0],
        [0, 0],
      ].forEach(([i, j]) => {
        const layer = newLayer(`${title} frame ${i}${j}`);
        const [x, y] = [cell.x + i * tile, cell.y + j * tile];

        writeValues(layer, { ...fixed, ...cell.values });
        svgCanvas.addSvgElementFromJson({
          attr: {
            fill: 'none',
            'fill-opacity': 0,
            height: px(tile),
            id: svgCanvas.getNextId(),
            opacity: 1,
            stroke: '#000',
            width: px(tile),
            x: px(fileOrigin.x + x),
            y: px(fileOrigin.y + y),
          },
          curStyles: false,
          element: 'rect',
        });
        [inset, tile - inset - block].forEach((dx) => {
          [inset, tile - inset - block].forEach((dy) => addBlock(x + dx, y + dy, block));
        });
      });
    }

    (cellKind === 'frames' ? [] : [...order].reverse()).forEach((cell) => {
      const layer = newLayer(`${title} ${cell.id}`);

      writeValues(layer, { ...fixed, ...cellValues(cell.values) });

      // the layer's One Way Engraving and Reverse Direction, which the exporter follows for a galvo raster too
      if (direction) {
        writeDataLayer(layer, 'oneWayEngraving', direction !== 'both');
        writeDataLayer(layer, 'oneWayEngravingReverse', direction === 'rl');
      }
      addCell(cell);
    });

    const labelLayer = newLayer(`${title} labels`);
    const textSetting = getTextSetting(workareaManager.model, module);

    writeDataLayer(labelLayer, 'power', textSetting.power);
    writeDataLayer(labelLayer, 'speed', textSetting.speed);
    const rowLabels = plan.rowLabels.filter((_, r) => !rows || rows.includes(r + 1));

    // one picture needs no lettering
    (cellKind === 'picture' || cellKind === 'frames' ? [] : [...(colLabels ? plan.colLabels : []), ...rowLabels]).forEach(({ text, x, y }) => {
      // text is placed by its baseline's left end; a 30 px letter is about 2 mm wide and 2.2 mm tall
      createNewText(px(fileOrigin.x + x - 1), px(fileOrigin.y + y + 1.1), {
        addToHistory: false,
        fill: '#000',
        fontSize: 30,
        isDefaultFont: true,
        text,
      });
    });

    // the first cell's values: the weak corner of the grid
    const warmupLayer = newLayer(`${title} warm-up`);

    writeValues(warmupLayer, { ...fixed, ...cellValues(order[0].values) });

    // top left of the coupon; a later job of the same coupon has its own, under its row number
    // On the CO2 head a solid block of dots comes out stronger than anything a picture has (pictures are
    // engraved in several passes, the rows further apart in time), so its warm-up block is dotted at 40 %.
    // A coupon run as lines keeps the solid block: a gray would be binarised away.
    const lines = cellKind === 'lines' || cellKind === 'frames';
    const addWarmup = (x: number, y: number, size: number): void =>
      head === 'GALVO_CO2' && !lines ? addImage(grayImage(40), x, y, size, size, true) : addBlock(x, y, size);

    if (!rows || rows.includes(1)) addWarmup(plan.warmup.x, plan.warmup.y, plan.warmup.size);
    else addWarmup(0, Math.min(...mine.map((c) => c.y)) + plan.cellHeightMm - 1.5, 1.5);
    layerManager.identifyLayers();

    // The coupon's own job settings stand in for the stored developer settings for this one export.
    const stored = getStorage('galvo-dev-settings');

    try {
      setStorage('galvo-dev-settings', devSettings as typeof stored);

      const { fcodeBlob, fileTimeCost } = await exportFuncs.getFcode();

      if (!fcodeBlob) throw new Error('試片檔產生失敗');

      return { task: fcodeBlob, timeCostS: fileTimeCost };
    } finally {
      setStorage('galvo-dev-settings', stored);
    }
  } finally {
    batchCmd.unapply();
    layerManager.identifyLayers();
  }
};
