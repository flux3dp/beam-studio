import paper from 'paper';

import { initialView, project, renderModel } from '@core/app/components/common/StampPreview/model';

import type { StampShape } from '../../types';

import { buildModel } from './model';
import { dimensions, paintSurface } from './surface';

const makeStamp = () => {
  const cut = new paper.Path.Ellipse(new paper.Rectangle(25, 45, 100, 60));
  const engraving = new paper.Path.Rectangle(new paper.Rectangle(50, 70, 10, 10));
  const shape: StampShape = {
    bounds: cut.bounds.clone(),
    cut,
    engrave: [engraving],
    group: new paper.Group([cut, engraving]),
  };

  return { flipHorizontal: true, shape, sizeRatio: 4.5 };
};

beforeEach(() => {
  jest.clearAllMocks();
  paper.setup(document.createElement('canvas'));
});

describe('stamp contact surface', () => {
  it.each([true, false])('reverses the die on paper with export flip %s', (flipHorizontal) => {
    const props = { ...makeStamp(), flipHorizontal };
    const { group } = props.shape;
    const before = group.children.map((item) => (item as paper.PathItem).pathData);
    const die = document.createElement('canvas');
    const paperCanvas = document.createElement('canvas');

    const ctx = die.getContext('2d')!;
    const operations: string[] = [];

    jest.spyOn(ctx, 'fill').mockImplementation(() => {
      operations.push(ctx.globalCompositeOperation);
    });
    paintSurface(die, props, 'die');
    paintSurface(paperCanvas, props, 'paper');
    expect(die.width).toBe(1024);
    expect(die.height).toBe(614);
    expect(die.getContext('2d')!.scale).toHaveBeenCalledWith((flipHorizontal ? -1 : 1) * 10.24, 614 / 60);
    expect(paperCanvas.getContext('2d')!.scale).toHaveBeenCalledWith((flipHorizontal ? 1 : -1) * 10.24, 614 / 60);
    expect(operations).toEqual(['source-over', 'destination-out']);
    expect(group.children.map((item) => (item as paper.PathItem).pathData)).toEqual(before);
  });
});

describe('stamp model', () => {
  it('extrudes an off-origin elliptical cut in millimeters and preserves its aspect ratio on resize', () => {
    const props = makeStamp();
    const model = buildModel(props);

    expect(dimensions(props.shape, 9)).toMatchObject({ height: 54, width: 90 });
    expect(model).toMatchObject({ height: 27, width: 45 });
    expect(Math.min(...model.outline.map((p) => p.x))).toBeCloseTo(-22.5);
    expect(Math.max(...model.outline.map((p) => p.y))).toBeCloseTo(13.5);
    expect(model.outline.every(({ x, y }) => Math.abs((x / 22.5) ** 2 + (y / 13.5) ** 2 - 1) < 0.001)).toBe(true);
  });

  it('projects the side walls only at nonzero tilt and bounds the number of relief samples', () => {
    const model = buildModel(makeStamp());
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const front = { pitch: 0, yaw: 0 };

    expect(project(model, front, canvas).depth.z).toBe(1);
    expect(project(model, initialView, canvas).depth.z).toBeLessThan(1);
    renderModel(canvas, model, front);
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(ctx.drawImage).toHaveBeenCalledTimes(1);
    jest.clearAllMocks();
    renderModel(canvas, model, initialView);
    expect(ctx.stroke).toHaveBeenCalled();
    expect(jest.mocked(ctx.drawImage).mock.calls.length).toBeGreaterThan(1);
    expect(jest.mocked(ctx.drawImage).mock.calls.length).toBeLessThanOrEqual(13);
  });
});
