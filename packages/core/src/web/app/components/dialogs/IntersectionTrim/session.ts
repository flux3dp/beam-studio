import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import { BatchCommand, InsertElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { isNounProjectElement } from '@core/app/svgedit/utils/nounProject';
import { isTransparentPaint } from '@core/helpers/color/isTransparentPaint';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import { getSVGCanvas } from '@core/helpers/svg-editor-helper';

import { planTrim, type Segment } from './geometry';

function editable(element: SVGElement, style = getComputedStyle(element)) {
  if (
    element.matches(
      '[data-lock="true"],.lock,[data-group-ids],[data-text-guide],[data-textpath-g],[data-symbol-ref],' +
        '[data-vertex-corners],[data-stl],[data-tabs],[data-pnc-cut],[data-pnc-hidden],[data-recipe-cut],' +
        '[data-code],[data-props],[data-params-label],[data-textpath],[display="none"],[visibility="hidden"],[visibility="collapse"]',
    ) ||
    isNounProjectElement(element) ||
    element.style.transform ||
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.visibility === 'collapse' ||
    Number(style.opacity || element.getAttribute('opacity') || 1) <= 0 ||
    Number(style.strokeOpacity || element.getAttribute('stroke-opacity') || 1) <= 0 ||
    Number.parseFloat(style.strokeWidth || element.getAttribute('stroke-width') || '1') <= 0
  ) {
    return false;
  }

  for (const key of ['stroke-dasharray', 'filter', 'clip-path', 'mask', 'marker-start', 'marker-mid', 'marker-end']) {
    const paint = style.getPropertyValue(key) || element.getAttribute(key);

    if (!paint || paint === 'none') continue;

    // All zero lengths paint a continuous stroke. Browsers serialize the
    // computed list with CSS units, even for unitless SVG attributes.
    if (
      key === 'stroke-dasharray' &&
      paint
        .trim()
        .split(/[\s,]+/)
        .every((part) => Number.parseFloat(part) === 0)
    ) {
      continue;
    }

    if (key === 'clip-path' && element.matches('g.layer') && paint.replaceAll('"', '') === 'url(#scene_mask)') continue;

    return false;
  }

  return true;
}

function plainLine(element: SVGElement) {
  if (!element.matches('line,path') || element.childElementCount) return false;

  const style = getComputedStyle(element);
  const fill = element.style.fill || element.getAttribute('fill') || (element.localName === 'path' && style.fill);
  // Multi-selection forces a highlight stroke via !important. Validate the
  // original paint, including the layer it will inherit from after ungrouping.
  const layer = getObjectLayer(element)?.elem;
  const stroke = (
    element.style.stroke ||
    element.getAttribute('stroke') ||
    (layer && (getComputedStyle(layer).stroke || layer.getAttribute('stroke'))) ||
    'none'
  )
    .trim()
    .toLowerCase();

  return (
    (fill === 'none' || (!fill && element.localName === 'line')) &&
    !isTransparentPaint(stroke) &&
    !stroke.includes('url(') &&
    !element.style.getPropertyValue('d') &&
    editable(element, style)
  );
}

export function captureTrim(group: SVGElement) {
  const content = document.getElementById('svgcontent');

  if (
    !content ||
    group.parentNode !== content ||
    !group.matches('g[data-tempgroup="true"]') ||
    group.childElementCount !== 3 ||
    group.getAttribute('transform') ||
    !editable(group)
  ) {
    return null;
  }

  const members = Array.from(group.children) as SVGElement[];

  if (!members.every(plainLine)) return null;

  const layer = getObjectLayer(members[0])?.elem;

  if (
    !layer ||
    layer.parentNode !== content ||
    !isLayerOnCanvas(layer) ||
    !editable(layer) ||
    layer.getAttribute('transform') ||
    members.some((member) => getObjectLayer(member)?.elem !== layer)
  ) {
    return null;
  }

  const plan = planTrim(members);

  if (!plan) return null;

  // The temporary group lives outside the layer. Its markup cannot tell
  // whether inherited paint, output settings or the return order changed.
  const settings = layer.cloneNode(false) as SVGElement;

  settings.removeAttribute('data-dpmm');

  return {
    content,
    group,
    layer,
    layerSettings: settings.outerHTML,
    markup: group.outerHTML,
    members,
    plan,
    revision: undoManager.getRevision(),
    siblings: Array.from(layer.children),
  };
}

export type TrimSession = NonNullable<ReturnType<typeof captureTrim>>;

function attributes(element: Element, { end, start }: Segment): Record<string, string> {
  if (element.localName === 'line') {
    return { x1: String(start.x), x2: String(end.x), y1: String(start.y), y2: String(end.y) };
  }

  return { d: 'M' + start.x + ' ' + start.y + 'L' + end.x + ' ' + end.y };
}

export function applyTrim(session: TrimSession) {
  const { content, group, layer, markup, members, plan, revision } = session;
  const current = captureTrim(group);
  const selected = selectionManager.getSelectedElements();

  if (
    !current ||
    selected.length !== 1 ||
    selected[0] !== group ||
    !selectionManager.isTempGroup(group) ||
    current.content !== content ||
    current.layer !== layer ||
    current.layerSettings !== session.layerSettings ||
    current.siblings.length !== session.siblings.length ||
    current.siblings.some((element, i) => element !== session.siblings[i]) ||
    current.markup !== markup ||
    current.revision !== revision ||
    current.members.some((element, i) => element !== members[i])
  ) {
    return false;
  }

  // Use the editor's reverse return order without recolouring any strokes. An imported
  // sibling ID may contain CSS punctuation, so resolve it by ID rather than a selector.
  for (const member of members.toReversed()) {
    const id = member.getAttribute('data-next-sibling');
    const next = id ? document.getElementById(id) : null;

    layer.insertBefore(member, next?.parentNode === layer ? next : null);
    member.removeAttribute('data-next-sibling');
  }

  selectionManager.ungroupTempGroup(group);

  const { first, last, target } = plan;
  const canvas = getSVGCanvas();
  const sibling = target.cloneNode(false) as SVGElement;

  sibling.id = canvas.getNextId();
  for (const [key, value] of Object.entries(attributes(target, last))) sibling.setAttribute(key, value);

  const change = changeAttribute(target, attributes(target, first))!;
  const transform = target.getAttribute('transform');

  // Replaying an ordinary attribute edit recentres rotations on the new, shorter line.
  if (transform) {
    change.oldValues.transform = transform;
    change.newValues.transform = transform;
  }

  target.after(sibling);

  const batch = new BatchCommand('Trim between intersections');

  batch.addSubCommand(change);
  batch.addSubCommand(new InsertElementCommand(sibling));
  undoManager.addCommandToHistory(batch);
  canvas.call('changed', [target, sibling]);

  return true;
}
