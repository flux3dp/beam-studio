import { commonLineJobScene } from './commonLine/jobScene';
import { dashedJobScene } from './dashes/jobScene';
import { kerfJobScene } from './kerf/jobScene';

/** Both machine exporters and local simulation use this order. Never merge expanded
 * dashes or compensated contours, even when another layer requests either feature. */
export function prepareCutScene(
  source: Element,
  canvasId?: string,
  workarea?: string,
  minY = 0,
  signal?: AbortSignal,
): Element | Promise<Element> {
  const merged = commonLineJobScene(source, canvasId, workarea);
  const cuts = kerfJobScene(merged, canvasId, workarea, minY, merged !== source);

  return dashedJobScene(cuts, canvasId, cuts !== source, signal);
}
