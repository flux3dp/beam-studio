import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import NS from '@core/app/constants/namespaces';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { isNounProjectElement } from '@core/app/svgedit/utils/nounProject';
import i18n from '@core/helpers/i18n';
import { writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { createLayer } from '@core/helpers/layer/layer-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { type Curve, makeCurveGroup, matrixToCanvas } from './model';
import { linkedPath } from './sync';

export function canPickPath(path: SVGElement): path is SVGPathElement {
  return (
    path.localName === 'path' &&
    !!path.getAttribute('d') &&
    !path.closest('defs, [display="none"], [data-lock], [data-textpath-g]') &&
    !isNounProjectElement(path)
  );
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

  const group = makeCurveGroup(text, curve, nextId());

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
    target.setAttribute('d', d);
    target.setAttribute('fill', 'none');
    target.setAttribute('stroke', destination.getAttribute('data-color') || '#333333');
    target.setAttribute('vector-effect', 'non-scaling-stroke');

    const transform = matrixToCanvas(destination).inverse().multiply(matrixToCanvas(local));

    if (!transform.isIdentity) target.setAttribute('transform', transform.toString());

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
