import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { handleHistoryActionOptions } from '@core/app/svgedit/history/utils/handleHistoryActionOptions';
import selectionManager from '@core/app/svgedit/selection';
import { wrapAttribute } from '@core/app/svgedit/text/curve/model';
import { resolveGuide } from '@core/app/svgedit/text/curve/sync';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { HistoryActionOptions, IBatchCommand, ICommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

const { svgedit } = window;

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

export enum VerticalAlign {
  BOTTOM = 0,
  MIDDLE = 1,
  TOP = 2,
}

function ungroupTextPath(gElement: SVGGElement): IBatchCommand {
  const batchCmd = new history.BatchCommand('Ungroup TextPath');
  const cmd = svgCanvas.pushGroupProperties(gElement, true);

  if (cmd && !cmd.isEmpty()) {
    batchCmd.addSubCommand(cmd);
  }

  const parent = gElement.parentElement!;
  const anchor = gElement.nextElementSibling;
  const { childNodes } = gElement;

  for (let i = childNodes.length - 1; i >= 0; i -= 1) {
    const child = childNodes[i];

    parent.insertBefore(child, anchor);
    batchCmd.addSubCommand(new history.MoveElementCommand(child, null, gElement));
  }
  batchCmd.addSubCommand(new history.RemoveElementCommand(gElement, anchor, parent));
  gElement.remove();

  return batchCmd;
}

function attachTextToPath(
  textElement: Element,
  pathElement: Element,
  options: HistoryActionOptions = {},
): IBatchCommand {
  if (!pathElement.id) {
    pathElement.setAttribute('id', svgCanvas.getNextId());
  }

  const batchCmd = new history.BatchCommand('Attach Text to Path');
  const pathID = pathElement.id;
  const { textContent } = textElement;

  for (let i = textElement.children.length - 1; i >= 0; i -= 1) {
    const childNode = textElement.children[i];

    batchCmd.addSubCommand(new history.RemoveElementCommand(childNode as Element, childNode.nextSibling, textElement));
    childNode.remove();
  }

  const textPath = document.createElementNS(svgedit.NS.SVG, 'textPath');

  textPath.setAttribute('vector-effect', 'non-scaling-stroke');
  textPath.textContent = textContent;
  textPath.setAttribute('startOffset', '0%');
  textPath.setAttribute('href', `#${pathID}`);
  textElement.appendChild(textPath);
  batchCmd.addSubCommand(new history.InsertElementCommand(textPath));

  const originalAnchor = textElement.getAttribute('text-anchor');
  const originalX = textElement.getAttribute('x') || '0';
  const originalY = textElement.getAttribute('y') || '0';
  const originalTransform = textElement.getAttribute('transform');
  const originalType = textElement.getAttribute('data-vt-type');
  const originalOffset = textElement.getAttribute('data-vt-offset');

  textElement.removeAttribute('x');
  textElement.removeAttribute('y');
  textElement.removeAttribute('transform');
  textElement.removeAttribute('data-vt-type');
  textElement.removeAttribute('data-vt-offset');

  if (originalAnchor) textElement.setAttribute('data-orig-anchor', originalAnchor);

  textElement.removeAttribute('text-anchor');
  textElement.setAttribute('data-textpath', '1');
  textElement.setAttribute('data-origx', originalX);
  textElement.setAttribute('data-origy', originalY);
  batchCmd.addSubCommand(
    new history.ChangeElementCommand(textElement, {
      'data-orig-anchor': null,
      'data-origx': null,
      'data-origy': null,
      'data-textpath': null,
      'data-vt-offset': originalOffset,
      'data-vt-type': originalType,
      'text-anchor': originalAnchor,
      transform: originalTransform,
      x: originalX,
      y: originalY,
    }),
  );

  const textPathGroup = document.createElementNS(svgedit.NS.SVG, 'g') as unknown as SVGGElement;

  textPathGroup.setAttribute('data-textpath-g', '1');
  pathElement.parentNode!.insertBefore(textPathGroup, pathElement);
  batchCmd.addSubCommand(new history.InsertElementCommand(textPathGroup));

  let oldParent = pathElement.parentNode!;
  let oldNextSib = pathElement.nextSibling;

  textPathGroup.appendChild(pathElement);
  batchCmd.addSubCommand(new history.MoveElementCommand(pathElement, oldNextSib, oldParent));

  oldParent = textElement.parentNode!;
  oldNextSib = textElement.nextSibling;
  textPathGroup.appendChild(textElement);
  batchCmd.addSubCommand(new history.MoveElementCommand(textElement, oldNextSib, oldParent));

  textPathGroup.setAttribute('id', svgCanvas.getNextId());
  selectionManager.selectOnly([textPathGroup]);

  handleHistoryActionOptions(batchCmd, options);

  return batchCmd;
}

function detachText(
  element: SVGGElement,
  isSubCmd = false,
): {
  cmd?: IBatchCommand;
  path: null | SVGPathElement;
  text: SVGTextElement;
} {
  const batchCmd = new history.BatchCommand('Detatch');
  const text = element.querySelector('text')!;
  const path = resolveGuide(element);
  const privateGuide = path && element.contains(path) && path.getAttribute('display') === 'none';

  if (privateGuide) {
    batchCmd.addSubCommand(new history.RemoveElementCommand(path, path.nextSibling, path.parentNode!));
    path.remove();
  }

  const originalAnchor = text.getAttribute('data-orig-anchor');
  const curveAnchor = text.getAttribute('text-anchor');
  const oldLock = text.getAttribute('data-ratiofixed');
  const lock = element.getAttribute('data-ratiofixed');
  const oldName = text.getAttribute('data-object-name');
  const name = element.getAttribute('data-object-name');
  const originalX = text.getAttribute('data-origx')!;
  const originalY = text.getAttribute('data-origy')!;

  if (lock !== null) text.setAttribute('data-ratiofixed', lock);

  if (name) text.setAttribute('data-object-name', name);

  if (originalAnchor) text.setAttribute('text-anchor', originalAnchor);
  else text.removeAttribute('text-anchor');

  text.removeAttribute('data-orig-anchor');
  text.removeAttribute('data-textpath');
  text.removeAttribute('data-origx');
  text.removeAttribute('data-origy');
  text.setAttribute('x', originalX);
  text.setAttribute('y', originalY);
  batchCmd.addSubCommand(
    new history.ChangeElementCommand(text, {
      'data-object-name': oldName,
      'data-orig-anchor': originalAnchor,
      'data-origx': originalX,
      'data-origy': originalY,
      'data-ratiofixed': oldLock,
      'data-textpath': '1',
      'text-anchor': curveAnchor,
      x: null,
      y: null,
    }),
  );

  const cmd = ungroupTextPath(element);

  if (cmd && !cmd.isEmpty()) {
    batchCmd.addSubCommand(cmd);
  }

  const textPath = text.querySelector('textPath')!;
  const textContent = textPath.textContent;

  textPath.remove();
  batchCmd.addSubCommand(new history.RemoveElementCommand(textPath, textPath.nextSibling, text));

  const tspan = document.createElementNS(svgedit.NS.SVG, 'tspan');

  text.appendChild(tspan);
  batchCmd.addSubCommand(new history.InsertElementCommand(tspan));
  // Older curved labels may contain the editor's internal newline marker.
  tspan.textContent = textContent?.replaceAll('\u0085', ' ') ?? '';

  if (!isSubCmd) {
    if (!batchCmd.isEmpty()) {
      undoManager.addCommandToHistory(batchCmd);
    }

    return { path: privateGuide || path?.closest('defs') ? null : path, text };
  }

  return { cmd: batchCmd, path, text };
}

async function editPath(element: SVGGElement): Promise<void> {
  const path = resolveGuide(element);

  if (!path) return;

  if (
    element.contains(path) &&
    !path.closest('defs') &&
    path.getAttribute('display') !== 'none' &&
    !path.hasAttribute('data-text-guide')
  ) {
    svgCanvas.pathActions.toEditMode(path);

    return;
  }

  const { selectGuide } = await import('@core/app/svgedit/text/curve/commands');

  if (element.isConnected && selectionManager.getSelectedElements()[0] === element) {
    selectGuide(element, path, svgCanvas.getNextId);
  }
}

const getStartOffset = (elem: SVGTextPathElement): number => {
  const group = elem.closest<SVGGElement>('g[data-textpath-g]');
  const wrapped = group && resolveGuide(group)?.getAttribute(wrapAttribute) === '1';

  return Number.parseFloat(elem.getAttribute('startOffset') || '0') * (wrapped ? 2 : 1);
};

const getVerticalAlign = (elem: SVGTextPathElement): VerticalAlign => {
  const alignmentBaseline = elem.getAttribute('alignment-baseline');

  if (alignmentBaseline === 'middle') return VerticalAlign.MIDDLE;

  if (alignmentBaseline === 'top') return VerticalAlign.TOP;

  return VerticalAlign.BOTTOM;
};

const setStartOffset = (val: number, elem: SVGGElement): void => {
  const textPaths = Array.from(elem.querySelectorAll('textPath'));

  const wrapped = resolveGuide(elem)?.getAttribute(wrapAttribute) === '1';

  svgCanvas.changeSelectedAttribute('startOffset', `${wrapped ? val / 2 : val}%`, textPaths);
};

const setVerticalAlign = (position: VerticalAlign, elem: SVGGElement): void => {
  const textPaths = Array.from(elem.querySelectorAll('textPath'));
  const batchCmd = new history.BatchCommand('Change Vertical Align');
  const attrMap = {
    [VerticalAlign.BOTTOM]: {
      'alignment-baseline': 'auto',
      'dominant-baseline': 'auto',
    },
    [VerticalAlign.MIDDLE]: {
      'alignment-baseline': 'middle',
      'dominant-baseline': 'middle',
    },
    [VerticalAlign.TOP]: {
      'alignment-baseline': 'top',
      'dominant-baseline': 'hanging',
    },
  }[position];
  let cmd: ICommand | null;

  Object.keys(attrMap).forEach((attr) => {
    undoManager.beginUndoableChange(attr, textPaths);
    svgCanvas.changeSelectedAttributeNoUndo(attr, attrMap[attr as keyof typeof attrMap], textPaths);
    cmd = undoManager.finishUndoableChange();

    if (cmd) batchCmd.addSubCommand(cmd);
  });
  undoManager.addCommandToHistory(batchCmd);
};

export default {
  attachTextToPath,
  detachText,
  editPath,
  getStartOffset,
  getVerticalAlign,
  setStartOffset,
  setVerticalAlign,
  ungroupTextPath,
};
