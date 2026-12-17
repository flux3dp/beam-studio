import { SVGPathData as SVG } from 'svg-pathdata';

import constant from '@core/app/actions/beambox/constant';
import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import NS from '@core/app/constants/namespaces';
import { addGeneratedCanvas, duplicateWithEdits } from '@core/app/svgedit/canvases/canvasManager';
import {
  CUSTOM_PRESET_CONSTANT,
  getData,
  isPromarkUV,
  writeDataLayer,
  writeUvPowerFrequency,
} from '@core/helpers/layer/layer-config-helper';
import { createLayer } from '@core/helpers/layer/layer-helper';
import { getSVGCanvas } from '@core/helpers/svg-editor-helper';

import type { Part } from './coupon';
import { move } from './coupon';
import { editedPath, fits, planEdits } from './original';
import type { Scene } from './scene';
import { drawable } from './scene';

export { designOriginal, fits } from './original';

const dpmm = constant.dpmm;

type Axis = 'power' | 'speed';

function setValue(layer: SVGGElement, axis: Axis, value: number) {
  writeDataLayer(layer, 'configName', CUSTOM_PRESET_CONSTANT);
  writeDataLayer(layer, 'presetId', undefined);
  writeDataLayer(layer, 'materialId', undefined);

  if (axis === 'power' && isPromarkUV()) {
    writeUvPowerFrequency(layer, { power: value });

    return Math.abs(Number(getData(layer, axis)) - value) < 1e-6;
  }

  writeDataLayer(layer, axis, value);

  return getData(layer, axis) === value;
}

export function designCopy(
  scene: Scene,
  changes: Record<string, string>,
  setting?: { axis: Axis; group: SVGGElement; value: number },
) {
  if (!scene.current()) return null;

  const edits = planEdits(scene, changes);

  if (!edits || (!edits.length && !setting)) return null;

  return duplicateWithEdits(scene.canvas, (from, to) => {
    if (setting) {
      const group = to[from.indexOf(setting.group)];

      if (!group || !setValue(group, setting.axis, setting.value)) return false;
    }

    const targets = new Map<SVGGraphicsElement, SVGGraphicsElement>();

    for (let i = 0; i < from.length; i++) {
      const a = drawable(from[i]),
        b = drawable(to[i]);

      if (a.length !== b.length) return false;

      a.forEach((el, j) => targets.set(el, b[j]));
    }
    for (const edit of edits) {
      const target = targets.get(edit.item.element);

      if (!target || target.localName !== edit.item.element.localName) return false;

      if (!edit.d) {
        target.remove();
        continue;
      }

      target.replaceWith(editedPath(target, edit.d));
    }

    return true;
  });
}

export function textCopy(part: Part, scale: number) {
  const source = part.text!;
  const text = source.element.cloneNode(true) as SVGTextElement;

  for (const node of [text, ...Array.from(text.querySelectorAll('[id]'))]) node.removeAttribute('id');
  text.setAttribute(
    'transform',
    new DOMMatrix()
      .scale(scale)
      .translate(part.dx ?? 0, part.dy ?? 0)
      .multiply(source.textMatrix!)
      .toString(),
  );

  return text;
}

export interface Row {
  config?: SVGGElement;
  name: string;
  parts: Part[];
  setting?: { axis: Axis; value: number };
}

export function generate(scene: Scene, name: string, rows: Row[], margin = 0) {
  if (
    !rows.length ||
    !scene.current() ||
    rows.some((r) => !r.parts.length || r.parts.some((p) => !fits(move(p, margin, margin).d, scene.bed)))
  ) {
    return null;
  }

  return addGeneratedCanvas({
    name,
    populate: (batch) => {
      for (const [index, row] of rows.entries()) {
        const hexCode = layerColorPalette[index % layerColorPalette.length].hex;
        const { layer } = createLayer(row.name, {
          configFrom: row.config,
          hexCode,
          initConfig: true,
          parentCmd: batch,
        });

        if (!row.config) writeDataLayer(layer, 'power', 0);

        if (row.setting && !setValue(layer, row.setting.axis, row.setting.value)) return false;

        for (const item of row.parts) {
          const part = move(item, margin, margin);
          const el = part.text ? textCopy(part, dpmm) : document.createElementNS(NS.SVG, 'path');

          el.id = getSVGCanvas().getNextId();

          if (!part.text) el.setAttribute('d', new SVG(part.d).toAbs().scale(dpmm).round(1e5).encode());

          el.setAttribute('fill', part.fill ? hexCode : 'none');
          el.setAttribute('stroke', part.fill ? 'none' : hexCode);
          el.setAttribute('stroke-width', '1');
          el.setAttribute('vector-effect', 'non-scaling-stroke');

          if (part.rule) el.setAttribute('fill-rule', part.rule);

          layer.append(el);
        }
      }

      return true;
    },
  });
}
