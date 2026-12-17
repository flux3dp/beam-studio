import { drawOrientedBitmap } from './drawOrientedBitmap';

it.each([
  [1, false, 0],
  [2, true, 0],
  [3, false, 2],
  [4, true, 2],
  [5, true, 1],
  [6, false, 1],
  [7, true, -1],
  [8, false, -1],
] as const)('matches grayscale bitmap placement for EXIF %d', (orientation, flip, turns) => {
  const canvas = document.createElement('canvas');
  const image = new Image();
  const ctx = {
    canvas,
    drawImage: jest.fn(),
    restore: jest.fn(),
    rotate: jest.fn(),
    save: jest.fn(),
    scale: jest.fn(),
    translate: jest.fn(),
  };

  drawOrientedBitmap(ctx as unknown as CanvasRenderingContext2D, image, 90, 60, orientation);
  expect([canvas.width, canvas.height]).toEqual(orientation > 4 ? [60, 90] : [90, 60]);
  expect(ctx.translate).toHaveBeenCalledWith(canvas.width / 2, canvas.height / 2);
  expect(ctx.scale).toHaveBeenCalledTimes(flip ? 1 : 0);
  expect(ctx.rotate).toHaveBeenCalledWith((turns * Math.PI) / 2);
  expect(ctx.drawImage).toHaveBeenCalledWith(image, -45, -30, 90, 60);
  expect(ctx.restore).toHaveBeenCalledTimes(1);
});
