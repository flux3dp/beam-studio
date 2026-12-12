import type { RecipePart } from '@core/app/components/dialogs/RecipeGenerator/types';
import { cutAttribute, recipeSheets, recordRecipeKit } from '@core/helpers/generator/recipeKit';

import kits from './assemblies.json';
import layouts from './assemblyLayouts.json';

type KitId = keyof typeof kits;

export function assemblyLayout(id: string, checksum: string) {
  if (!Object.hasOwn(kits, id)) return undefined;

  return layouts[id as KitId].find((entry) => entry.checksums.includes(checksum));
}

/** Only called on the original, checksum-verified BVG. Scoring also applies to unassembled templates. */
export function withAssembly(scene: string, id: string, checksum: string, title: string): string {
  const layout = assemblyLayout(id, checksum);

  if (!layout && !/score/i.test(scene)) return scene;

  const root = new DOMParser().parseFromString(scene, 'image/svg+xml').documentElement;
  const layers = Array.from(root.querySelectorAll<SVGGElement>(':scope > g.layer'));
  const operation = (layer: SVGGElement) => layer.querySelector('title')?.textContent?.split('@@')[0].trim();

  for (const layer of layers) {
    if (operation(layer)?.toLowerCase() === 'score') layer.setAttribute('data-template-score', '1');
  }

  if (!layout) return new XMLSerializer().serializeToString(root);

  const { order, turns } = layout;
  const kit = kits[id as KitId];
  // Duplicate stroke edges would turn the storage panels into thin outlines
  // under even-odd fill. Keep their original editable paths on the sheet.
  const ignored = [...('scraps' in kit ? kit.scraps : []), ...('strokeInsets' in kit ? kit.strokeInsets : [])];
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
  recordRecipeKit(title, parts, sheets, { template: true });

  return new XMLSerializer().serializeToString(root);
}
