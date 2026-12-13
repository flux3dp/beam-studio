import fontFuncs from '@core/app/actions/beambox/font-funcs';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import NS from '@core/app/constants/namespaces';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { getBundledFonts } from '@core/helpers/fonts/bundledFonts';
import getDefaultFont from '@core/helpers/fonts/getDefaultFont';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { TextPlacement } from '@core/helpers/svg-preprocessing/editableText';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { ImportType } from '@core/interfaces/ImportSvg';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { selectImportLayer } from '../../appendUseElement';
import { getImportLayerNames } from '../../importSvgString';

import type { GuideSource } from './textGuideSources';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

interface Options {
  layerName?: string;
  parentCmd: IBatchCommand;
  targetModule: LayerModuleType;
  type: ImportType;
}

export function insertGuideSource({ d, fill, fillRule, stroke }: GuideSource, options: Options) {
  const { parentCmd } = options;

  selectImportLayer(parentCmd, stroke === 'none' ? fill : stroke, {
    ...options,
    layerNames: getImportLayerNames(parentCmd),
  });

  const path = document.createElementNS(NS.SVG, 'path');

  path.id = svgCanvas.getNextId();
  path.setAttribute('d', d);
  path.setAttribute('fill', fill);
  path.setAttribute('fill-rule', fillRule);
  path.setAttribute('stroke', stroke);
  layerManager.getCurrentLayer()!.appendChildren([path]);
  parentCmd.addSubCommand(new history.InsertElementCommand(path));
  updateElementColor(path);

  return path;
}

export function insertText(item: TextPlacement, options: Options): SVGGElement | SVGTextElement {
  const { parentCmd } = options;
  const color = item.stroke === 'none' ? item.fill : item.stroke;

  selectImportLayer(parentCmd, color, { ...options, layerNames: getImportLayerNames(parentCmd) });

  const text = document.createElementNS(NS.SVG, 'text');
  const [a, b, c, d, e, f] = item.matrix;
  // Fold the document scale into font size so a freshly imported label uses
  // normal editor units. Keep rotation, reflection and skew about its baseline.
  const scale = Math.hypot(a, b);
  const x = a * item.x + c * item.y + e;
  const y = b * item.x + d * item.y + f;
  const size = item.size * scale;
  const family = item.family
    .split(',')[0]
    .trim()
    .replace(/^['"]|['"]$/g, '');
  const face =
    family &&
    (fontFuncs
      .requestFontsOfTheFontFamily(family)
      .find((font) => Number(font.weight ?? 400) === item.weight && Boolean(font.italic) === item.italic) ??
      getBundledFonts().find(
        (font) =>
          font.family.toLowerCase() === family.toLowerCase() &&
          font.weight === item.weight &&
          Boolean(font.italic) === item.italic,
      ));
  const attrs = {
    'data-line-spacing': item.lineSpacing,
    'data-ratiofixed': true,
    fill: item.fill,
    'fill-opacity': item.fillOpacity,
    'font-family': item.family || getDefaultFont().font_family,
    // An absent attribute borrows the last edited object's font. Leave an
    // explicit empty value for unknown faces so the panel resolves by family.
    'font-postscript': family ? (face && face.postscriptName) || '' : getDefaultFont().font_postscriptName,
    'font-size': size,
    'font-style': item.italic ? 'italic' : 'normal',
    'font-weight': item.weight,
    id: svgCanvas.getNextId(),
    'letter-spacing': String(item.spacing) + 'em',
    opacity: item.opacity,
    stroke: item.stroke,
    'stroke-opacity': item.strokeOpacity,
    'stroke-width': item.strokeWidth * scale,
    'text-anchor': item.anchor,
    ...(item.decoration && { 'text-decoration': item.decoration }),
    x,
    y,
  };

  for (const [name, value] of Object.entries(attrs)) text.setAttribute(name, String(value));
  text.setAttributeNS(NS.XML, 'xml:space', 'preserve');

  if (item.guide) {
    // The divider has already transformed the guide into canvas coordinates.
    // Bind directly editable sources after all layers of the import are available.
    const group = document.createElementNS(NS.SVG, 'g');
    const guide = document.createElementNS(NS.SVG, 'path');
    const label = document.createElementNS(NS.SVG, 'textPath');

    group.id = svgCanvas.getNextId();
    group.setAttribute('data-textpath-g', '1');
    guide.id = svgCanvas.getNextId();
    guide.setAttribute('d', item.guide.d);
    guide.setAttribute('fill', 'none');
    guide.setAttribute('stroke', 'none');
    guide.setAttribute('display', 'none');
    text.removeAttribute('x');
    text.removeAttribute('y');
    text.setAttribute('data-textpath', '1');
    text.setAttribute('data-origx', String(x));
    text.setAttribute('data-origy', String(y));
    label.setAttribute('vector-effect', 'non-scaling-stroke');
    label.setAttribute('href', '#' + guide.id);
    label.setAttribute('startOffset', String(item.guide.offset) + (item.guide.percent ? '%' : ''));
    label.textContent = item.value;
    text.appendChild(label);
    group.append(guide, text);
    layerManager.getCurrentLayer()!.appendChildren([group]);
    parentCmd.addSubCommand(new history.InsertElementCommand(group));
    updateElementColor(text);

    return group;
  }

  if (a !== scale || b !== 0 || c !== 0 || d !== scale) {
    const matrix = [
      a / scale,
      b / scale,
      c / scale,
      d / scale,
      x - (a * x + c * y) / scale,
      y - (b * x + d * y) / scale,
    ];

    text.setAttribute('transform', 'matrix(' + matrix.join(' ') + ')');
  }

  for (const [i, line] of item.value.split('\n').entries()) {
    const span = document.createElementNS(NS.SVG, 'tspan');

    span.setAttribute('x', String(x));
    span.setAttribute('y', String(y + i * size * item.lineSpacing));
    span.textContent = line;
    text.appendChild(span);
  }

  layerManager.getCurrentLayer()!.appendChildren([text]);
  parentCmd.addSubCommand(new history.InsertElementCommand(text));
  updateElementColor(text);

  return text;
}
