import paper from 'paper';

import NS from '@core/app/constants/namespaces';
import history from '@core/app/svgedit/history/history';
import { moveElements } from '@core/app/svgedit/operations/move';
import { makeCurveGroup } from '@core/app/svgedit/text/curve/model';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

/**
 * Scales an SVG path's `d` attribute by the given ratio using Paper.js.
 * Returns the scaled path data string.
 */
const scalePathData = (d: string, ratio: number): string => {
  const p = new paper.CompoundPath(d);

  p.scale(ratio, new paper.Point(0, 0));

  const scaled = p.pathData;

  p.remove();

  return scaled;
};

// Keep the editor's baseline and line metrics on the parent so the next edit
// uses the same origin as the generator preview. Never move nodes out of the preview.
function insertText(source: SVGTextElement, ratio: number, guides: SVGPathElement[]): SVGGraphicsElement {
  const text = source.cloneNode(true) as SVGTextElement;
  const first = text.querySelector('tspan');
  const size = Number(text.getAttribute('font-size'));
  const spacing = text.getAttribute('letter-spacing');

  if (spacing && !spacing.endsWith('em') && size > 0) {
    text.setAttribute('letter-spacing', Number(spacing) / size + 'em');
  }

  if (first) {
    text.setAttribute('x', first.getAttribute('x') ?? '0');
    text.setAttribute('y', first.getAttribute('y') ?? '0');
  }

  text.setAttribute('data-ratiofixed', 'true');
  text.setAttribute('stroke', 'none');

  const transform = [ratio !== 1 && 'scale(' + ratio + ')', text.getAttribute('transform')].filter(Boolean).join(' ');
  const label = text.querySelector('textPath');
  let artwork: SVGGElement | SVGTextElement = text;

  if (label) {
    const d = guides.find((guide) => '#' + guide.id === label.getAttribute('href'))?.getAttribute('d');

    if (!d) throw new Error('Missing generator lettering guide');

    text.id = svgCanvas.getNextId();
    artwork = makeCurveGroup(text, { d }, svgCanvas.getNextId());

    const target = artwork.querySelector('textPath')!;

    for (const key of ['alignment-baseline', 'dominant-baseline']) {
      const value = label.getAttribute(key);

      if (value) target.setAttribute(key, value);
    }
  }

  if (transform) artwork.setAttribute('transform', transform);

  const created = svgCanvas.addSvgElementFromJson<SVGGraphicsElement>({
    attr: { id: svgCanvas.getNextId() },
    element: artwork.localName,
  });

  for (const attr of Array.from(artwork.attributes)) {
    if (attr.name !== 'id') created.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
  }
  created.append(...Array.from(artwork.childNodes));
  updateElementColor(created.querySelector('text') ?? created);

  return created;
}

type Origin = { x: number; y: number };

/** Insert paths and editable labels into the current layer with one shared scale and origin. */
export async function exportPathsToSvgCanvas(
  paths: SVGElement[],
  bounds: Origin,
  batchCmd: IBatchCommand,
  sizeRatio = 1,
  guides: SVGPathElement[] = [],
): Promise<SVGGraphicsElement[]> {
  const createdElements: SVGGraphicsElement[] = [];

  for (const path of paths) {
    if (path.localName === 'text') {
      const text = insertText(path as SVGTextElement, sizeRatio, guides);

      batchCmd.addSubCommand(new history.InsertElementCommand(text));
      createdElements.push(text);
      continue;
    }

    let d = path.getAttribute('d');

    if (!d) continue;

    if (sizeRatio !== 1) {
      d = scalePathData(d, sizeRatio);
    }

    const fill = path.getAttribute('fill') ?? 'none';
    const stroke = path.getAttribute('stroke') ?? '#000';
    const pathEl = svgCanvas.addSvgElementFromJson({
      attr: {
        d,
        fill,
        'fill-opacity': fill === 'none' ? '0' : '1',
        id: svgCanvas.getNextId(),
        stroke,
        'stroke-width': 1,
        'vector-effect': 'non-scaling-stroke',
      },
      element: 'path',
    }) as SVGPathElement;

    pathEl.setAttribute('d', svgCanvas.pathActions.convertPath(pathEl, false));
    updateElementColor(pathEl);
    batchCmd.addSubCommand(new history.InsertElementCommand(pathEl));
    createdElements.push(pathEl);
  }

  if (createdElements.length > 0) {
    const dx = createdElements.map(() => -bounds.x * sizeRatio);
    const dy = createdElements.map(() => -bounds.y * sizeRatio);
    const moveCmd = moveElements(dx, dy, createdElements, false);

    if (moveCmd && !moveCmd.isEmpty()) {
      batchCmd.addSubCommand(moveCmd);
    }
  }

  return createdElements;
}

/**
 * Builds a `<path>` element from a paper PathItem with the standard fill/stroke setup
 * used by the keychain export.
 */
export const pathItemToSvgPath = (item: paper.PathItem): SVGPathElement => {
  const path = document.createElementNS(NS.SVG, 'path') as SVGPathElement;

  path.setAttribute('d', item.pathData);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', '#000');
  path.setAttribute('stroke-width', '1');
  path.setAttribute('vector-effect', 'non-scaling-stroke');

  return path;
};
