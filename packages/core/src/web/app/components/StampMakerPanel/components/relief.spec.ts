import { Vector3 } from 'three';

import { initialView, project, renderModel } from '@core/app/components/common/StampPreview/model';

import { bitmapModel } from './bitmap';
import { prepareGrid, rasterize, scanAxes } from './relief';

const model = {
  height: 2,
  outline: [new Vector3(-2, -1), new Vector3(2, -1), new Vector3(2, 1), new Vector3(-2, 1)],
  surface: document.createElement('canvas'),
  width: 4,
};

const renderSection = (samples: number[], yaw = 0) => {
  const viewport = { height: 80, width: 160 };
  const projection = { ...project(model, { pitch: 0, yaw }, viewport), scale: 30 };
  const axes = scanAxes(projection, viewport);
  const grid = new ImageData(samples.length, 1);
  const output = new ImageData(axes.width, axes.height);

  samples.forEach((value, i) => {
    grid.data[i * 4] = value;
  });
  rasterize(output, {
    axes,
    centerX: 80,
    centerY: 40,
    depth: 1,
    grid: prepareGrid(grid),
    mm: model,
    projection,
  });

  const at = (x: number, channel = 0) => output.data[(40 * axes.width + x) * 4 + channel];

  let right = axes.width - 1;

  while (right >= 0 && at(right, 3) === 0) right--;

  return { at, right };
};

describe('software height field', () => {
  it('uses physical slope normals to light opposite slopes differently at the same height', () => {
    const { at } = renderSection([0, 85, 170, 255, 255, 170, 85, 0]);

    expect(at(49)).toBeGreaterThan(at(110));
    expect(at(80)).toBeGreaterThan(at(24));
    expect(at(49, 3)).toBe(255);
    expect(at(110, 3)).toBe(255);
  });

  it('projects the silhouette continuously with height, without translucent copies', () => {
    const floor = renderSection([0], Math.PI / 4);
    const slope = renderSection([128], Math.PI / 4);
    const top = renderSection([255], Math.PI / 4);

    const edge = (z: number) => Math.round(80 + 30 * (2 + z) * Math.SQRT1_2) - 1;

    expect(floor.right).toBe(edge(0));
    expect(slope.right).toBe(edge(128 / 255));
    expect(top.right).toBe(edge(1));
    for (let x = 38; x < 143; x++) expect(top.at(x, 3)).toBe(255);
  });

  it('lets a near raised edge hide the lower surface until the profile becomes visible again', () => {
    const raised = renderSection([255], Math.PI / 3);
    const floor = renderSection([0], Math.PI / 3);
    const lip = renderSection(
      Array.from({ length: 80 }, (_, i) => (i < 30 ? 255 : 0)),
      Math.PI / 3,
    );

    expect(lip.at(82)).toBe(raised.at(82));
    expect(lip.at(82)).not.toBe(floor.at(82));
    expect(lip.at(104)).toBe(floor.at(104));
  });

  it('reuses the sampled height field while rotating and zooming without touching WebGL', () => {
    const stamp = bitmapModel({
      canvas: document.createElement('canvas'),
      contact: new Uint8ClampedArray(8),
      mm: model,
      pixels: { height: 2, width: 4 },
    });
    const preview = document.createElement('canvas');
    const context = jest.spyOn(preview, 'getContext');

    renderModel(preview, stamp, initialView);
    renderModel(preview, stamp, { pitch: 0, yaw: 0, zoom: 2 });
    expect(context.mock.calls.every(([type]) => type === '2d')).toBe(true);
    expect(preview.getContext('2d')!.drawImage).toHaveBeenCalledTimes(2);
    expect(stamp.surface.getContext('2d')!.getImageData).toHaveBeenCalledTimes(1);
  });
});
