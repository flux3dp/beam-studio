import { SVGPathData } from 'svg-pathdata';

// A new moveto never closes the previous contour, even when it starts at the same point.
export function hasClosedContours(d: string): boolean {
  let startX = 0;
  let startY = 0;
  let x = 0;
  let y = 0;
  let drawn = false;
  const closed = () => Math.abs(x - startX) < 1e-8 && Math.abs(y - startY) < 1e-8;

  try {
    for (const command of new SVGPathData(d).toAbs().commands) {
      if (command.type === SVGPathData.MOVE_TO) {
        if (!closed()) return false;

        startX = x = command.x;
        startY = y = command.y;
      } else if (command.type === SVGPathData.CLOSE_PATH) {
        x = startX;
        y = startY;
      } else {
        if ('x' in command) x = command.x;

        if ('y' in command) y = command.y;

        drawn = true;
      }
    }
  } catch {
    return false;
  }

  return drawn && closed();
}
