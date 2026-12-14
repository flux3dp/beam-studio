import fontFuncs, { convertTextToPathByFontkit, getFontObj } from '@core/app/actions/beambox/font-funcs';
import { getBundledFont } from '@core/helpers/fonts/bundledFonts';
import { isSingleLineFont } from '@core/helpers/fonts/singleLineFont';
import weldPath from '@core/helpers/path/weldPath';

// Read rendered character positions without starting the destructive Convert to Path action.
export async function outlineGlyphs(el: SVGElement, signal?: AbortSignal, weld = false): Promise<string> {
  await document.fonts.ready;
  signal?.throwIfAborted();

  const name = el.getAttribute('font-postscript');
  const family = (el.getAttribute('font-family') || '').replace(/^['"]|['"]$/g, '');
  const italic = el.getAttribute('font-style') === 'italic';
  const weight = Number.parseInt(el.getAttribute('font-weight') || '400', 10);
  const font = name
    ? fontFuncs.getFontOfPostscriptName(name)
    : fontFuncs.requestFontByFamilyAndStyle({ family, italic, style: undefined, weight });

  if (
    !font ||
    (name ? font.postscriptName !== name : font.family !== family || font.italic !== italic || font.weight !== weight)
  ) {
    throw new Error('Missing font');
  }

  let face = await getFontObj(font);

  // A web catalogue entry may mask the exact same bundled face while offline.
  if (!face && name) {
    signal?.throwIfAborted();

    const local = getBundledFont(name);

    if (local) face = await getFontObj(local);
  }

  signal?.throwIfAborted();

  if (!face || Array.from(el.textContent || '').some((ch) => !face.hasGlyphForCodePoint(ch.codePointAt(0)!))) {
    throw new Error('Missing glyph');
  }

  // Fontkit probes baseline alignment by temporarily replacing the text. Measure
  // those labels on a private copy. Raw SVG text also needs a positioned span.
  let copy: SVGElement | undefined;

  if (!el.childElementCount || el.querySelector('textPath[alignment-baseline], textPath[dominant-baseline]')) {
    const root = el.ownerSVGElement;

    if (!root) throw new Error('Missing text viewport');

    copy = el.cloneNode(true) as SVGElement;
    copy.removeAttribute('id');
    copy.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    copy.style.visibility = 'hidden';

    if (!copy.childElementCount) {
      const span = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');

      span.textContent = copy.textContent;
      copy.replaceChildren(span);
    }

    root.append(copy);
  }

  try {
    const result = convertTextToPathByFontkit(copy ?? el, face, false);

    if (typeof result?.d !== 'string' || !result.d.trim() || /NaN|Infinity/.test(result.d)) {
      throw new Error('Invalid text outline');
    }

    signal?.throwIfAborted();

    return weld && !isSingleLineFont(el) ? weldPath(result.d, result.glyphs) : result.d;
  } finally {
    copy?.remove();
  }
}

// Use the same operation as Weld Text, without replacing the editable object.
// An open single-line font has no filled contours to unite.
export const previewGlyphs = (el: SVGElement, signal: AbortSignal) => outlineGlyphs(el, signal, true);
