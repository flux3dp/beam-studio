import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import NS from '@core/app/constants/namespaces';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { isNounProjectElement } from '@core/app/svgedit/utils/nounProject';
import i18n from '@core/helpers/i18n';
import { writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { createLayer } from '@core/helpers/layer/layer-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { type Curve, guideFrame, makeCurveGroup, pathCurve, wrapAttribute } from './model';
import { linkedPath } from './sync';

export function canPickPath(path: SVGElement): path is SVGGeometryElement {
  for (let node: Element | null = path; node && node.id !== 'svgcontent'; node = node.parentElement) {
    const style = (node as SVGElement).style;

    if (style.display === 'none' || style.visibility === 'hidden' || node.getAttribute('visibility') === 'hidden') {
      return false;
    }
  }

  return (
    path.matches(dashShapes) &&
    (path.localName !== 'path' || !!path.getAttribute('d')) &&
    !path.closest('defs, [display="none"], [data-lock], [data-textpath-g]') &&
    !isNounProjectElement(path)
  );
}

const shapeAttributes = new Set([
  'cx',
  'cy',
  'height',
  'points',
  'r',
  'rx',
  'ry',
  'width',
  'x',
  'x1',
  'x2',
  'y',
  'y1',
  'y2',
]);

// Keep the conversion and the text binding in one undo step. The generic To Path
// action takes some paint from the selection, which here belongs to the label.
function convertSource(source: SVGGeometryElement, command: IBatchCommand) {
  const path = document.createElementNS(NS.SVG, 'path');
  const parent = source.parentNode!;

  for (const attr of source.attributes) {
    if (!shapeAttributes.has(attr.name)) path.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
  }

  path.setAttribute('d', shapePath(source));
  command.addSubCommand(new history.RemoveElementCommand(source, source.nextSibling, parent));
  parent.replaceChild(path, source);
  command.addSubCommand(new history.InsertElementCommand(path));

  return path;
}

export function commitCurve(text: SVGTextElement, curve: Curve, nextId: () => string) {
  const parent = text.parentNode;
  const { source } = curve;

  if (!parent || !text.isConnected || (source && (!source.isConnected || !canPickPath(source)))) return;

  const command = new history.BatchCommand('Curve Text');

  if (source && !source.id) {
    source.id = nextId();
    command.addSubCommand(new history.ChangeElementCommand(source, { id: null }));
  }

  const target = source && source.localName !== 'path' ? convertSource(source, command) : source;
  const group = makeCurveGroup(text, { ...curve, source: target }, nextId());

  group.id = nextId();
  selectionManager.clearSelection(true);
  command.addSubCommand(new history.RemoveElementCommand(text, text.nextSibling, parent));
  parent.replaceChild(group, text);
  command.addSubCommand(new history.InsertElementCommand(group));
  undoManager.addCommandToHistory(command);
  selectionManager.selectOnly([group], true);
}

function guideLayer(parentCmd: IBatchCommand) {
  const existing = layerManager.getAllLayers().find((layer) => {
    const group = layer.getGroup();

    return (
      group.hasAttribute('data-text-guide-layer') &&
      !group.hasAttribute('data-lock') &&
      layer.isVisible() &&
      group.getAttribute('data-strength') === '0'
    );
  });

  if (existing) return existing.getGroup();

  const { layer } = createLayer(i18n.lang.beambox.right_panel.object_panel.text_curve.layer, {
    initConfig: true,
    parentCmd,
  });

  layer.setAttribute('data-text-guide-layer', '1');
  writeDataLayer(layer, 'power', 0);

  return layer;
}

export function selectGuide(group: SVGGElement, guide: SVGPathElement, nextId: () => string) {
  const command = new history.BatchCommand('Edit Text Path');
  const source = linkedPath(guide) ?? guide;
  const layer = layerManager.getAllLayers().find((item) => item.getGroup() === source.closest('g.layer'));
  let target = source;

  if (layer && !group.contains(source) && !source.closest('defs')) {
    if (layer.getGroup().hasAttribute('data-lock') || isNounProjectElement(source)) {
      MessageCaller.openMessage({
        content: i18n.lang.beambox.right_panel.object_panel.text_curve.locked,
        level: MessageLevel.INFO,
      });

      return;
    }

    if (!layer.isVisible()) layer.setVisible(true, { parentCmd: command });

    if (source.getAttribute('display') === 'none') {
      source.removeAttribute('display');
      command.addSubCommand(new history.ChangeElementCommand(source, { display: 'none' }));
    }
  } else {
    const d = guide.getAttribute('d');
    const label = group.querySelector('textPath');

    if (!d || !label) return;

    const destination = guideLayer(command);

    // Definitions may be shared by more than one label. Give this one its own fallback and editable stroke.
    let local = guide;

    if (!group.contains(guide) || guide.closest('defs')) {
      local = document.createElementNS(NS.SVG, 'path');
      local.id = nextId();
      local.setAttribute('d', d);
      local.setAttribute('display', 'none');
      local.setAttribute('fill', 'none');
      local.setAttribute('stroke', 'none');

      if (guide.hasAttribute('transform')) local.setAttribute('transform', guide.getAttribute('transform')!);

      group.prepend(local);
      command.addSubCommand(new history.InsertElementCommand(local));

      const href = label.getAttribute('href');

      label.setAttribute('href', '#' + local.id);
      command.addSubCommand(new history.ChangeElementCommand(label, { href }));
    }

    target = document.createElementNS(NS.SVG, 'path');
    target.id = nextId();

    // Expose one lap in destination coordinates. A matrix on the new path would
    // make the inspector and subsequent node edits use the unscaled local size.
    const data = local.getAttribute(wrapAttribute) === '1' ? (d.match(/^[^Zz]*[Zz]/)?.[0] ?? d) : d;
    const mapped = pathCurve(local, destination, data);

    if (!mapped.d) {
      if (!command.isEmpty()) command.unapply();

      return;
    }

    target.setAttribute('d', mapped.d);
    target.setAttribute('fill', 'none');
    target.setAttribute('stroke', destination.getAttribute('data-color') || layerColorPalette[0].hex);
    target.setAttribute('vector-effect', 'non-scaling-stroke');

    // A deleted source may have left an independent movement frame behind.
    const oldFrame = group.getAttribute(guideFrame);

    if (oldFrame) {
      group.removeAttribute(guideFrame);
      command.addSubCommand(new history.ChangeElementCommand(group, { [guideFrame]: oldFrame }));
    }

    destination.append(target);
    command.addSubCommand(new history.InsertElementCommand(target));

    const previous = local.getAttribute('data-text-guide');

    local.setAttribute('data-text-guide', target.id);
    command.addSubCommand(new history.ChangeElementCommand(local, { 'data-text-guide': previous }));
  }

  if (!command.isEmpty()) undoManager.addCommandToHistory(command);

  const title = target.closest('g.layer')?.querySelector('title')?.textContent;

  if (title) layerManager.setSelectedLayers([title]);

  selectionManager.selectOnly([target], true);
}
