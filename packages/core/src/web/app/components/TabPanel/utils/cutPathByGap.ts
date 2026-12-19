import paper from 'paper';

import { TARGET_PATH_NAME } from './constant';
import { removePerpendicularLineIfExist } from './removePerpendicularLineIfExist';

/**
 * Options for cutting paths into dashed segments.
 * @param gap - The length of the dash.
 * @param width - The length of the space after the dash, default is equal to gap.
 */
type CutPathOptions = {
  gap: number;
  source: string;
  width?: number;
};

function createDash(path: paper.Path, start: number, end: number): null | paper.Path {
  const tolerance = 1e-9;

  // Skip if the start/end are out of bounds or the length is too small
  if (start < -tolerance || end > path.length + tolerance || end - start < tolerance) {
    return null;
  }

  const validStart = Math.max(0, start);
  const validEnd = Math.min(path.length, end);

  if (validEnd - validStart < tolerance) return null;

  const cloned = path.clone({ insert: false });

  if (validEnd < path.length - tolerance) cloned.splitAt(validEnd);

  return validStart > tolerance ? cloned.splitAt(validStart) : cloned;
}

function processPath(path: paper.Path, gap: number, width: number) {
  const length = path.length;

  if (!(gap > 0 && width > 0 && length > width)) return;

  const source = path.clone({ insert: false });

  if (source.closed) source.splitAt(0);

  // Width is the bridge, not a lower bound on the length of the cut.
  // Keep every complete interval and the shorter final interval if present.
  const dashes: paper.Path[] = [];

  for (let start = width; start < length; start += gap + width) {
    const end = start + gap;
    const remainder = length - end;
    // An incomplete bridge at the seam would merge with the first bridge.
    const finish = path.closed && remainder > 0 && remainder < width ? length : Math.min(end, length);
    const dash = createDash(source, start, finish);

    if (dash && dash.length > 1e-9) dashes.push(dash);
  }

  if (dashes.length) {
    path.parent.addChildren(dashes);
    path.remove();
  }
}

/**
 * Cuts all Path children of a target CompoundPath into dashed segments.
 *
 * @param options - Configuration for the gap and width of dashes.
 * @returns The target CompoundPath containing the dashed segments.
 * @throws Error if the target CompoundPath is not found.
 */
export function cutPathByGap(options: CutPathOptions): paper.CompoundPath {
  const { gap, width = gap } = options;
  const compound = paper.project.getItem({ name: TARGET_PATH_NAME }) as paper.CompoundPath;

  if (!compound) throw new Error(`No compound path found with name ${TARGET_PATH_NAME}`);

  removePerpendicularLineIfExist();
  compound.pathData = options.source;

  const childrenToProcess = [...compound.children];

  childrenToProcess.filter((child) => child instanceof paper.Path).forEach((path) => processPath(path, gap, width));

  return compound;
}
