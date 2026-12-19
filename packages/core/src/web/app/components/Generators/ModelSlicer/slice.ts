import type Shape from '@doodle3d/clipper-js';

import { layout, previewLayer } from './layout';
import type { Mesh } from './mesh';
import { contactArea, drill, section } from './sections';
import type { Axis, Comparison, Failure, ModelPlan, Progress, Settings, XYZ } from './types';
import { AXES, MAX_LAYERS, SliceError } from './types';

export const failure = (error: unknown): Failure =>
  error instanceof SliceError ? { error: error.code, layer: error.layer } : { error: 'failed' };

function sliceAlong(
  mesh: Mesh,
  settings: Settings,
  axis: Axis,
  target: number,
  progress: (p: Progress) => void,
): ModelPlan {
  const index = AXES.indexOf(axis);
  const { thickness } = settings;
  const requested = target / thickness;
  // Decimal settings such as 53.3 / 2.6 can land one ULP below a half layer.
  const count = Math.max(1, Math.round(requested + Number.EPSILON * requested));

  if (count > MAX_LAYERS || !(target > 0) || !Number.isFinite(count)) throw new SliceError('layers');

  const actual = thickness * count;
  const scale = actual / mesh.size[index];
  const width = mesh.size[(index + 1) % 3] * scale;
  const depth = mesh.size[(index + 2) % 3] * scale;

  if (!Number.isFinite(scale + width + depth) || Math.max(width, depth) > 10000) throw new SliceError('bed');

  const layers: Shape[] = [];
  let vertices = 0;

  for (let i = 0; i < count; i++) {
    const height = ((i + 0.5) / count - 0.5) * mesh.size[index];
    const shape = section(mesh, index, scale, height, i + 1);

    layers.push(shape);
    vertices += shape.paths.reduce((sum, path) => sum + path.length, 0);

    if (vertices > 90000) throw new SliceError('limit', i + 1);

    progress({ axis, count, layer: i + 1 });
  }

  const offsets = drill(layers, settings);
  const parts = layers.map((layer) =>
    layer.separateShapes().sort((a, b) => a.shapeBounds().left - b.shapeBounds().left),
  );

  if (parts.flat().length > 160) throw new SliceError('limit');

  const minimum = contactArea(parts);
  const { build, labels } = layout(parts, settings);

  return {
    actual,
    build,
    count,
    labels,
    layers: layers.map((layer) => previewLayer(layer, thickness)),
    minimum,
    offsets,
    sheets: build.pages.length,
    size: [width, depth],
    target,
  };
}

/** Compare all directions at the same requested model scale. Each candidate independently
 * snaps to whole sheets, scaling all three dimensions together. */
export function compare(mesh: Mesh, settings: Settings, progress: (p: Progress) => void): Comparison {
  const { axis, bed, diameter, height, offsets, spacing, thickness, unit } = settings;
  const sourceScale = unit === 'in' ? 25.4 : 1;
  const dimensions: XYZ = [mesh.size[0] * sourceScale, mesh.size[1] * sourceScale, mesh.size[2] * sourceScale];
  const ratio = height === null ? 1 : height / dimensions[AXES.indexOf(axis)];

  if (
    ![...bed, diameter, spacing, thickness, ratio, ...(offsets ?? [])].every(Number.isFinite) ||
    !(ratio > 0) ||
    thickness < 0.1 ||
    thickness > 30 ||
    bed.some((v) => v <= 0) ||
    diameter < 0 ||
    diameter > 20 ||
    spacing < 0 ||
    spacing > 1000
  ) {
    throw new SliceError('failed');
  }

  const compute = (direction: Axis): Failure | ModelPlan => {
    try {
      return sliceAlong(mesh, settings, direction, dimensions[AXES.indexOf(direction)] * ratio, progress);
    } catch (exception) {
      return failure(exception);
    }
  };
  const selected = compute(axis);
  const summarize = (direction: Axis) => {
    const plan = direction === axis ? selected : compute(direction);

    if ('error' in plan) return plan;

    return { count: plan.count, minimum: plan.minimum, sheets: plan.sheets };
  };

  return { axes: { X: summarize('X'), Y: summarize('Y'), Z: summarize('Z') }, dimensions, selected };
}
