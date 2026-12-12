// Keep Potrace and its path utilities out of the normal import path.
export async function loadLocalGlyphs() {
  const { createLocalGlyphs } = await import('./localGlyphs');

  return createLocalGlyphs();
}
