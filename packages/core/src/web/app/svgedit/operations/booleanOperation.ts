import alertCaller from '@core/app/actions/alert-caller';
import alertConstants from '@core/app/constants/alert-constants';
import history from '@core/app/svgedit/history/history';
import updateElementColor from '@core/helpers/color/updateElementColor';
import i18n from '@core/helpers/i18n';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import { sameRequest, tryWorkerBoolean } from '@core/helpers/swiftray-boolean/client';
import type { BooleanMode } from '@core/helpers/swiftray-boolean/engine';
import type { HistoryActionOptions } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { commonDashes } from '../dashes/pattern';
import { handleHistoryActionOptions } from '../history/utils/handleHistoryActionOptions';
import selectionManager from '../selection';

import { captureBoolean, paperOperand } from './booleanGeometry';
import { deleteElements } from './delete';
import { booleanOperationByPaperjs, fixEnd } from './pathActions';

export type BooleanOperationMode = BooleanMode;

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

function paperResult(elements: SVGElement[], mode: BooleanOperationMode) {
  const modeMap = { diff: 2, intersect: 0, union: 1, xor: 3 };
  const clipType = modeMap[mode];
  let d: null | string = '';
  let basePathText = paperOperand(elements[0]).outerHTML;

  for (let i = elements.length - 1; i >= 1; i -= 1) {
    d = booleanOperationByPaperjs(basePathText, paperOperand(elements[i]), clipType);

    if (d === null) return null;

    basePathText = `<path d="${d}" />`;
  }

  return d;
}

export function commonStroke(elements: SVGElement[]) {
  const attributes: Record<string, string> = {};

  for (const key of ['stroke-width', 'stroke-linejoin', 'stroke-linecap', 'stroke-miterlimit', 'stroke-opacity']) {
    const value = elements[0]?.getAttribute(key);

    if (value && elements.every((elem) => elem.getAttribute(key) === value)) attributes[key] = value;
  }

  return attributes;
}

export const doBooleanOperation = (
  elements: SVGElement[],
  mode: BooleanOperationMode,
  options?: HistoryActionOptions,
  workerD?: null | string,
): void => {
  if (elements.length < 2) {
    alertCaller.popUp({
      id: 'Boolean Operate',
      message: i18n.lang.beambox.popup.select_at_least_two,
      type: alertConstants.SHOW_POPUP_ERROR,
    });

    return;
  }

  if (elements.length > 2 && mode === 'diff') {
    alertCaller.popUp({
      id: 'Boolean Operate',
      message: i18n.lang.beambox.popup.more_than_two_object,
      type: alertConstants.SHOW_POPUP_ERROR,
    });

    return;
  }

  const batchCmd = new history.BatchCommand(`${mode} Elements`);
  const d = workerD ?? paperResult(elements, mode);

  if (d === '') {
    // An empty Boolean region removes the operands without introducing a
    // non-editable empty path. Undo restores both originals in one step.
    handleHistoryActionOptions(deleteElements(elements, true), options);

    return;
  }

  if (!d) return;

  const base = elements[0];
  const fillOpacity = base.style.fillOpacity || base.getAttribute('fill-opacity');
  const element = svgCanvas.addSvgElementFromJson({
    attr: {
      ...commonDashes(elements),
      ...commonStroke(elements),
      d,
      fill: base.style.fill || base.getAttribute('fill'),
      'fill-opacity': fillOpacity,
      id: svgCanvas.getNextId(),
      opacity: base.style.opacity || base.getAttribute('opacity'),
      stroke: elements.every((el) => (el.style.stroke || el.getAttribute('stroke')) === 'none') ? 'none' : '#000',
    },
    curStyles: false,
    element: 'path',
  }) as SVGPathElement;

  if (workerD == null) fixEnd(element);

  updateElementColor(element, { preserveStrokeWidth: true });

  if (fillOpacity && element.getAttribute('fill') !== 'none') element.setAttribute('fill-opacity', fillOpacity);

  batchCmd.addSubCommand(new history.InsertElementCommand(element));

  const cmd = deleteElements(elements, true);

  if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);

  handleHistoryActionOptions(batchCmd, options);

  selectionManager.selectOnly([element], true);
};

function current(group: SVGElement) {
  return group.isConnected && selectionManager.getSelectedElements()[0] === group;
}

export async function previewSubtraction(group: SVGElement): Promise<null | string> {
  if (!current(group)) return null;

  const captured = captureBoolean(group, 'diff');

  if (!captured) return null;

  const d = await tryWorkerBoolean(captured.request);

  if (!current(group)) return null;

  const now = captureBoolean(group, 'diff');

  if (!now || !sameRequest(now.request, captured.request)) return null;

  if (d !== null) return d;

  // Don't block pointer interaction with a large synchronous Paper import.
  if (group.hasAttribute('transform') || captured.request.operands.some((o) => o.d.length > 3000)) return null;

  try {
    return paperResult(captured.elements, 'diff') ?? null;
  } catch {
    return null;
  }
}

export const doBooleanOperationOnSelected = async (
  mode: BooleanOperationMode,
  opts?: HistoryActionOptions,
): Promise<void> => {
  const group = selectionManager.getSelectedElements()[0];
  const captured = group && captureBoolean(group, mode);
  let d: null | string = null;

  if (captured) {
    d = await tryWorkerBoolean(captured.request);

    if (!current(group)) return;

    const now = captureBoolean(group, mode);

    if (
      !now ||
      !sameRequest(now.request, captured.request) ||
      now.elements.some((elem, i) => elem !== captured.elements[i])
    ) {
      return;
    }
  }

  const elements = selectionManager.getSelectedElements(true);
  const matches =
    captured && elements.length === captured.elements.length && elements.every((el, i) => el === captured.elements[i]);

  doBooleanOperation(elements, mode, opts, matches ? d : null);
};
