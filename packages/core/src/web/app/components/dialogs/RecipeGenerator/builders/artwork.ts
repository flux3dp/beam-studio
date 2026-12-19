import paper from 'paper';

import { collectPathItems } from '@core/helpers/generator/collectPathItems';
import { loadShape } from '@core/helpers/generator/loadShape';

import { fitInto, withPaperProject } from './geometry';

// The browser's SVG can contain multiple groups and transforms. Only normalized path data
// crosses into the recipe. Keep counters such as the centre of a flower intact.
export const normalizeArtwork = (source: string): string =>
  withPaperProject(() => {
    const imported = paper.project.importSVG(source, { expandShapes: true, insert: false });
    const paths = collectPathItems(imported).filter((path) => !path.clipMask && path.visible);
    let ink = paths[0];

    if (!ink) throw new Error('Empty element');

    for (const path of paths.slice(1)) ink = ink.unite(path, { insert: false });

    if (
      !(ink instanceof paper.Path || ink instanceof paper.CompoundPath) ||
      !fitInto(ink, { height: 100, width: 100, x: 0, y: 0 }) ||
      !Number.isFinite(ink.area) ||
      Math.abs(ink.area) < 1e-6
    ) {
      throw new Error('Invalid element');
    }

    return ink.pathData;
  });

const cache = new Map<string, Promise<string>>();

export const loadIcon = async (key: string): Promise<string> => {
  const cached = cache.get(key);

  if (cached) return cached;

  const resolve = async () => {
    const source = await loadShape(key);

    if (!source) throw new Error('Element unavailable');

    return normalizeArtwork(source);
  };
  const pending = resolve();

  if (cache.size >= 48) cache.delete(cache.keys().next().value!);

  cache.set(key, pending);
  try {
    return await pending;
  } catch (error) {
    if (cache.get(key) === pending) cache.delete(key);

    throw error;
  }
};

export const loadArtwork = async (...keys: Array<string | undefined>) => {
  const entries = await Promise.all(
    keys.filter((key): key is string => Boolean(key)).map(async (key) => [key, await loadIcon(key)] as const),
  );

  return Object.fromEntries(entries);
};
