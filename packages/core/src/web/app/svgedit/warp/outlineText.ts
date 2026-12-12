import fontFuncs, { convertTextToPathByFontkit, getFontObj } from '@core/app/actions/beambox/font-funcs';

const spanAttributes = new Set(['id', 'x', 'y', 'dx', 'dy', 'textLength', 'lengthAdjust', 'data-wrapped']);

// Work on the displayed element: fontkit reads per-character positions from live tspans.
// Unlike the canvas Convert to Path action this produces no document or history changes.
export async function outlineText(el: SVGElement): Promise<string> {
  const spans = Array.from(el.children);

  if (
    !spans.length ||
    el.hasAttribute('rotate') ||
    spans.some(
      (span) =>
        span.localName !== 'tspan' ||
        span.children.length ||
        span.getAttribute('lengthAdjust') === 'spacingAndGlyphs' ||
        span
          .getAttributeNames()
          .some(
            (attr) =>
              !spanAttributes.has(attr) &&
              !(
                attr === 'vector-effect' &&
                span.getAttribute(attr) === 'non-scaling-stroke' &&
                el.getAttribute(attr) === 'non-scaling-stroke'
              ),
          ),
    )
  ) {
    throw new Error('Unsupported text layout');
  }

  await document.fonts.ready;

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

  const face = await getFontObj(font);

  if (!face || Array.from(el.textContent || '').some((ch) => !face.hasGlyphForCodePoint(ch.codePointAt(0)!))) {
    throw new Error('Missing glyph');
  }

  const result = convertTextToPathByFontkit(el, face, false);

  if (typeof result?.d !== 'string' || !result.d.trim()) throw new Error('Empty text outline');

  return result.d;
}
