import type paper from 'paper';

export function getCuttingRange(path: paper.Path, point: paper.Point, desiredWidth: number): [number, number] {
  const location = path.getNearestLocation(point);

  if (!location || desiredWidth <= 0 || path.length <= desiredWidth) return [0, 0];

  // On a closed path, an end before the start means the bridge spans the seam.
  if (path.closed) {
    const start = (location.offset - desiredWidth / 2 + path.length) % path.length;

    return [start, (start + desiredWidth) % path.length];
  }

  // Calculate maximum allowed offsets for each side separately
  const maxStartOffset = location.offset; // How much we can go backward
  const maxEndOffset = path.length - location.offset; // How much we can go forward

  // Calculate desired offsets for each side
  const desiredStartOffset = Math.min(desiredWidth / 2, maxStartOffset);
  const desiredEndOffset = Math.min(desiredWidth / 2, maxEndOffset);

  const offsetStart = Math.max(0, location.offset - desiredStartOffset);
  const offsetEnd = Math.min(location.offset + desiredEndOffset, path.length);

  return [offsetStart, offsetEnd];
}
