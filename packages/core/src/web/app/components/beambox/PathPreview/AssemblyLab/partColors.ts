import type { Part, Project } from './types';

/** Only the seeded instance represents the cut part. Copies have their own IDs and finishes. */
export function originalColors({ assemblies }: Project) {
  const colors = new Map<string, string | undefined>();

  for (const { instances, kitId } of assemblies) {
    if (!kitId) continue;

    for (const { color, id, partId } of instances) {
      if (id === partId) colors.set(id, color);
    }
  }

  return colors;
}

export function applyLayerColors(parts: Part[], colors: Project['layerColors']) {
  if (!colors) return parts;

  return parts.map((part) => {
    const key = part.kit?.layerKey;
    const color = key && colors[key];

    return color ? { ...part, sheets: part.sheets.map((sheet) => ({ ...sheet, color })) } : part;
  });
}
