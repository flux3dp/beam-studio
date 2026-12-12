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
  const byPath = new Map<string, Part>();
  const byPiece = new Map<number, string>();
  const byLayer = new Map<string, string>();
  const colors = originalColors(project);
  const pieceDefaults = new Map<number, string>();
  const pieceColors = new Map(local.pieceColors);
  const layerColors = new Map(local.layerColors);
  const names = new Map<number, string>();

  for (const part of parts) {
    if (part.canvasId !== canvasId || !part.kit?.pathIds) continue;

    for (const id of part.kit.pathIds) byPath.set(id, part);
  }

  for (const [index, { layer, sourceId }] of pieces.entries()) {
    const part = sourceId && byPath.get(sourceId);

    if (!part || !part.kit?.layerKey) continue;

    pieceDefaults.set(index, part.sheets.at(-1)!.color);
    names.set(index, part.name);

    if (colors.has(part.id)) {
      byPiece.set(index, part.id);

      const color = colors.get(part.id);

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

    const id = byPiece.get(key);

    if (!id) return { patch: { pieceColors: setColor(local.pieceColors, key, color) } };

    const assemblies = project.assemblies.map((assembly) => {
      if (!assembly.kitId) return assembly;

      const instances = assembly.instances.map((item) =>
        item.id === id && item.partId === id ? { ...item, color } : item,
      );

      return { ...assembly, instances };
    });

    return { project: { ...project, assemblies } };
  };

  return { appearance: { ...local, layerColors, pieceColors, pieceDefaults }, change, names };
}
