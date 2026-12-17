import { Group } from 'konva/lib/Group';
import { Line } from 'konva/lib/shapes/Line';

import { brushProps, readWandSource, strokeChangesImage } from './brushMask';

const erase = { points: [110, 270, 238, 270], strokeWidth: 76 };
const repair = { points: [210, 270, 210, 270], restore: true, strokeWidth: 36 };

describe('Image editor manual mask', () => {
  it('samples the filtered bitmap in image space, compositing manual edits only when present', () => {
    const mask = new Group({ scaleX: 2, scaleY: 2, x: 50, y: 70 });
    const source = document.createElement('canvas');

    source.width = 220;
    source.height = 275;

    const draw = jest.spyOn(CanvasRenderingContext2D.prototype, 'drawImage');
    const render = jest.spyOn(mask, 'drawScene');

    try {
      expect(readWandSource(mask, source)).toMatchObject({ height: 275, width: 220 });
      expect(render).not.toHaveBeenCalled();
      mask.add(new Line(brushProps(erase)));
      expect(readWandSource(mask, source)).toMatchObject({ height: 275, width: 220 });
      expect(render).toHaveBeenCalledWith(expect.anything(), mask);
      expect(draw).toHaveBeenCalledWith(source, 0, 0);
      expect(draw.mock.contexts.at(-1)?.globalCompositeOperation).toBe('source-out');
    } finally {
      jest.restoreAllMocks();
      mask.destroy();
    }
  });

  it('adds smooth erase lines and subtracts both clicks and restore lines', () => {
    expect(brushProps(erase)).toMatchObject({
      globalCompositeOperation: 'source-over',
      lineCap: 'round',
      lineJoin: 'round',
      strokeWidth: 76,
      tension: 0.5,
    });
    expect(brushProps(repair)).toMatchObject({
      globalCompositeOperation: 'destination-out',
      radius: 18,
      x: 210,
      y: 270,
    });
    expect(brushProps({ ...erase, restore: true })).toMatchObject({ globalCompositeOperation: 'destination-out' });
  });

  it('bounds readback for a long erasure and stops once a tile changes', () => {
    const mask = new Group();
    const source = document.createElement('canvas');

    source.width = 4000;
    source.height = 3000;

    const read = jest.spyOn(CanvasRenderingContext2D.prototype, 'getImageData');

    try {
      const overlap = new ImageData(512, 512);

      overlap.data[3] = 255;
      read.mockReturnValueOnce(new ImageData(512, 512)).mockReturnValueOnce(overlap);
      expect(strokeChangesImage(mask, source, { points: [0, 0, 3999, 2999], strokeWidth: 40 })).toBe(true);
      expect(read).toHaveBeenCalledTimes(2);
      expect(read).toHaveBeenNthCalledWith(1, 0, 0, 512, 512);
      expect(read).toHaveBeenNthCalledWith(2, 0, 0, 512, 512);
    } finally {
      jest.restoreAllMocks();
      mask.destroy();
    }
  });

  it('clips the overlap check to the source, ignoring stage zoom and pan', () => {
    const mask = new Group({ scaleX: 2, scaleY: 2, x: 50, y: 70 });
    const source = document.createElement('canvas');

    source.width = 220;
    source.height = 275;
    mask.add(new Line(brushProps(erase)));

    const read = jest.spyOn(CanvasRenderingContext2D.prototype, 'getImageData');
    const draw = jest.spyOn(CanvasRenderingContext2D.prototype, 'drawImage');

    try {
      expect(strokeChangesImage(mask, source, { ...repair, points: [-50, 5, -50, 5] })).toBe(false);
      expect(read).not.toHaveBeenCalled();
      expect(strokeChangesImage(mask, source, repair)).toBe(false);
      expect(draw).toHaveBeenCalledWith(source, 192, 252, 28, 23, 0, 0, 28, 23);
      expect(read).toHaveBeenCalledWith(0, 0, 28, 23);

      const overlap = new ImageData(28, 23);

      overlap.data[overlap.data.length - 1] = 1;
      read.mockReturnValueOnce(overlap);
      expect(strokeChangesImage(mask, source, repair)).toBe(true);
    } finally {
      jest.restoreAllMocks();
      mask.destroy();
    }
  });
});
