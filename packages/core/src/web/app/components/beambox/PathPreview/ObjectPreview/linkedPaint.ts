import { originalColors } from '../AssemblyLab/partColors';
import type { Part, Project } from '../AssemblyLab/types';

import type { Appearance } from './materials';
import type { Piece } from './types';

function setColor<K>(current: Map<K, string> | undefined, key: K, value?: string) {
  const next = new Map(current);

  if (value) next.set(key, value);
  else next.delete(key);

  return next;
}

/** Mesh order can change after clipping. Match the original outer path within this canvas instead. */
export function linkedPaint(local: Appearance, canvasId: string, pieces: Piece[], parts: Part[], project: Project) {
  const byPath = new Map<string, Part[]>();
  const byPiece = new Map<number, Set<string>>();
  const byLayer = new Map<string, string>();
  const colors = originalColors(project);
  const pieceDefaults = new Map<number, string>();
  const pieceColors = new Map(local.pieceColors);
  const layerColors = new Map(local.layerColors);
  const names = new Map<number, string>();

  for (const part of parts) {
    if (part.canvasId !== canvasId || !part.kit?.pathIds) continue;

    for (const id of part.kit.pathIds) {
      const linked = byPath.get(id) ?? [];

      linked.push(part);
      byPath.set(id, linked);
    }
  }

  for (const [index, { layer, sourceId }] of pieces.entries()) {
    const linked = sourceId && byPath.get(sourceId);
    const part = linked && linked[0];

    if (!linked || !part || !part.kit?.layerKey) continue;

    pieceDefaults.set(index, part.sheets.at(-1)!.color);
    names.set(index, part.name);

    // One sheet path can own several folded faces or adjacent wedges. A
    // mixed selection shows the sheet default until painted as a whole.
    const originals = linked.filter(({ id }) => colors.has(id));

    if (originals.length) {
      byPiece.set(index, new Set(originals.map(({ id }) => id)));

      const first = colors.get(originals[0].id);
      const color = originals.every(({ id }) => colors.get(id) === first) ? first : undefined;

      if (color) pieceColors.set(index, color);
      else pieceColors.delete(index);
    }

    if (layer) {
      const key = part.kit.layerKey;
      const color = project.layerColors?.[key];

      byLayer.set(layer, key);

      if (color) layerColors.set(layer, color);
      else layerColors.delete(layer);
    }
  }

  const change = (key: number | string, color?: string): { patch: Partial<Appearance> } | { project: Project } => {
    if (typeof key === 'string') {
      const id = byLayer.get(key);

      if (!id) return { patch: { layerColors: setColor(local.layerColors, key, color) } };

      const next = { ...project.layerColors };

      if (color) next[id] = color;
      else delete next[id];

      return { project: { ...project, layerColors: next } };
    }

    const ids = byPiece.get(key);

    if (!ids) return { patch: { pieceColors: setColor(local.pieceColors, key, color) } };

    const assemblies = project.assemblies.map((assembly) => {
      if (!assembly.kitId) return assembly;

      const instances = assembly.instances.map((item) =>
        item.id === item.partId && ids.has(item.id) ? { ...item, color } : item,
      );

      return { ...assembly, instances };
    });

    return { project: { ...project, assemblies } };
  };

  return { appearance: { ...local, layerColors, pieceColors, pieceDefaults }, change, names };
}
