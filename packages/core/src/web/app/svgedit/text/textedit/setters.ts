import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import textActions from '@core/app/svgedit/text/textactions';
import { getRotationAngle, setRotationAngle } from '@core/app/svgedit/transform/rotation';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { ICommand } from '@core/interfaces/IHistory';

import changeAttribute, { changeElementsAttribute } from '../../history/changeAttribute';
import history from '../../history/history';
import undoManager from '../../history/undoManager';
import selectionManager from '../../selection';
import { recordReflow } from '../reflowHistory';

import { getCurText } from './curText';
import type { FitTextAlign } from './getters';
import { getFitTextAlign, getFitTextSize, getIsVertical, isFitText } from './getters';
import { renderText } from './renderText';

export const textContentEvents = eventEmitterFactory.createEventEmitter('text-content');

let svgEditor: ISVGEditor;

getSVGAsync((globalSVG) => {
  svgEditor = globalSVG.Editor;
});

const initCursor = (elems: SVGElement[]): void => {
  if (elems.length === 1 && !elems[0].textContent) {
    textActions.setCursor();
  }
};

const updateRotation = (elems: SVGElement[]): void => {
  elems.forEach((elem) => {
    const angle = getRotationAngle(elem);

    setRotationAngle(elem, 0, { addToHistory: false });
    renderText(elem as SVGTextElement);
    setRotationAngle(elem, angle, { addToHistory: false });
  });
};

export const setFontFamily = (val: string, isSubCmd = false, elems: SVGTextElement[]): ICommand | null => {
  const quotedVal = `'${val}'`;

  getCurText().font_family = quotedVal;

  const cmd = changeElementsAttribute(elems, { 'font-family': quotedVal }, { addToHistory: !isSubCmd });

  initCursor(elems);

  return cmd.isEmpty() ? null : cmd;
};

export const setFontPostscriptName = (val: string, isSubCmd: boolean, elems: SVGTextElement[]): ICommand | null => {
  getCurText().font_postscriptName = val;

  const cmd = changeElementsAttribute(elems, { 'font-postscript': val }, { addToHistory: !isSubCmd });

  return cmd.isEmpty() ? null : cmd;
};

// Reflow of rotated text updates the baseline and pivot in addition to the
// requested attribute. Record those changes in the same history entry.
type TextAttributes = Record<string, string>;

const changeTextMetrics = (
  elems: SVGTextElement[],
  changes: ((elem: SVGTextElement) => null | TextAttributes) | TextAttributes,
): void => {
  const batch = new history.BatchCommand('Change text metrics');
  const aligned: SVGTextElement[] = [];

  for (const elem of elems) {
    const attrs = typeof changes === 'function' ? changes(elem) : changes;

    if (!attrs) continue;

    const capture = recordReflow(elem);

    // A whole-object size edit should also reach lines with imported overrides.
    // Record just the overrides so undo restores their individual values.
    if ('font-size' in attrs) {
      for (const span of elem.querySelectorAll<SVGTSpanElement>('tspan[font-size], tspan[style]')) {
        const size = changeAttribute(span, { 'font-size': null });

        if (size) batch.addSubCommand(size);

        if (span.style.fontSize) {
          const style = span.getAttribute('style');

          span.style.removeProperty('font-size');
          batch.addSubCommand(new history.ChangeElementCommand(span, { style }));
        }
      }
    }

    const command = changeAttribute(elem, attrs);

    if (!command) continue;

    renderText(elem);
    capture(command);
    batch.addSubCommand(command);

    if ('data-fit-text-align' in attrs) aligned.push(elem);
  }

  if (!batch.isEmpty()) {
    if (aligned.length) batch.onAfter = () => aligned.forEach((elem) => renderText(elem));

    undoManager.addCommandToHistory(batch);
  }
};

export const setFontSize = (val: number, textElems: SVGTextElement[]): void => {
  getCurText().font_size = val;
  changeTextMetrics(textElems, { 'font-size': val.toString() });
  textActions.setFontSize(val);
  initCursor(textElems);
};

export const setFontWeight = (fontWeight: number, isSubCmd: boolean, textElems: SVGTextElement[]): ICommand | null => {
  const cmd = changeElementsAttribute(textElems, { 'font-weight': fontWeight.toString() }, { addToHistory: !isSubCmd });

  initCursor(textElems);

  return cmd.isEmpty() ? null : cmd;
};

const anchorRatio = { end: 1, justify: 0.5, middle: 0.5, start: 0 } as const;

export const setIsVertical = (val: boolean, textElems: SVGTextElement[]): void => {
  const command = new history.BatchCommand('Set Vertical');

  for (const text of textElems) {
    const oldValue = getIsVertical(text);

    if (oldValue === val) continue;

    const attrs: Record<string, string> = { 'data-verti': val.toString() };

    if (isFitText(text)) {
      // Horizontal x includes the alignment offset. Vertical x stays at the
      // same column regardless of alignment, which now acts along y.
      const offset = (anchorRatio[getFitTextAlign(text)] - 0.5) * getFitTextSize(text);

      attrs.x = String(Number(text.getAttribute('x')) + (val ? -offset : offset));
    }

    const subCommand = changeAttribute(text, attrs);

    if (subCommand) {
      command.addSubCommand(subCommand);
    }
  }

  if (!command.isEmpty()) {
    const onAfter = () => {
      initCursor(textElems);
      textActions.setIsVertical(val);
      updateRotation(textElems);
      svgEditor.updateContextPanel();
    };

    command.onAfter = onAfter;
    undoManager.addCommandToHistory(command);
    onAfter();
  }
};

export const setItalic = (val: boolean, isSubCmd = false, textElems: SVGTextElement[]): ICommand | null => {
  const command = changeElementsAttribute(
    textElems,
    { 'font-style': val ? 'italic' : 'normal' },
    { addToHistory: !isSubCmd },
  );

  initCursor(textElems);

  return command.isEmpty() ? null : command;
};

export const setLetterSpacing = (val: number, textElems: SVGTextElement[]): void => {
  const newValue = val ? `${val.toString()}em` : '0em';

  changeTextMetrics(textElems, { 'letter-spacing': newValue });
  initCursor(textElems);
};

export const setLineSpacing = (val: number, textElems: SVGTextElement[]): void => {
  changeElementsAttribute(textElems, { 'data-line-spacing': val.toString() });
  initCursor(textElems);
  updateRotation(textElems);
};

/**
 * Updates the text element with the given string
 * @param val new text value
 */
export const setTextContent = (val: string): void => {
  const elem = selectionManager.getSelectedElements()[0];

  if (!(elem instanceof SVGTextElement) && !elem.getAttribute('data-textpath-g')) return;

  renderText(elem as SVGTextElement, val, true);
  textActions.init();
  textActions.setCursor();
  textContentEvents.emit('changed');
};

export const setFitTextAlign = (texts: SVGTextElement | SVGTextElement[], align: FitTextAlign): void => {
  changeTextMetrics(Array.isArray(texts) ? texts : [texts], (text): null | TextAttributes => {
    const currentAlign = getFitTextAlign(text);

    if (currentAlign === align) return null;

    const isVertical = getIsVertical(text);
    const attrs: Record<string, string> = { 'data-fit-text-align': align };

    if (!isVertical) {
      const oldRatio = anchorRatio[currentAlign];
      const newRatio = anchorRatio[align];
      const width = getFitTextSize(text);
      const currentX = Number.parseFloat(text.getAttribute('x') || '0');

      attrs.x = (currentX + (newRatio - oldRatio) * width).toString();
    }

    return attrs;
  });
};
