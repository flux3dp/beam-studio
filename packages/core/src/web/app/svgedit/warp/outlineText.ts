import fontFuncs, { convertTextToPathByFontkit, getFontObj } from '@core/app/actions/beambox/font-funcs';

// Work on the displayed element: fontkit reads per-character positions from live tspans.
// Unlike the canvas Convert to Path action this produces no document or history changes.
export async function outlineText(el: SVGElement): Promise<string> {
  if (!el.querySelector('tspan') || el.querySelector('textPath,tspan[style],tspan[font-family],tspan[font-size]')) {
    throw new Error('Unsupported text layout');
  }

  await document.fonts.ready;
  const name = el.getAttribute('font-postscript');
  const font = name ? fontFuncs.getFontOfPostscriptName(name) : fontFuncs.requestFontByFamilyAndStyle({
    family: el.getAttribute('font-family') || '', italic: el.getAttribute('font-style') === 'italic',
    weight: Number.parseInt(el.getAttribute('font-weight') || '400', 10), style: undefined,
  });
  if (!font || (name && font.postscriptName !== name)) throw new Error('Missing font');
  const face = await getFontObj(font);
  if (!face || Array.from(el.textContent || '').some((ch) => !face.hasGlyphForCodePoint(ch.codePointAt(0)!))) {
    throw new Error('Missing glyph');
  }
  const result = convertTextToPathByFontkit(el,face,false);
  if (typeof result?.d !== 'string' || !result.d.trim()) throw new Error('Empty text outline');
  return result.d;
}
