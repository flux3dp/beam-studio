import constant from '@core/app/actions/beambox/constant';
import NS from '@core/app/constants/namespaces';
import { setHref } from '@core/app/svgedit/bitmapInstances/model';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { getSymbolEditSession } from '@core/app/svgedit/symbolDef/editMode/session';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { getData, writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { createLayer } from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { renderChart } from './chart';
import type { Chart, Setting } from './model';
import { chartError, chartSize, limits, validSetting } from './model';

let canvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  canvas = Canvas;
});

export interface Output {
  index: number;
  pixels: string;
  setting: Setting;
}

// Prepare all rasters before opening the history batch. Layer creation clears the selection.
export function insertLayers(name: string, outputs: Output[], frame: SVGImageElement, original?: SVGElement) {
  const bed = limits();

  if (
    !bed.supported ||
    getSymbolEditSession() ||
    !outputs.length ||
    outputs.length > 4 ||
    outputs.some(({ pixels, setting }) => !pixels.startsWith('data:image/png;base64,') || !validSetting(setting, bed))
  ) {
    throw new Error('unsupported');
  }

  const batch = new history.BatchCommand(original ? 'Apply gradient profile' : 'Gradient calibration chart');
  const layers: string[] = [];

  try {
    for (const { index, pixels, setting } of outputs) {
      const label = `${name} · ${index + 1} · ${setting.power}% · ${setting.speed} mm/s`;
      const { layer, name: layerName } = createLayer(label, { hexCode: '#000000', initConfig: true, parentCmd: batch });

      layers.push(layerName);

      if (getData(layer, 'module') !== bed.moduleId) writeDataLayer(layer, 'module', bed.moduleId);

      writeDataLayer(layer, 'power', setting.power);
      writeDataLayer(layer, 'speed', setting.speed);
      writeDataLayer(layer, 'repeat', 1);

      if (
        getData(layer, 'power') !== setting.power ||
        getData(layer, 'speed') !== setting.speed ||
        getData(layer, 'module') !== bed.moduleId ||
        getData(layer, 'repeat') !== 1
      ) {
        throw new Error('unsupported');
      }

      const image = frame.cloneNode(false) as SVGImageElement;

      image.id = canvas.getNextId();
      image.setAttribute('data-ratiofixed', 'true');
      image.setAttribute('data-gradient-calibration', '1');
      image.setAttribute('data-shading', 'true');
      image.setAttribute('data-threshold', '255');
      image.setAttribute('data-pwm', '1');
      image.setAttribute('origImage', pixels);
      setHref(image, pixels);
      layer.appendChild(image);
      updateElementColor(image, { grayscalePrepared: true });
    }

    if (original) {
      const removal = new history.RemoveElementCommand(original, original.nextSibling, original.parentNode!);

      original.remove();
      batch.addSubCommand(removal);
    }

    layerManager.setSelectedLayers(layers);
  } catch (error) {
    batch.unapply();
    layerManager.resync();

    if (original?.isConnected) selectionManager.selectOnly([original]);

    throw error;
  }
  undoManager.addCommandToHistory(batch);
  canvas.call('changed', []);
}

export function insertChart(chart: Chart) {
  const error = chartError(chart);

  if (error) throw new Error(error);

  const bed = limits();
  const { height, width } = chartSize(chart);
  const frame = document.createElementNS(NS.SVG, 'image');

  frame.setAttribute('x', String((bed.left + (bed.width - width) / 2) * constant.dpmm));
  frame.setAttribute('y', String((bed.top + (bed.height - height) / 2) * constant.dpmm));
  frame.setAttribute('width', String(width * constant.dpmm));
  frame.setAttribute('height', String(height * constant.dpmm));
  frame.setAttribute('preserveAspectRatio', 'none');

  const outputs = chart.settings.map((setting, i) => ({
    index: i,
    pixels: renderChart(chart, false, i).toDataURL('image/png'),
    setting,
  }));

  insertLayers(chart.material, outputs, frame);
}
