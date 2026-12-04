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
import { TONE_DEFAULTS } from './constants';
import { COUPON_LAYOUT, engraveOrder } from './utils/coupon';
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

/**
 * Engraves nothing: draws a grid coupon on the editor canvas the way the material test generator does (one
 * layer per cell, an image the head dots or runs as lines), converts the canvas through the product's own
 * export, and takes everything off the canvas again. The canvas has to be empty beforehand -- whatever else
 * is on it would be part of the task.
 *
 * Layers are engraved last-created first. So the cells are created strongest first -- the job then works its
 * way up from the weakest cell, and can be stopped before it reaches a setting the material does not stand --
 * and the warm-up block, which only exists to absorb a job's first list coming out without light, is created
 * last. (Read from the exporter's layer loop, not yet seen on a machine.) Cells marked `skipped` are left out.
 */
export const generateCouponTask = async ({
  cellKind,
  fileOrigin,
  fixed = {},
  head,
  plan,
  title,
  tone = {},
}: {
  cellKind: 'dots' | 'lines';
  fileOrigin: Point;
  /** values every cell shares: what earlier tests chose */
  fixed?: Record<string, number>;
  head: Head;
  plan: CouponPlan;
  title: string;
  /** tone settings the record has measured (test 3-1); the rest stay at TONE_DEFAULTS */
  tone?: Partial<Record<keyof typeof TONE_DEFAULTS, number | string>>;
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
    const overrides = Object.fromEntries(Object.entries(values).filter(([key]) => key.startsWith('galvo_')));

    if (Object.keys(overrides).length) layer.setAttribute('data-galvoOverrides', JSON.stringify(overrides));
  };
  const addDots = (x: number, y: number, size: number): void => {
    const image = svgCanvas.addSvgElementFromJson({
      attr: {
        'data-ratiofixed': true,
        // dithered -> one dot per dark pixel at the layer's dotting time; binarised -> line runs at its speed
        'data-shading': cellKind === 'dots',
        'data-threshold': BLACK_PIXEL_THRESHOLD,
        height: px(size),
        id: svgCanvas.getNextId(),
        origImage: BLACK_PIXEL_PNG,
        preserveAspectRatio: 'none',
        style: 'pointer-events:inherit',
        width: px(size),
        x: px(fileOrigin.x + x),
        y: px(fileOrigin.y + y),
      },
      curStyles: false,
      element: 'image',
    });

    svgCanvas.setHref(image, BLACK_PIXEL_PNG);
  };

  try {
    const order = engraveOrder(plan.cells, Object.keys(plan.cells[0]?.values ?? {}));

    if (!order.length) throw new Error('試片上沒有要打的格子');

    [...order].reverse().forEach((cell) => {
      const layer = newLayer(`${title} ${cell.id}`);

      writeValues(layer, { ...fixed, ...cell.values });
      addDots(cell.x, cell.y, COUPON_LAYOUT.cell);
    });

    const labelLayer = newLayer(`${title} labels`);
    const textSetting = getTextSetting(workareaManager.model, module);

    writeDataLayer(labelLayer, 'power', textSetting.power);
    writeDataLayer(labelLayer, 'speed', textSetting.speed);
    [...plan.colLabels, ...plan.rowLabels].forEach(({ text, x, y }) => {
      // text is placed by its baseline's left end; a 30 px letter is about 2 mm wide and 2.2 mm tall
      createNewText(px(fileOrigin.x + x - 1), px(fileOrigin.y + y + 1.1), {
        addToHistory: false,
        fill: '#000',
        fontSize: 30,
        isDefaultFont: true,
        text,
      });
    });

    // the weakest cell's values: nothing in the job is stronger than what follows it
    const warmupLayer = newLayer(`${title} warm-up`);

    writeValues(warmupLayer, { ...fixed, ...order[0].values });
    addDots(plan.warmup.x, plan.warmup.y, plan.warmup.size);
    layerManager.identifyLayers();

    // A coupon's black is meant to be every dot: the developer settings' tone curve (by default a table that
    // puts black at 0.935) is set aside for this one export and put back afterwards.
    const stored = getStorage('galvo-dev-settings');

    try {
      setStorage('galvo-dev-settings', { ...stored, ...TONE_DEFAULTS, ...tone } as typeof stored);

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
