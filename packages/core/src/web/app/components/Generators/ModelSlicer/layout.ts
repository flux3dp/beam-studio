import type Shape from '@doodle3d/clipper-js';
import type { Point } from '@doodle3d/clipper-js';

import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';

import { UM } from './sections';
import type { ModelPlan, Settings } from './types';
import { SliceError, TILT } from './types';

const GAP = 2 * UM;
const scene = (v: number) => v / (UM / SCENE_PER_MM);

const previewPath = (path: Point[]) => 'M' + path.map(({ X, Y }) => [X / UM, Y / UM].join(',')).join('L') + 'Z';

// The front-facing segments of a contour project to the visible edge of its extruded board.
// Both the exterior and the inner returns of holes use the normalized Clipper winding.
export function previewLayer(layer: Shape, thickness: number): ModelPlan['layers'][number] {
  const height = thickness / TILT;
  const walls: string[] = [];

  for (const path of layer.paths) {
    path.forEach(({ X, Y }, i) => {
      const to = path[(i + 1) % path.length];

      if (to.X < X) {
        walls.push(`M${X / UM},${Y / UM}L${to.X / UM},${to.Y / UM}v${height}L${X / UM},${Y / UM + height}Z`);
      }
    });
  }

  const { bottom, left, right, top } = layer.shapeBounds();

  return {
    face: layer.paths.map(previewPath).join(''),
    size: [(right - left) / UM, (bottom - top) / UM],
    wall: walls.join(''),
  };
}

interface Row {
  height: number;
  page: number;
  x: number;
  y: number;
}

export function layout(layers: Shape[][], { bed, thickness }: Settings) {
  const [maxWidth, maxHeight] = bed.map((v) => Math.round(v * UM));
  const rows: Row[] = [];
  const labels: ModelPlan['labels'] = [];
  const build: ModelPlan['build'] = {
    cut: [],
    engrave: [],
    font: null,
    heightMm: 0,
    pages: [[]],
    parts: [],
    widthMm: 0,
  };
  const pieces = layers.flatMap((parts, level) =>
    parts.map((part, i) => {
      const { bottom, left, right, top } = part.shapeBounds();

      return {
        cx: (left + right) / 2,
        cy: (top + bottom) / 2,
        height: bottom - top,
        level,
        name: (level + 1).toString().padStart(2, '0') + (parts.length > 1 ? '.' + (i + 1) : ''),
        part,
        width: right - left,
      };
    }),
  );

  // Decreasing-height shelves. Rotate on the sheet only, with the inverse pose in Assembly Lab.
  pieces.sort((a, b) => Math.min(b.height, b.width) - Math.min(a.height, a.width));

  let bottom = 0;
  let page = 0;

  for (const piece of pieces) {
    const { cx, cy, height, level, part, width } = piece;
    const candidates = [
      { height, rotated: false, width },
      { height: width, rotated: true, width: height },
    ]
      .filter((option) => option.width <= maxWidth && option.height <= maxHeight)
      .sort((a, b) => a.height - b.height);

    if (!candidates.length) throw new SliceError('bed', level + 1);

    let placement = candidates[0];
    let row: Row | undefined;

    for (const existing of rows) {
      const fits = candidates.find((c) => c.height <= existing.height && existing.x + c.width <= maxWidth);

      if (fits) {
        placement = fits;
        row = existing;
        break;
      }
    }

    if (!row) {
      if (bottom + placement.height > maxHeight) {
        if (build.pages.length >= 32) throw new SliceError('limit', level + 1);

        page += 1;
        build.pages.push([]);
        bottom = 0;
      }

      row = { height: placement.height, page, x: 0, y: bottom };
      rows.push(row);
      bottom += placement.height + GAP;
    }

    const { rotated } = placement;
    const x = row.x + placement.width / 2;
    const y = row.y + placement.height / 2;
    const cuts: number[] = [];

    // separateShapes puts the outline first. Cut internal voids before releasing each piece.
    for (const path of [...part.paths].reverse()) {
      const d = path.map(({ X, Y }) => {
        const dx = X - cx;
        const dy = Y - cy;

        return [scene(x + (rotated ? -dy : dx)), scene(y + (rotated ? dx : dy))].join(',');
      });

      const cut = build.cut.push('M' + d.join('L') + 'Z') - 1;

      cuts.push(cut);
      build.pages[row.page].push(cut);
    }

    labels.push({
      height: placement.height / UM,
      layer: level + 1,
      name: piece.name,
      page: row.page,
      width: placement.width / UM,
      x: x / UM,
      y: y / UM,
    });
    build.parts.push({
      color: level % 2 ? '#C99763' : '#E9C493',
      cuts,
      name: piece.name,
      position: [cx / UM, -cy / UM, (level + 0.5) * thickness],
      rotation: rotated ? [0, 0, Math.SQRT1_2, Math.SQRT1_2] : [0, 0, 0, 1],
      thickness,
    });
    build.widthMm = Math.max(build.widthMm, (row.x + placement.width) / UM);
    build.heightMm = Math.max(build.heightMm, (row.y + placement.height) / UM);
    row.x += placement.width + GAP;
  }

  build.parts.sort((a, b) => a.position[2] - b.position[2]);

  return { build, labels };
}
