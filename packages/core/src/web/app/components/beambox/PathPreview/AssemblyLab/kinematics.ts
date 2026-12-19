import { Matrix4, Quaternion, Vector3 } from 'three';

import type { CollisionInput } from './collision';
import type { Anchor, Assembly, Instance, Joint, Part, Pose, Vec3 } from './types';

const unit = new Vector3(1, 1, 1);
const world = (pose: Pose) =>
  new Matrix4().compose(new Vector3(...pose.position), new Quaternion(...pose.rotation), unit);

export function anchorFrame(pose: Pose, anchor: Anchor) {
  return {
    normal: new Vector3(...anchor.normal).transformDirection(world(pose)),
    point: new Vector3(...anchor.position).applyMatrix4(world(pose)),
  };
}

export function collisionInput(assembly: Assembly, library: Map<string, Part>): CollisionInput {
  const parts = new Map<string, Float32Array>();
  const instances: CollisionInput['instances'] = [];

  for (const instance of assembly.instances) {
    const part = library.get(instance.partId);

    if (!part) throw new Error('Missing part');

    for (const [index, sheet] of part.sheets.entries()) {
      const id = part.id + '#' + index;

      if (sheet.bent) {
        for (const [i, slice] of sheet.bent.entries()) {
          const partId = id + '/' + i;

          parts.set(partId, slice.positions);
          instances.push({
            id: instance.id,
            matrix: world(instance).multiply(new Matrix4().fromArray(slice.matrix)).elements,
            partId,
          });
        }
        continue;
      }

      const matrix = world(instance)
        .multiply(new Matrix4().makeTranslation(0, 0, sheet.z))
        .scale(new Vector3(1, 1, sheet.thickness));

      parts.set(id, sheet.positions);
      instances.push({ id: instance.id, matrix: matrix.elements, partId: id });
    }
  }

  return { instances, parts: Array.from(parts, ([id, positions]) => ({ id, positions })) };
}

export function descendants(joints: Joint[], id: string) {
  const visited = new Set([id]);

  for (const parent of visited) {
    for (const joint of joints) if (joint.parent === parent) visited.add(joint.child);
  }

  return visited;
}

const rotateAt = (pivot: Vector3, rotation: Quaternion, target = pivot) => {
  return new Matrix4()
    .makeTranslation(target.x, target.y, target.z)
    .multiply(new Matrix4().makeRotationFromQuaternion(rotation))
    .multiply(new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
};

function apply(assembly: Assembly, id: string, delta: Matrix4) {
  const moving = descendants(assembly.joints, id);
  const instances = assembly.instances.map((item) => {
    if (!moving.has(item.id)) return item;

    const position = new Vector3();
    const rotation = new Quaternion();

    delta.clone().multiply(world(item)).decompose(position, rotation, new Vector3());

    return {
      ...item,
      position: position.toArray() as Vec3,
      rotation: rotation.normalize().toArray() as Instance['rotation'],
    };
  });

  return { ...assembly, instances };
}

export function reposition(assembly: Assembly, id: string, position: Vec3) {
  const item = assembly.instances.find((instance) => instance.id === id);

  if (!item || assembly.joints.some((joint) => joint.child === id)) return assembly;

  const delta = new Vector3(...position).sub(new Vector3(...item.position));

  return apply(assembly, id, new Matrix4().makeTranslation(delta.x, delta.y, delta.z));
}

export function turn(assembly: Assembly, item: Instance, axis: Vec3, angle: number) {
  if (!Number.isFinite(angle) || angle % 360 === 0 || assembly.joints.some((joint) => joint.child === item.id)) {
    return assembly;
  }

  const rotation = new Quaternion().setFromAxisAngle(new Vector3(...axis), (angle * Math.PI) / 180);

  return apply(assembly, item.id, rotateAt(new Vector3(...item.position), rotation));
}

export function jointFor(assembly: Assembly, id: string, anchor: string) {
  return assembly.joints.find(
    (j) => (j.child === id && j.childAnchor === anchor) || (j.parent === id && j.parentAnchor === anchor),
  );
}

function frame(assembly: Assembly, id: string, anchorId: string) {
  const item = assembly.instances.find((i) => i.id === id);
  const anchor = item?.anchors.find((a) => a.id === anchorId);

  return item && anchor && anchorFrame(item, anchor);
}

export function connect(assembly: Assembly, joint: Joint): Assembly {
  const { child, childAnchor, parent, parentAnchor } = joint;
  const moving = frame(assembly, child, childAnchor);
  const fixed = frame(assembly, parent, parentAnchor);

  if (
    !moving ||
    !fixed ||
    descendants(assembly.joints, child).has(parent) ||
    assembly.joints.some((j) => j.child === child) ||
    jointFor(assembly, child, childAnchor) ||
    jointFor(assembly, parent, parentAnchor)
  ) {
    return assembly;
  }

  const rotation = new Quaternion().setFromUnitVectors(moving.normal, fixed.normal.clone().negate());
  const result = apply(assembly, child, rotateAt(moving.point, rotation, fixed.point));

  return { ...result, joints: [...result.joints, { ...joint, angle: 0 }] };
}

export function setAngle(assembly: Assembly, joint: Joint, angle: number) {
  const fixed = frame(assembly, joint.parent, joint.parentAnchor);

  if (!joint.revolute || !fixed || !Number.isFinite(angle)) return assembly;

  const rotation = new Quaternion().setFromAxisAngle(fixed.normal, ((angle - joint.angle) * Math.PI) / 180);
  const result = apply(assembly, joint.child, rotateAt(fixed.point, rotation));

  return { ...result, joints: result.joints.map((j) => (j === joint ? { ...j, angle } : j)) };
}

export const detach = (assembly: Assembly, joint: Joint): Assembly => ({
  ...assembly,
  joints: assembly.joints.filter((j) => j !== joint),
});
export const removeInstance = (assembly: Assembly, id: string): Assembly => ({
  ...assembly,
  instances: assembly.instances.filter((item) => item.id !== id),
  joints: assembly.joints.filter((j) => j.parent !== id && j.child !== id),
});
