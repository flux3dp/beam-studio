import { anchorFrame, connect, detach, jointFor, removeInstance, reposition, setAngle, turn } from './kinematics';
import { decode, encode } from './project';
import type { Assembly, Instance, Joint, Vec3 } from './types';

const block = (id: string, position: Vec3): Instance => ({
  anchors: [
    { id: 'top', normal: [0, 0, 1], position: [3, 0, 2] },
    { id: 'side', normal: [-1, 0, 0], position: [-4, 0, 0] },
  ],
  id,
  partId: 'p',
  position,
  rotation: [0, 0, 0, 1],
});
const scene = (): Assembly => ({
  id: 'lab',
  instances: [block('a', [0, 0, 0]), block('b', [20, 0, 0]), block('c', [40, 0, 0])],
  joints: [],
  name: 'Lab',
});
const mate = (child: string, parent: string): Joint => ({
  angle: 0,
  child,
  childAnchor: 'side',
  parent,
  parentAnchor: 'top',
  revolute: true,
});
const aligned = (assembly: Assembly) => {
  for (const joint of assembly.joints) {
    const frame = (id: string, anchor: string) => {
      const item = assembly.instances.find((i) => i.id === id)!;

      return anchorFrame(item, item.anchors.find((a) => a.id === anchor)!);
    };
    const child = frame(joint.child, joint.childAnchor);
    const parent = frame(joint.parent, joint.parentAnchor);

    expect(child.point.distanceTo(parent.point)).toBeLessThan(1e-7);
    expect(child.normal.dot(parent.normal)).toBeCloseTo(-1, 9);
  }
};

it('mates perpendicular faces, rotates descendants at the anchor and detaches without moving', () => {
  const chain = connect(connect(scene(), mate('c', 'b')), mate('b', 'a'));

  expect(chain.joints).toHaveLength(2);
  aligned(chain);

  const hinge = jointFor(chain, 'a', 'top')!;
  const rotated = setAngle(chain, hinge, 90);

  expect(rotated.instances[0]).toBe(chain.instances[0]);
  expect(rotated.instances[2].position).not.toEqual(chain.instances[2].position);
  aligned(rotated);

  const moved = reposition(rotated, 'a', [31, -7, 12]);

  aligned(moved);

  const turned = turn(moved, moved.instances[0], [1, 0, 0], 45);

  aligned(turned);

  const free = detach(turned, turned.joints[1]);

  expect(free.instances).toBe(turned.instances);
  expect(free.joints).toHaveLength(1);
  expect(removeInstance(turned, 'b').joints).toHaveLength(0);
});

it('rejects a cycle, a second parent, a used socket, a self-link and individual movement of a fixed child', () => {
  const a = connect(scene(), { ...mate('b', 'a'), revolute: false });

  expect(setAngle(a, a.joints[0], 55)).toBe(a);
  expect(reposition(a, 'b', [0, 0, 0])).toBe(a);
  expect(turn(a, a.instances[1], [1, 0, 0], 30)).toBe(a);
  expect(connect(a, mate('a', 'b'))).toBe(a);
  expect(connect(a, mate('c', 'a'))).toBe(a);
  expect(connect(a, { ...mate('b', 'c'), childAnchor: 'top' })).toBe(a);
  expect(connect(a, mate('c', 'c'))).toBe(a);

  const chain = connect(a, mate('c', 'b'));

  expect(connect(chain, mate('a', 'c'))).toBe(chain);
});

it('round-trips the joint graph and rejects malformed, cyclic or oversized projects on load', () => {
  const assembly = connect(scene(), mate('b', 'a'));
  const project = { active: 'lab', assemblies: [assembly] };

  expect(decode(encode(project))).toEqual(project);
  expect(decode(encode({ ...project, active: 'absent' }))).toBeNull();
  expect(decode('not-json')).toBeNull();
  expect(decode(encode({ ...project, assemblies: Array(65).fill(assembly) }))).toBeNull();
  assembly.joints.push(mate('a', 'b'));
  expect(decode(encode(project))).toBeNull();
  assembly.joints.pop();
  assembly.instances[0].rotation = [1, 2, 3, 4];
  expect(decode(encode(project))).toBeNull();
});

it('retains independent instance colors through moves and editable files and rejects invalid paint', () => {
  const assembly = scene();

  assembly.instances[1].color = '#724aE9';

  const moved = reposition(assembly, 'b', [35, 0, 0]);
  const save = () => encode({ active: moved.id, assemblies: [moved] });

  expect(decode(save())?.assemblies[0].instances.map(({ color }) => color)).toEqual([undefined, '#724aE9', undefined]);
  moved.instances[1].color = 'not a hex color';
  expect(decode(save())).toBeNull();
  delete moved.instances[1].color;
  expect(decode(save())?.assemblies[0]).toEqual(moved);
});

it.each([0, 360, -360, 720])('keeps the scene unchanged for a %i degree turn', (angle) => {
  const assembly = connect(scene(), mate('b', 'a'));

  expect(turn(assembly, assembly.instances[0], [1, 0, 0], angle)).toBe(assembly);
});
