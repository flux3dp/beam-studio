import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { isNounProjectElement } from '@core/app/svgedit/utils/nounProject';
import { cornerAttribute } from '@core/app/svgedit/vertexCorners/model';
import { getSVGCanvas } from '@core/helpers/svg-editor-helper';

import type { Matrix, Preview } from './geometry';

function readMatrix(element: SVGPathElement): Matrix | null {
  const matrix = element.getCTM();

  if (!matrix) return null;

  const { a, b, c, d, e, f } = matrix;

  const values: Matrix = [a, b, c, d, e, f];

  return values.every(Number.isFinite) && a * d !== b * c ? values : null;
}

export function capturePath(element: SVGPathElement) {
  const content = document.getElementById('svgcontent');
  const layer = element.closest('g.layer');
  const parent = element.parentNode;
  const selected = selectionManager.getSelectedElements();

  if (
    element.localName !== 'path' ||
    !content?.contains(element) ||
    !layer ||
    !isLayerOnCanvas(layer) ||
    selected.length !== 1 ||
    selected[0] !== element ||
    element.closest('[data-lock="true"],.lock,[data-stl],[data-tempgroup],[data-textpath-g]') ||
    element.closest('[display="none"],[visibility="hidden"],[visibility="collapse"]') ||
    isNounProjectElement(element)
  ) {
    return null;
  }

  const matrix = readMatrix(element);
  const source = shapePath(element);

  if (!source || !matrix) return null;

  return {
    content,
    corners: element.hasAttribute(cornerAttribute),
    element,
    layer,
    markup: element.outerHTML,
    matrix,
    parent,
    revision: undoManager.getRevision(),
    source,
  };
}

export type Session = NonNullable<ReturnType<typeof capturePath>>;

export function applyPreview(session: Session, preview: Preview): boolean {
  const { element, source } = session;
  const current = capturePath(element);

  if (
    !current ||
    current.revision !== session.revision ||
    current.content !== session.content ||
    current.layer !== session.layer ||
    current.parent !== session.parent ||
    current.markup !== session.markup ||
    current.matrix.some((value, i) => value !== session.matrix[i]) ||
    preview.d === source ||
    preview.after >= preview.before
  ) {
    return false;
  }

  // The old indices and editable-corner source refer to the previous anchor list.
  const attrs: Record<string, null | string> = {
    [cornerAttribute]: null,
    d: preview.d,
    'data-nodeTypes': null,
    'data-segInfo': null,
  };

  if (element.style.getPropertyValue('d')) {
    const style = document.createElement('span').style;

    style.cssText = element.style.cssText;
    style.removeProperty('d');
    attrs.style = style.cssText || null;
  }

  const command = changeAttribute(element, attrs);

  if (!command) return false;

  // ChangeElementCommand normally recenters rotations on the new bounding box.
  const transform = element.getAttribute('transform');

  if (transform) {
    command.oldValues.transform = transform;
    command.newValues.transform = transform;
  }

  undoManager.addCommandToHistory(command);
  selectionManager.selectOnly([element], true);
  getSVGCanvas().call('changed', [element]);

  return true;
}
