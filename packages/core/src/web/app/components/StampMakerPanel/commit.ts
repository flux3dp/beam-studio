import NS from '@core/app/constants/namespaces';
import { writableBitmap } from '@core/app/svgedit/bitmapInstances/changes';
import { setHref } from '@core/app/svgedit/bitmapInstances/model';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import { BatchCommand, InsertElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { deleteElements } from '@core/app/svgedit/operations/delete';
import selectionManager from '@core/app/svgedit/selection';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { getRoleColor } from '@core/helpers/designTokens';
import i18n from '@core/helpers/i18n';
import { getData, writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { createLayer, getObjectLayer } from '@core/helpers/layer/layer-helper';
import { getSVGCanvas } from '@core/helpers/svg-editor-helper';

import type { StampSelection } from './artwork';
import { canMakeStamp, stampMembers } from './selection';

type Attributes = Record<string, number | string>;

function addCutLine(target: SVGElement, sourceLayer: SVGGElement, batch: BatchCommand) {
  const matrix = matrixToCanvas(target);
  const read = (name: string) => Number.parseFloat(target.getAttribute(name) ?? '0');
  const x = read('x');
  const y = read('y');
  const right = x + read('width');
  const bottom = y + read('height');
  const corners = [
    [x, y],
    [right, y],
    [right, bottom],
    [x, bottom],
  ].map(([u, v]) => {
    const point = matrix.transformPoint({ x: u, y: v });

    return `${point.x} ${point.y}`;
  });
  const path = document.createElementNS(NS.SVG, 'path');

  path.id = getSVGCanvas().getNextId();
  path.setAttribute('d', `M${corners.join('L')}Z`);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke-width', '1');
  path.setAttribute('vector-effect', 'non-scaling-stroke');

  const { layer } = createLayer(i18n.lang.support.stamp_ui.cut_layer, {
    hexCode: getRoleColor('danger', 'light'),
    initConfig: true,
    parentCmd: batch,
  });

  writeDataLayer(layer, 'module', getData(sourceLayer, 'module'), { shouldApplyModuleBaseConfig: false });
  writeDataLayer(layer, 'power', 0);
  path.setAttribute('stroke', getData(layer, 'color')!);
  layer.append(path);
  updateElementColor(path);
  batch.addSubCommand(new InsertElementCommand(path));
}

function replaceArtwork(
  image: SVGImageElement,
  { element, matrix }: StampSelection,
  url: string,
  attrs: Attributes,
  batch: BatchCommand,
) {
  const members = stampMembers(element);
  const originalTransform = element.getAttribute('transform');

  if (selectionManager.isTempGroup(element)) {
    const movement = selectionManager.pushTempGroupProperties();

    if (movement && !movement.isEmpty()) batch.addSubCommand(movement);

    selectionManager.ungroupTempGroup(element);
  } else {
    selectionManager.clearSelection(true);
  }

  const anchor = members.at(-1)!;
  const parentMatrix = matrixToCanvas(anchor.parentElement);
  // Keep rotate() as a rotation so the angle field remains editable. A temporary
  // group can land on another layer, which requires a change of coordinates.
  const transform =
    anchor === element || parentMatrix.isIdentity
      ? originalTransform
      : parentMatrix.inverse().multiply(matrix).toString();

  image.id = getSVGCanvas().getNextId();
  image.setAttribute('preserveAspectRatio', 'none');
  image.setAttribute('data-ratiofixed', 'true');
  image.setAttribute('data-threshold', '254');
  image.setAttribute('origImage', url);
  setHref(image, url);

  if (transform) image.setAttribute('transform', transform);

  for (const [key, value] of Object.entries(attrs)) image.setAttribute(key, String(value));

  anchor.after(image);
  batch.addSubCommand(new InsertElementCommand(image));
  updateElementColor(image, { grayscalePrepared: true });
  batch.addSubCommand(deleteElements(members, true));

  return image;
}

function editBitmap(image: SVGImageElement, url: string, attrs: Attributes, batch: BatchCommand) {
  const target = writableBitmap(image, batch) as SVGElement;
  const change = changeAttribute(target, {
    ...Object.fromEntries(Object.entries(attrs).map(([key, value]) => [key, String(value)])),
    'data-trapezoid': null,
    ...(target.hasAttribute('href') ? { href: url } : {}),
    origImage: url,
    ...(target.hasAttribute('xlink:href') ? { 'xlink:href': url } : {}),
  });

  if (change) {
    // Do not let attribute-only undo recenter an off-axis rotation.
    const transform = target.getAttribute('transform');

    if (transform) {
      change.oldValues.transform = transform;
      change.newValues.transform = transform;
    }

    batch.addSubCommand(change);
  }

  return target;
}

export function commitStamp(
  image: SVGImageElement,
  url: string,
  attrs: Attributes,
  cutLine: boolean,
  selection: StampSelection,
) {
  const { element, revision } = selection;

  if (
    revision !== undoManager.getRevision() ||
    selectionManager.getSelectedElements()[0] !== element ||
    !canMakeStamp(element)
  ) {
    throw new Error('Stamp selection changed');
  }

  const batch = new BatchCommand(i18n.lang.stamp_maker_panel.title);

  try {
    const target =
      image === element ? editBitmap(image, url, attrs, batch) : replaceArtwork(image, selection, url, attrs, batch);
    const layer = getObjectLayer(target)!;

    if (cutLine) addCutLine(target, layer.elem, batch);

    layerManager.setSelectedLayers([layer.title]);
    selectionManager.selectOnly([target], true);
  } catch (error) {
    batch.unapply();
    layerManager.resync();
    throw error;
  }

  if (!batch.isEmpty()) undoManager.addCommandToHistory(batch);
}
