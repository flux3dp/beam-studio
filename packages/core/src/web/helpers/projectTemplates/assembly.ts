import type { RecipePart } from '@core/app/components/dialogs/RecipeGenerator/types';
import { cutAttribute, recipeSheets, recordRecipeKit } from '@core/helpers/generator/recipeKit';

import kits from './assemblies.json';
import layouts from './assemblyLayouts.json';
import { prepareTemplateLayers } from './scoreLayers';

type KitId = keyof typeof kits;

// World-space camera offsets from the model center. Keep the wall mount nearly frontal.
const viewDirections: Partial<Record<KitId, RecipePart['position']>> = {
  'cardboard-deer-head': [0.07, -1, 0.052],
  'workshop-storage-set': [0.445, -1, 0.377],
};

export function assemblyLayout(id: string, checksum: string) {
  if (!Object.hasOwn(kits, id)) return undefined;

  return layouts[id as KitId].find((entry) => entry.checksums.includes(checksum));
}

/** Only called on the original, checksum-verified BVG. Scoring also applies to unassembled templates. */
export function withAssembly(scene: string, id: string, checksum: string, title: string): string {
  const layout = assemblyLayout(id, checksum);

  if (!layout && !/score/i.test(scene)) return scene;

  const { layers, operation, root } = prepareTemplateLayers(scene);

  if (!layout) return new XMLSerializer().serializeToString(root);

  const { order, turns } = layout;
  const kit = kits[id as KitId];
  // Duplicate stroke edges would turn the storage panels into thin outlines
  // under even-odd fill. Keep their original editable paths on the sheet.
  const ignored = [...('scraps' in kit ? kit.scraps : []), ...('strokeEdges' in kit ? kit.strokeEdges : [])];
  const scraps = new Set(ignored.map((i) => order[i]));
  const cut: string[] = [];
  const indicesByPath: number[] = [];
  const sheets = layers
    .filter((layer) => operation(layer) === 'Cut')
    .map((element) => {
      const created: SVGPathElement[] = [];
      const indices: number[] = [];

      for (const path of element.querySelectorAll<SVGPathElement>(':scope > path')) {
        if (scraps.has(indicesByPath.length)) {
          path.setAttribute(cutAttribute, 'scrap');
          indicesByPath.push(-1);
          continue;
        }

        indicesByPath.push(cut.length);
        indices.push(cut.length);
        cut.push(path.getAttribute('d') ?? '');
        created.push(path);
      }

      return { created, indices, layer: { element } };
    });
  const parts = kit.parts.map(
    (part, i): RecipePart => ({
      ...part,
      // JSON imports widen the axis literal. recipeSheets validates the whole record below.
      bend: 'bend' in part ? (part.bend as RecipePart['bend']) : undefined,
      cuts: part.cuts.map((index) => indicesByPath[order[index]]),
      packingAngle: turns[i] ? (turns[i] * Math.PI) / 2 : undefined,
      panels: 'panels' in part ? (part.panels as RecipePart['panels']) : undefined,
      position: [part.position[0], part.position[1], part.position[2]],
      rotation: [part.rotation[0], part.rotation[1], part.rotation[2], part.rotation[3]],
    }),
  );

  recipeSheets({
    cut,
    engrave: [],
    pages: sheets.map(({ indices }) => indices),
    parts,
  });
  recordRecipeKit(title, parts, sheets, { template: true, viewDirection: viewDirections[id as KitId] });

  return new XMLSerializer().serializeToString(root);
}
