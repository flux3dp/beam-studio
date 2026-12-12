import fontFuncs, { getFontObj } from '@core/app/actions/beambox/font-funcs';
import { getBundledFonts } from '@core/helpers/fonts/bundledFonts';

import type { ResolveFont } from './text';

// Return only verified outlines here. The caller handles bounded local tracing and compatibility.
export const resolveFont: ResolveFont = async (family, weight, italic) => {
  const matches = (face: ReturnType<typeof getBundledFonts>[number]) =>
    face.family.toLowerCase() === family.toLowerCase() && face.weight === weight && Boolean(face.italic) === italic;

  const candidate = getBundledFonts().find(matches) ?? fontFuncs.requestFontsOfTheFontFamily(family).find(matches);

  if (!candidate || !('path' in candidate || ('url' in candidate && candidate.url?.startsWith('assets/fonts/')))) {
    return undefined;
  }

  return getFontObj(candidate);
};
