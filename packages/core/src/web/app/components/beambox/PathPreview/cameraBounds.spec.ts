import { clampCameraCenter, getPreviewBed } from './cameraBounds';

const viewport = { height: 600, width: 800 };
// 300 x 200 mm bed at 2 px/mm: 600 x 400 px
const bed = getPreviewBed(300, 200);

describe('clampCameraCenter', () => {
  it('leaves a centre inside the bounds unchanged', () => {
    expect(clampCameraCenter({ bed, center: [150, -100], scale: 2, viewport })).toEqual([150, -100]);
  });

  it('pulls a centre far to the right back so exactly 64 px of bed remain', () => {
    const [x, y] = clampCameraCenter({ bed, center: [5000, -100], scale: 2, viewport });
    // bed right edge in viewport px: (300 - x) * 2 + 400
    const rightPx = (300 - x) * 2 + viewport.width / 2;

    expect(rightPx).toBeCloseTo(64);
    expect(y).toBe(-100);
  });

  it('pulls a centre far to the left back so exactly 64 px of bed remain', () => {
    const [x] = clampCameraCenter({ bed, center: [-5000, -100], scale: 2, viewport });
    const leftPx = (0 - x) * 2 + viewport.width / 2;

    expect(viewport.width - leftPx).toBeCloseTo(64);
  });

  it('clamps each axis independently', () => {
    const [x, y] = clampCameraCenter({ bed, center: [150, 5000], scale: 2, viewport });
    // top edge of the bed (world y 0) relative to the viewport centre, px; the bottom edge is at -300
    const topPx = (0 - y) * 2;

    expect(x).toBe(150);
    expect(topPx - -viewport.height / 2).toBeCloseTo(64);
  });

  it('keeps a bed narrower than 64 px fully visible', () => {
    // 300 mm at 0.1 px/mm = 30 px wide
    const [x] = clampCameraCenter({ bed, center: [100000, -100], scale: 0.1, viewport });
    const leftPx = (0 - x) * 0.1 + viewport.width / 2;
    const rightPx = (300 - x) * 0.1 + viewport.width / 2;

    expect(leftPx).toBeGreaterThanOrEqual(-1e-9);
    expect(rightPx).toBeCloseTo(30);
  });

  it('shifts the bounds with the job origin', () => {
    const shifted = getPreviewBed(300, 200, { x: 100, y: 50 });

    expect(shifted).toEqual({ x: { max: 200, min: -100 }, y: { max: 50, min: -150 } });

    const [x] = clampCameraCenter({ bed: shifted, center: [5000, -100], scale: 2, viewport });

    expect((200 - x) * 2 + viewport.width / 2).toBeCloseTo(64);
  });

  it('never needs more than the viewport', () => {
    const [x] = clampCameraCenter({ bed, center: [5000, -100], scale: 2, viewport: { height: 600, width: 40 } });
    const rightPx = (300 - x) * 2 + 20;

    expect(rightPx).toBeCloseTo(40);
  });
});
