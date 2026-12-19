import { SVGPathData as SVG } from 'svg-pathdata';

import { recipeSheets } from '@core/helpers/generator/recipeKit';

import { buildParts } from '../../beambox/PathPreview/AssemblyLab/buildParts';
import type { Source, SurfaceArt } from '../../beambox/PathPreview/AssemblyLab/types';
import { createView } from '../../beambox/PathPreview/AssemblyLab/view';
import { finishes } from '../../beambox/PathPreview/ObjectPreview/materials';
import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';
import type { RecipePart } from '../../dialogs/RecipeGenerator/types';

import type { Plan } from './types';

const id = 'preview';
const scale = 1 / SCENE_PER_MM;
const noop = () => {};

/** Use exactly the same contours, board thicknesses and poses as Assembly Lab, with no editor side effects. */
export function previewParts(plan: Plan, spread = false) {
  const art = new Map<number, SurfaceArt>();

  recipeSheets(plan).forEach((indices, page) => {
    const marks = plan.engravePages?.[page] ?? (page ? [] : plan.engrave.map((_, index) => index));

    if (!marks.length) return;

    const sheet = {
      height: plan.heightMm * SCENE_PER_MM,
      paths: marks.map((index) => ({ d: plan.engrave[index], fill: true })),
      width: plan.widthMm * SCENE_PER_MM,
    };

    for (const index of indices) art.set(index, sheet);
  });

  // Use the same packed origin as Assembly Lab. Even sub-micron shifts can change
  // how opposing edges round in integer contour space during triangulation.
  const faces: Array<RecipePart & { d?: string }> = (plan.parts ?? []).flatMap((piece) => {
    if (!piece.panels) return [piece];

    const start = new SVG(plan.cut[piece.cuts[0]]).toAbs().commands[0];

    if (start.type !== SVG.MOVE_TO) throw new Error('Invalid blank');

    return piece.panels.map((panel) => ({
      ...piece,
      ...panel,
      d: new SVG(panel.d).toAbs().translate(start.x, start.y).encode(),
    }));
  });
  const sources: Source[] = faces.map(
    (
      {
        color,
        cuts,
        d: face,
        engravingColor,
        interior,
        name,
        opacity,
        position: [x, y, z],
        rotation,
        spread: delta,
        thickness,
      },
      i,
    ) => ({
      canvasId: id,
      group: false,
      id: String(i),
      kit: {
        engravingColor,
        id,
        interior,
        name,
        pose: { position: spread && delta ? [x + delta[0], y + delta[1], z + delta[2]] : [x, y, z], rotation },
        viewDirection: spread ? undefined : plan.viewDirection,
      },
      layers: [
        {
          art: art.get(cuts[0]),
          color: color ?? finishes.wood.color,
          material: opacity === undefined ? 'wood' : 'acrylic',
          opacity,
          outlines: (face ? [face] : cuts.map((index) => plan.cut[index])).map((d) => ({
            d,
            matrix: [scale, 0, 0, scale, 0, 0],
          })),
          thickness,
        },
      ],
      name,
    }),
  );
  const parts = buildParts(sources, [id]);

  if (!parts.length || parts.length !== sources.length) throw new Error('Incomplete assembly preview');

  return parts;
}

export function createPreview(canvas: HTMLCanvasElement) {
  const view = createView(canvas);

  return {
    dispose: view.dispose,
    update(plan: Plan, spread = false) {
      const parts = previewParts(plan, spread);
      const instances = parts.map((part) => ({
        ...part.kit!.pose,
        anchors: [],
        id: part.id,
        partId: part.id,
      }));

      view.update({
        assembly: { id, instances, joints: [], kitId: plan.viewDirection ? id : undefined, name: id },
        conflicts: new Set(),
        focus: null,
        library: new Map(parts.map((part) => [part.id, part])),
        onAnchor: noop,
        onCommit: noop,
        onPick: noop,
        onSelect: noop,
        readOnly: true,
        selected: '',
        snap: false,
        tool: 'move',
      });
      view.fit();
    },
  };
}
