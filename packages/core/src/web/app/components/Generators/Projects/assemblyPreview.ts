import { recipeSheets } from '@core/helpers/generator/recipeKit';

import { buildParts } from '../../beambox/PathPreview/AssemblyLab/buildParts';
import type { Source, SurfaceArt } from '../../beambox/PathPreview/AssemblyLab/types';
import { createView } from '../../beambox/PathPreview/AssemblyLab/view';
import { finishes } from '../../beambox/PathPreview/ObjectPreview/materials';
import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';

import type { Plan } from './types';

const id = 'preview';
const scale = 1 / SCENE_PER_MM;
const noop = () => {};

/** Use exactly the same contours, board thicknesses and poses as Assembly Lab, with no editor side effects. */
export function previewParts(plan: Plan) {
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

  const sources: Source[] = (plan.parts ?? []).map(
    ({ color, cuts, name, opacity, position, rotation, thickness }, i) => ({
      canvasId: id,
      group: false,
      id: String(i),
      kit: { id, name, pose: { position, rotation } },
      layers: [
        {
          art: art.get(cuts[0]),
          color: color ?? finishes.wood.color,
          material: opacity === undefined ? 'wood' : 'acrylic',
          opacity,
          outlines: cuts.map((index) => ({ d: plan.cut[index], matrix: [scale, 0, 0, scale, 0, 0] })),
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
    update(plan: Plan) {
      const parts = previewParts(plan);
      const instances = parts.map((part) => ({
        ...part.kit!.pose,
        anchors: [],
        id: part.id,
        partId: part.id,
      }));

      view.update({
        assembly: { id, instances, joints: [], name: id },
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
