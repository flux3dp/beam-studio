import {
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Plane,
  type Ray,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three';

const axes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const colors = [0xe5443c, 0x169d58, 0x2574ee];
const radius = 54;
const length = 94;

export interface Handle {
  axis: Vector3;
  rotate: boolean;
}

function makeLabel(doc: Document, index: number) {
  const canvas = doc.createElement('canvas');

  canvas.width = canvas.height = 64;

  const ctx = canvas.getContext('2d');

  if (!ctx) return;

  ctx.fillStyle = 'white';
  ctx.beginPath();
  ctx.arc(32, 32, 31, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = '#' + colors[index].toString(16).padStart(6, '0');
  ctx.font = 'bold 43px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('XYZ'[index], 32, 47);

  const map = new CanvasTexture(canvas);

  map.colorSpace = SRGBColorSpace;

  const sprite = new Sprite(new SpriteMaterial({ depthTest: false, depthWrite: false, map, transparent: true }));

  sprite.scale.setScalar(22);
  sprite.renderOrder = 11;

  return sprite;
}

export function createHandles(doc?: Document) {
  const root = new Group();
  const shaft = new CylinderGeometry(2, 2, length - 18, 12).translate(0, (length - 18) / 2, 0);
  const tip = new ConeGeometry(7, 20, 18).translate(0, length - 10, 0);
  const ring = new TorusGeometry(radius, 1.4, 8, 96);
  const handles = axes.flatMap((axis, i) =>
    [false, true].map((rotate) => {
      const material = new MeshBasicMaterial({
        color: colors[i],
        depthTest: false,
        depthWrite: false,
        transparent: true,
      });
      const meshes = (rotate ? [ring] : [shaft, tip]).map((geometry) => {
        const mesh = new Mesh(geometry, material);

        mesh.quaternion.setFromUnitVectors(rotate ? axes[2] : axes[1], axis);
        mesh.renderOrder = rotate ? 8 : 9;
        root.add(mesh);

        return mesh;
      });
      const points: Vector3[] = [];

      // Hit distances use screen pixels, including near edge-on views.
      if (rotate) {
        for (let j = 0; j <= 64; j++) {
          points.push(
            axes[(i + 1) % 3]
              .clone()
              .multiplyScalar(radius)
              .applyAxisAngle(axis, (j * Math.PI) / 32),
          );
        }
      } else {
        points.push(axis.clone().multiplyScalar(9), axis.clone().multiplyScalar(length));
      }

      const label = doc && !rotate ? makeLabel(doc, i) : undefined;

      if (label) root.add(label);

      return { axis, color: colors[i], label, material, meshes, points, rotate };
    }),
  );

  root.visible = false;

  return {
    dispose() {
      for (const { label, material } of handles) {
        label?.material.map?.dispose();
        label?.material.dispose();
        material.dispose();
      }
      for (const geometry of [shaft, tip, ring]) geometry.dispose();
      root.removeFromParent();
    },
    highlight(active?: Handle) {
      for (const handle of handles) {
        handle.material.color.setHex(active === handle ? 0xffa400 : handle.color);
        for (const mesh of handle.meshes) mesh.renderOrder = active === handle ? 10 : handle.rotate ? 8 : 9;
      }
    },
    orient(direction: Vector3) {
      for (const { axis, label, meshes, points, rotate } of handles) {
        if (rotate) continue;

        const projection = Math.sqrt(Math.max(0, 1 - direction.dot(axis) ** 2));
        const stretch = 1 / Math.max(0.4, projection);

        for (const mesh of meshes) mesh.scale.y = stretch;
        points[1].copy(axis).multiplyScalar(length * stretch);

        if (label) label.position.copy(axis).multiplyScalar((length + 13) * stretch);
      }
    },
    pick(ray: Ray): Handle | undefined {
      if (!root.visible) return;

      const local = ray.clone();

      local.origin.sub(root.position).divideScalar(root.scale.x);

      let best = 7 ** 2;
      let result: Handle | undefined;

      for (const handle of handles) {
        const { label, points } = handle;

        if (label && local.distanceSqToPoint(label.position) < 121) return handle;

        for (let i = 1; i < points.length; i++) {
          const distance = local.distanceSqToSegment(points[i - 1], points[i]);

          if (distance < best) {
            best = distance;
            result = handle;
          }
        }
      }

      return result;
    },
    root,
  };
}

/** Return the total world displacement or angle from pointer-down. Camera stays fixed while dragging. */
export function measureHandle(
  handle: Handle,
  center: Vector3,
  start: Ray,
  units: number,
  screenUp = new Vector3(0, 1, 0),
) {
  const { axis, rotate } = handle;
  const origin = start.origin.clone();
  const projected = axis.clone().addScaledVector(start.direction, -start.direction.dot(axis));

  if (!rotate) {
    const lengthSq = projected.lengthSq();

    return (ray: Ray) =>
      lengthSq < 0.01
        ? ray.origin.clone().sub(origin).dot(screenUp)
        : ray.origin.clone().sub(origin).dot(projected) / lengthSq;
  }

  const plane = new Plane().setFromNormalAndCoplanarPoint(axis, center);

  if (Math.abs(start.direction.dot(axis)) < 0.15) {
    // An edge-on ring has almost no projected area. Drag along the visible diameter.
    const tangent = axis.clone().cross(start.direction).normalize();

    return (ray: Ray) => (ray.origin.clone().sub(origin).dot(tangent) * 180) / (Math.PI * radius * units);
  }

  const radial = (ray: Ray) => ray.intersectPlane(plane, new Vector3())?.sub(center).normalize();
  const initial = radial(start);

  return (ray: Ray) => {
    const current = radial(ray);

    if (!initial || !current) return 0;

    return (Math.atan2(axis.dot(initial.clone().cross(current)), initial.dot(current)) * 180) / Math.PI;
  };
}
