import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { writableBitmap } from '@core/app/svgedit/bitmapInstances/changes';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import { BatchCommand, MoveElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import i18n from '@core/helpers/i18n';
import imageEdit from '@core/helpers/image-edit';
import calculateBase64 from '@core/helpers/image-edit-panel/calculate-base64';
import { reportImageEditError } from '@core/helpers/image-edit-panel/useImageEditTask';
import { writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { createLayer, getObjectLayer } from '@core/helpers/layer/layer-helper';

import { captureMask, hasVisiblePixel, maskPair, pixelMask, type ShapeMask } from './geometry';

function guideLayer(parentCmd: BatchCommand) {
  const name = i18n.lang.image_edit_panel.shape_mask.title;
  const existing = layerManager.getAllLayers().find((layer) => {
    const group = layer.getGroup();

    return (
      group.isConnected &&
      group.hasAttribute('data-shape-mask-layer') &&
      !layer.isVisible() &&
      !group.hasAttribute('data-lock') &&
      !group.hasAttribute('transform') &&
      group.getAttribute('data-strength') === '0'
    );
  });

  if (existing) return existing.getGroup();

  const { layer } = createLayer(name, { initConfig: true, parentCmd });

  layer.setAttribute('data-shape-mask-layer', '1');
  layer.setAttribute('display', 'none');
  writeDataLayer(layer, 'power', 0);

  return layer;
}

function current(mask: ShapeMask) {
  const { image, shape } = mask;
  const fresh = captureMask(image, shape);

  return (
    fresh &&
    fresh.data === mask.data &&
    fresh.placement === mask.placement &&
    fresh.rule === mask.rule &&
    fresh.matrix.toString() === mask.matrix.toString() &&
    [shape, image].every((element) => {
      const layer = getObjectLayer(element)?.elem;

      return layer?.isConnected && !layer.matches('[display="none"],[data-lock="true"],.lock');
    })
  );
}

function commit(mask: ShapeMask, source: string, display: string) {
  const { image, shape } = mask;
  const imageLayer = getObjectLayer(image)!.title;
  const batch = new BatchCommand(i18n.lang.image_edit_panel.shape_mask.apply);
  const group = image.closest<SVGGElement>('g[data-tempgroup="true"]');

  if (group) {
    // Returning the photo through ordinary ungroup starts an asynchronous
    // resample of the OLD bitmap. Return both members first, without repainting.
    const movement = selectionManager.pushTempGroupProperties();

    if (movement && !movement.isEmpty()) batch.addSubCommand(movement);

    for (const member of Array.from(group.children).reverse()) {
      if (member !== shape && member !== image) continue;

      const layer = getObjectLayer(member as SVGElement)!.elem;
      const id = member.getAttribute('data-next-sibling');
      const next = id ? document.getElementById(id) : null;

      layer.insertBefore(member, next?.parentNode === layer ? next : null);
      member.removeAttribute('data-next-sibling');
    }

    selectionManager.ungroupTempGroup(group);
  } else {
    selectionManager.clearSelection(true);
  }

  try {
    const target = writableBitmap(image, batch) as SVGElement;
    const change = changeAttribute(target, {
      'data-trapezoid': null,
      ...(target.hasAttribute('href') ? { href: display } : {}),
      origImage: source,
      ...(target.hasAttribute('xlink:href') ? { 'xlink:href': display } : {}),
    });

    if (change) {
      // Keep an off-centre rotation verbatim during attribute-only undo/redo.
      const transform = target.getAttribute('transform');

      if (transform) {
        change.oldValues.transform = transform;
        change.newValues.transform = transform;
      }

      batch.addSubCommand(change);
    }

    const guide = guideLayer(batch);
    const { nextSibling, parentNode } = shape;

    if (!matrixToCanvas(parentNode as Element).isIdentity) {
      const placement = changeAttribute(shape, { transform: matrixToCanvas(shape).toString() });

      if (placement) batch.addSubCommand(placement);
    }

    guide.appendChild(shape);
    batch.addSubCommand(new MoveElementCommand(shape, nextSibling, parentNode!));
    layerManager.setSelectedLayers([imageLayer]);
    selectionManager.selectOnly([target], true);
  } catch (error) {
    batch.unapply();
    throw error;
  }

  undoManager.addCommandToHistory(batch);
}

// The editor supplies its composited canvas. The quick action only needs the
// original bitmap and the same image-space clip.
export async function applyShapeMask(mask: ShapeMask, isCurrent: () => boolean, edited?: HTMLCanvasElement) {
  const { image } = mask;
  const revision = undoManager.getRevision();
  const { imgUrl, isFullColor, shading, threshold } = imageEdit.getImageAttributes(image);
  const valid = () => {
    if (!isCurrent() || undoManager.getRevision() !== revision || !current(mask)) return false;

    const attributes = imageEdit.getImageAttributes(image);

    return (
      attributes.imgUrl === imgUrl &&
      attributes.isFullColor === isFullColor &&
      attributes.shading === shading &&
      attributes.threshold === threshold
    );
  };
  let canvas = edited;

  if (!valid()) return false;

  if (!canvas) {
    const bitmap = new Image();

    bitmap.src = imgUrl;
    await bitmap.decode();

    if (!valid()) return false;

    canvas = document.createElement('canvas');
    canvas.width = bitmap.naturalWidth;
    canvas.height = bitmap.naturalHeight;

    const context = canvas.getContext('2d')!;

    context.clip(pixelMask(mask, canvas.width, canvas.height), mask.rule);
    context.drawImage(bitmap, 0, 0);
  }

  if (!hasVisiblePixel(canvas)) {
    MessageCaller.openMessage({
      content: i18n.lang.image_edit_panel.shape_mask.no_overlap,
      level: MessageLevel.WARNING,
    });

    return false;
  }

  const source = canvas.toDataURL('image/png');

  if (!source.startsWith('data:image/png;base64,')) throw new Error('Could not encode the masked image');

  const display = await calculateBase64(source, shading, threshold, isFullColor);

  if (!valid()) return false;

  commit(mask, source, display);

  return true;
}

let applying = false;

export async function applySelectionMask(group: SVGElement) {
  const pair = maskPair(group);

  if (applying || !pair) return;

  const mask = captureMask(pair.image, pair.shape);

  if (!mask) return;

  const id = 'shape-mask';
  const valid = () =>
    group.isConnected &&
    selectionManager.isTempGroup(group) &&
    selectionManager.getSelectedElements()[0] === group &&
    pair.image.parentNode === group &&
    pair.shape.parentNode === group;

  applying = true;
  progressCaller.openNonstopProgress({ id, message: i18n.lang.beambox.photo_edit_panel.processing, showTips: true });
  try {
    await applyShapeMask(mask, valid);
  } catch (error) {
    reportImageEditError(error);
  } finally {
    progressCaller.popById(id);
    applying = false;
  }
}
