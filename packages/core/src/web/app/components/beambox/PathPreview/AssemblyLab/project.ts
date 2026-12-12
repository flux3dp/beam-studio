import { maxLayoutLength } from './fileScene';
import type { Assembly, Instance, Part, Project, Vec3 } from './types';

export const newId = () => globalThis.crypto?.randomUUID?.() ?? 'a' + Math.random().toString(36).slice(2);
export const emptyAssembly = (name: string): Assembly => ({ id: newId(), instances: [], joints: [], name });
export const place = (part: Part, position: Vec3): Instance => ({
  anchors: [],
  id: newId(),
  partId: part.id,
  position,
  rotation: [0, 0, 0, 1],
});

const key = (s: unknown) => typeof s === 'string' && s.length > 0 && s.length <= 256;
const isColor = (value: unknown) => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
const tuple = (v: unknown, size: number, unit = false) =>
  Array.isArray(v) &&
  v.length === size &&
  v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e6) &&
  (!unit || Math.abs(Math.hypot(...(v as number[])) - 1) < 1e-5);

function validate(item: Assembly) {
  if (
    !key(item.id) ||
    !key(item.name) ||
    !Array.isArray(item.instances) ||
    item.instances.length > 512 ||
    !Array.isArray(item.joints) ||
    item.joints.length > 512 ||
    (item.kitId !== undefined && !key(item.kitId))
  ) {
    return false;
  }

  const refs = new Map<string, Set<string>>();
  const parents = new Map<string, string>();

  for (const piece of item.instances) {
    if (
      !key(piece.id) ||
      !key(piece.partId) ||
      refs.has(piece.id) ||
      (piece.color !== undefined && !isColor(piece.color)) ||
      !tuple(piece.position, 3) ||
      !tuple(piece.rotation, 4, true) ||
      !Array.isArray(piece.anchors) ||
      piece.anchors.length > 128
    ) {
      return false;
    }

    const ids = new Set<string>();

    refs.set(piece.id, ids);
    for (const anchor of piece.anchors) {
      if (!key(anchor.id) || ids.has(anchor.id) || !tuple(anchor.position, 3) || !tuple(anchor.normal, 3, true)) {
        return false;
      }

      ids.add(anchor.id);
    }
  }
  for (const joint of item.joints) {
    if (
      !Number.isFinite(joint.angle) ||
      typeof joint.revolute !== 'boolean' ||
      parents.has(joint.child) ||
      !refs.get(joint.child)?.delete(joint.childAnchor) ||
      !refs.get(joint.parent)?.delete(joint.parentAnchor)
    ) {
      return false;
    }

    parents.set(joint.child, joint.parent);
    for (let id: string | undefined = joint.parent; id; id = parents.get(id)) if (id === joint.child) return false;
  }

  return true;
}

export function decode(data: string): null | Project {
  if (!data || data.length > maxLayoutLength) return null;

  try {
    const project = JSON.parse(data) as Project & { version?: number };
    const { assemblies, dismissed, layerColors } = project;

    if (
      project.version !== 1 ||
      !Array.isArray(assemblies) ||
      !assemblies.length ||
      assemblies.length > 64 ||
      (dismissed !== undefined && (!Array.isArray(dismissed) || !dismissed.every(key))) ||
      (layerColors !== undefined &&
        (!layerColors ||
          typeof layerColors !== 'object' ||
          Array.isArray(layerColors) ||
          !Object.entries(layerColors).every(([id, color]) => key(id) && isColor(color)))) ||
      !assemblies.every(validate) ||
      new Set(assemblies.map((a) => a.id)).size !== assemblies.length ||
      !assemblies.some((item) => item.id === project.active)
    ) {
      return null;
    }

    return { active: project.active, assemblies, dismissed, layerColors };
  } catch {
    return null;
  }
}

export function projectFor(parts: Part[], data: string, name: string) {
  const saved = decode(data);
  const assemblies = saved?.assemblies.slice() ?? [];
  const seeded = new Map<string, Assembly>();
  const seen = new Set([...assemblies.map((a) => a.kitId), ...(saved?.dismissed ?? [])]);

  for (const part of parts) {
    const { kit } = part;

    if (!kit || seen.has(kit.id)) continue;

    let assembly = seeded.get(kit.id);

    if (!assembly) {
      assembly = { ...emptyAssembly(kit.name), id: 'box-' + kit.id, kitId: kit.id };
      seeded.set(kit.id, assembly);
    }

    assembly.instances.push({ ...place(part, kit.pose.position), id: part.id, ...kit.pose });
  }

  assemblies.unshift(...seeded.values());

  if (!assemblies.length) assemblies.push(emptyAssembly(name + ' 1'));

  const active = seeded.size ? assemblies[0].id : (saved?.active ?? assemblies[0].id);

  return { active, assemblies, dismissed: saved?.dismissed, layerColors: saved?.layerColors };
}

export function withoutAssembly(project: Project, id: string): Project {
  const removed = project.assemblies.find((a) => a.id === id);
  const assemblies = project.assemblies.filter((a) => a.id !== id);

  if (!removed || !assemblies.length) return project;

  return {
    ...project,
    active: assemblies[0].id,
    assemblies,
    dismissed: removed.kitId ? [...(project.dismissed ?? []), removed.kitId] : project.dismissed,
  };
}

export const encode = (project: Project) => JSON.stringify({ ...project, version: 1 });
