import type { BufferGeometry } from 'three';
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { diameterAt, type Projection } from '@core/app/svgedit/rotary/geometry';
import { radians } from '@core/app/svgedit/rotary/ring';

export type ChuckStock = Pick<Projection, 'diameter' | 'innerDiameter' | 'length' | 'right' | 'shape'>;

// Point towards the raised opening. At zero tilt the sign of zero retains the selected end.
export const chuckDirection = (tilt?: number) => (tilt !== undefined && (tilt > 0 || Object.is(tilt, 0)) ? 1 : -1);

// The assembly is illustrative. Local +X runs from the motor to the free end.
// Use the faceplate radius as the modelling unit, keeping contact points on the actual stock.
export function createChuck(stock: ChuckStock, inside: boolean) {
  const { diameter, innerDiameter, length, right, shape } = stock;
  const ring = shape === 'ring';
  const radius = ring ? diameter * 0.86 : Math.max(right * 0.69, diameter * 0.34);
  const half = length / (2 * radius);
  const tip = ring ? half * 0.94 : Math.min(half * 0.38, 0.44);
  const gap = ring ? 1.27 : 0.27;
  const face = half + gap;
  const pivot = face + 1.82;
  const floor = Math.max(2.26, Math.max(diameter, right) / (2 * radius) + 0.52);
  const root = new Group();
  const head = new Group();
  const spindle = new Group();
  const motor = new Group();
  const stand = new Group();
  const geometries = new Set<BufferGeometry>();
  const materials: MeshStandardMaterial[] = [];
  const finish = (color: number, metalness = 0.19, roughness = 0.47) => {
    const material = new MeshStandardMaterial({ color, metalness, roughness });

    materials.push(material);

    return material;
  };
  const black = finish(0x292f3a);
  const edge = finish(0x444a54, 0.34, 0.34);
  const rubber = finish(0x10131a, 0.02, 0.78);
  const brass = finish(0xf2b765, 0.43, 0.31);
  const gold = finish(0xffdb95, 0.38, 0.26);
  const steel = finish(0xb5c1cc, 0.46, 0.27);
  const add = (
    group: Group,
    geometry: BufferGeometry,
    material: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
  ) => {
    geometries.add(geometry);

    const part = new Mesh(geometry, material);

    part.position.set(x, y, z);
    part.castShadow = true;
    part.receiveShadow = true;
    group.add(part);

    return part;
  };
  const block = (
    group: Group,
    material: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    bevel = 0.025,
  ) => add(group, new RoundedBoxGeometry(w, d, h, 1, bevel), material, x, y, z);
  const disc = (
    group: Group,
    material: MeshStandardMaterial,
    x: number,
    r: number,
    depth: number,
    z = 0,
    sides = 64,
  ) => {
    const part = add(group, new CylinderGeometry(r, r, depth, sides), material, x, 0, z);

    part.rotation.z = -Math.PI / 2;

    return part;
  };
  // Repeated ribs and dial ticks share a draw call per pattern.
  const ticks = (
    group: Group,
    material: MeshStandardMaterial,
    count: number,
    x: number,
    r: number,
    width: number,
    depth: number,
    height: number,
    arc = 2 * Math.PI,
  ) => {
    const shape = new BoxGeometry(width, depth, height);

    geometries.add(shape);

    const marks = new InstancedMesh(shape, material, count);
    const tick = new Object3D();

    for (let i = 0; i < count; i++) {
      const a = arc * (i / count - 0.5);

      tick.rotation.x = a;
      tick.position.set(x, -Math.sin(a) * r, Math.cos(a) * r);
      tick.updateMatrix();
      marks.setMatrixAt(i, tick.matrix);
    }
    group.add(marks);
  };

  spindle.name = 'chuck-spindle';
  stand.name = 'chuck-stand';
  root.scale.setScalar(radius);
  root.add(stand, head);
  head.add(motor, spindle);
  spindle.position.x = -face;

  // Face, knurled collar, bearing and recessed centre.
  disc(spindle, black, -0.18, 0.955, 0.34);
  disc(spindle, edge, -0.046, 0.968, 0.035);
  disc(spindle, black, -0.51, 0.993, 0.335);
  ticks(spindle, edge, 144, -0.505, 0.996, 0.292, 0.021, 0.026);
  disc(spindle, rubber, -0.698, 0.85, 0.06);
  disc(spindle, steel, -0.76, 0.57, 0.08);
  disc(spindle, black, -0.815, 0.53, 0.05);
  disc(spindle, rubber, -0.003, 0.135, 0.012);
  for (const r of [0.17, 0.87, 0.936]) {
    add(spindle, new TorusGeometry(r, 0.007, 5, 80), edge, -0.009, 0, 0).rotation.y = Math.PI / 2;
  }

  // Three radial slides, 120 degrees apart. Long steel pins support a ring from
  // the unused side of its wall. The short pads grip other stock from outside.
  const jaw = new Group();

  block(jaw, rubber, 0, 0, 0.524, 0.026, 0.243, 0.876);
  block(jaw, brass, 0.048, 0, 0.57, 0.096, 0.204, 0.87, 0.018);
  block(jaw, gold, 0.1, 0, 0.57, 0.016, 0.148, 0.84, 0.008);

  for (let i = 0; i < 6; i++) {
    const z = 0.22 + i * 0.135;

    disc(jaw, brass, 0.11, 0.047, 0.009, z, 20);
    disc(jaw, black, 0.116, 0.03, 0.008, z, 6);
  }

  const end = gap + tip;

  if (ring) {
    const pin = Math.min(0.055, innerDiameter! / (7 * radius));
    const contact = (inside ? diameter : innerDiameter!) / (2 * radius);
    const z = contact + (inside ? pin : -pin);

    disc(jaw, brass, 0.15, 0.086, 0.096, z, 12);

    const sleeve = Math.min(half * 1.3, 0.24);

    disc(jaw, steel, (0.19 + end) / 2, pin * 0.91, end - 0.19, z, 28).name = 'ring-pin';
    disc(jaw, edge, end - sleeve / 2, pin, sleeve, z, 28).name = 'ring-grip';
    disc(jaw, edge, end - 0.006, pin * 0.84, 0.016, z, 20);
  } else {
    // The same straight jaws slide radially for all three shapes. The pads stay
    // on the chuck side of the equator, so the widest contact is at either end.
    const edgeX = length / 2;
    const tipX = edgeX - tip * radius;
    const z = Math.max(diameterAt(stock, edgeX), diameterAt(stock, tipX)) / (2 * radius);
    const center = gap + tip / 2;

    add(jaw, new BoxGeometry(tip, 0.24, 0.07), rubber, center, 0, z + 0.035).name = 'chuck-pad';
    block(jaw, black, center, 0, z + 0.135, tip, 0.285, 0.14);
    block(jaw, black, gap - 0.1, 0, z + 0.11, 0.2, 0.285, 0.19);
    disc(jaw, steel, gap + 0.006, 0.04, 0.014, z + 0.12, 12);
  }

  for (let i = 0; i < 3; i++) {
    const slide = i ? jaw.clone() : jaw;

    slide.rotation.x = (2 * Math.PI * i) / 3;
    spindle.add(slide);
  }

  // Stepper, pivot bracket, angle scales and the stationary bed.
  const supports: Mesh[] = [];
  const bed = new Group();

  stand.add(bed);
  block(motor, black, -pivot, 0, 0, 1.98, 1.75, 1.73, 0.12);
  block(motor, rubber, -pivot - 0.83, 0, 0, 0.066, 1.77, 1.75, 0.06);
  block(motor, edge, -pivot - 1, 0, 0, 0.065, 1.52, 1.49, 0.06);
  for (const side of [-1, 1]) {
    const plate = new Group();

    plate.rotation.z = (side * Math.PI) / 2;
    stand.add(plate);
    supports.push(block(plate, black, 0.969, 0, 0.29 - floor / 2, 0.157, 1.53, floor + 0.35, 0.058));
    disc(plate, edge, 1.061, 0.754, 0.06);
    disc(plate, black, 1.112, 0.716, 0.069);
    ticks(plate, steel, 60, 1.155, 0.655, 0.012, 0.011, 0.05, Math.PI * 1.36);
    ticks(plate, steel, 12, 1.157, 0.636, 0.012, 0.024, 0.1, Math.PI * 1.36);
    disc(plate, rubber, 1.193, 0.502, 0.111);
    disc(plate, black, 1.252, 0.471, 0.033);
    disc(plate, steel, 1.276, 0.117, 0.037, 0, 20);
    disc(plate, rubber, 1.301, 0.064, 0.015, 0, 6);
    disc(plate, steel, 1.06, 0.085, 0.034, 0.42 - floor, 16);
  }

  const baseLength = pivot + half + 2.28;

  block(bed, black, baseLength / 2 - 1.38, 0, 0.108 - floor, baseLength, 2.75, 0.216, 0.055).name = 'chuck-bed';
  for (const y of [-0.94, 0.94]) {
    block(bed, rubber, baseLength / 2 - 1.38, y, 0.216 - floor, baseLength - 0.32, 0.055, 0.014);
  }

  return {
    dispose() {
      root.traverse((item) => {
        if (item instanceof InstancedMesh) item.dispose();
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
    },
    pins: spindle.getObjectsByProperty('name', 'ring-pin'),
    position(standing: boolean, tilt: number | undefined) {
      // A cone stays gripped on the right. A positive axis tilt lowers its free end.
      const direction = chuckDirection(ring ? tilt : undefined);
      const pitch = radians(direction * (tilt ?? 0));

      // Keep the illustrative bed below both rims as a long cone dips towards it.
      const clearance = (x: number, d: number) => (d * Math.cos(pitch)) / (2 * radius) - (pivot + x) * Math.sin(pitch);
      const extra =
        shape === 'cone' ? Math.max(0, Math.max(clearance(half, diameter), clearance(-half, right)) + 0.35 - floor) : 0;

      bed.position.z = -extra;
      for (const support of supports) {
        support.position.z = 0.29 - (floor + extra) / 2;
        support.scale.z = 1 + extra / (floor + 0.35);
      }

      root.rotation.z = standing ? Math.PI / 2 : direction === 1 ? 0 : Math.PI;
      head.rotation.y = standing ? 0 : -pitch;
      stand.position.set(-pivot * Math.cos(pitch), 0, -pivot * Math.sin(pitch));
      motor.visible = stand.visible = !standing;

      return -radius * (standing ? face + 0.84 : floor + extra + pivot * Math.sin(pitch));
    },
    root,
    spin(angle: number) {
      spindle.rotation.x = angle;
    },
  };
}
