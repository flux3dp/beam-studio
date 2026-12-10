import { useEffect, useState } from 'react';

import FontFuncs, { checkMissingGlyphsOfLoadedFont } from '@core/app/actions/beambox/font-funcs';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import textEdit from '@core/app/svgedit/text/textedit';
import type { GeneralFont } from '@core/interfaces/IFont';

interface CheckTarget {
  font: GeneralFont;
  text: string;
}

const byDocumentOrder = (a: Node, b: Node): number =>
  a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;

/**
 * The face and text to check: the selected texts in document order when they share one face, null for
 * mixed faces, no face or no text (no note).
 */
const getCheckTarget = (textElements: SVGTextElement[]): CheckTarget | null => {
  if (textElements.length === 0) return null;

  const elements = [...textElements].sort(byDocumentOrder);
  const postscriptName = textEdit.getFontPostscriptName(elements[0]);

  if (!postscriptName || elements.some((el) => textEdit.getFontPostscriptName(el) !== postscriptName)) return null;

  const text = elements.map((el) => el.textContent ?? '').join('\n');

  if (!text) return null;

  const knownFont = FontFuncs.getFontOfPostscriptName(postscriptName);
  // the lookup falls back to another face on a miss: then only the name is known (no desktop path)
  const font =
    knownFont?.postscriptName === postscriptName
      ? knownFont
      : ({
          family: textEdit.getFontFamilyData(elements[0]).replace(/^['"]|['"]$/g, ''),
          postscriptName,
        } as GeneralFont);

  return { font, text };
};

interface CheckResult {
  chars: string[];
  elements: SVGTextElement[];
  fontKey: string;
  historyVersion: number;
}

const isSameTarget = (a: CheckTarget | null, b: CheckTarget | null): boolean =>
  !!a && !!b && a.font.postscriptName === b.font.postscriptName && a.text === b.text;

/**
 * Characters the face of the selected texts cannot display, for the note under the font picker; null when
 * there is nothing to show (all present, mixed faces, not checked yet or inconclusive).
 *
 * Checked when the selection or the face shown in the panel changes and after every history change (a font
 * applied, a canvas or panel text edit finished, undo, redo), never per keystroke. The check never loads a
 * font (see checkMissingGlyphsOfLoadedFont); a result that arrives after the selection, face or text
 * changed is dropped.
 */
export const useMissingGlyphs = (textElements: SVGTextElement[], fontKey: string): null | string[] => {
  const historyVersion = useHistoryStore((state) => state.version);
  // the panel gets a new array on every render: only a different set of elements is a new selection
  const [elements, setElements] = useState(textElements);
  const [result, setResult] = useState<CheckResult | null>(null);

  if (elements.length !== textElements.length || elements.some((el, i) => el !== textElements[i])) {
    setElements(textElements);
  }

  useEffect(() => {
    const target = getCheckTarget(elements);

    if (!target) return undefined;

    let isCurrent = true;

    const check = async () => {
      const chars = await checkMissingGlyphsOfLoadedFont(target.font, target.text);

      if (!isCurrent || !chars?.length || !isSameTarget(target, getCheckTarget(elements))) return;

      setResult({ chars, elements, fontKey, historyVersion });
    };

    check();

    return () => {
      isCurrent = false;
    };
  }, [elements, historyVersion, fontKey]);

  // a result belongs to one selection, face and history state: any change hides it until checked again
  return result?.elements === elements && result.historyVersion === historyVersion && result.fontKey === fontKey
    ? result.chars
    : null;
};

export default useMissingGlyphs;
