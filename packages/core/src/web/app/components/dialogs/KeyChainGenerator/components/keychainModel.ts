import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

import { convertTextsToPath } from '@core/helpers/generator/textToPath';

import { PX_TO_MM_RATIO } from '../constants';
import type { KeyChainShape } from '../types';

export const finishes = { black: '#30343d', blue: '#174773', green: '#236457', wood: '#e5b675' };
export type Finish = keyof typeof finishes;

export const initialPose = { pitch: -0.28, roll: -0.25, yaw: 0.35, zoom: 1 };
export type Pose = typeof initialPose;

const svg = new SVGLoader();
const parse = (markup: string) =>
  svg
    .parse('<svg xmlns="http://www.w3.org/2000/svg">' + markup + '</svg>')
    .paths.flatMap((p) => SVGLoader.createShapes(p));
const path = (d: string) => '<path fill-rule="evenodd" d="' + d + '"/>';

async function contours(nodes: SVGElement[], refs: SVGPathElement[]) {
  const texts = nodes.filter((el): el is SVGTextElement => el.localName === 'text');
  const outlines = texts.length
    ? await convertTextsToPath(
        texts.map((el) => el.cloneNode(true) as SVGTextElement),
        refs.map((el) => el.cloneNode(true) as SVGPathElement),
      )
    : [];

  if (outlines.length !== texts.length) throw new Error('Incomplete lettering');

  return [...nodes.filter((el) => el.localName !== 'text'), ...outlines].map((el) => el.outerHTML).join('');
}

// Keep the face, hole walls and back separate so lettering is visible only on the front.
// The local -Y and -Z directions come from rotating the SVG extrusion around its X axis.
function solid(
  shapes: THREE.Shape[],
  scale: number,
  depth: number,
  face: THREE.Material,
  edge: THREE.Material,
  back: THREE.Material,
) {
  const geometry = new THREE.ExtrudeGeometry(shapes, { bevelEnabled: false, curveSegments: 14, depth });
  const groups = geometry.groups.slice();

  geometry.clearGroups();
  for (const group of groups) {
    if (group.materialIndex === 0) {
      geometry.addGroup(group.start, group.count / 2, 0);
      geometry.addGroup(group.start + group.count / 2, group.count / 2, 2);
    } else {
      geometry.addGroup(group.start, group.count, 1);
    }
  }
  geometry.scale(scale, scale, 1);
  geometry.rotateX(Math.PI);

  return new THREE.Mesh(geometry, [face, edge, back]);
}

async function drawFace(color: Finish, bounds: KeyChainShape['bounds'], ink: string) {
  const canvas = document.createElement('canvas');
  const factor = 1536 / Math.max(bounds.width, bounds.height);

  canvas.width = Math.max(1, Math.round(bounds.width * factor));
  canvas.height = Math.max(1, Math.round(bounds.height * factor));

  const ctx = canvas.getContext('2d')!;
  const wood = color === 'wood';

  ctx.fillStyle = finishes[color];
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (wood) {
    const grain = new Image();

    grain.src = 'core-img/material-catalog/wood_plywood.jpg';
    await grain.decode();
    ctx.globalAlpha = 0.52;
    ctx.drawImage(grain, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
  }

  ctx.scale(canvas.width / bounds.width, canvas.height / bounds.height);
  ctx.translate(-bounds.x, -bounds.y);
  // Use the same filled glyphs and motif outlines as the exported artwork.
  ctx.fillStyle = wood ? '#613016' : '#fffbee';
  for (const item of svg.parse('<svg xmlns="http://www.w3.org/2000/svg">' + ink + '</svg>').paths) {
    const shapes = SVGLoader.createShapes(item);

    for (const shape of shapes) {
      ctx.beginPath();
      for (const contour of [shape, ...shape.holes]) {
        const [start, ...rest] = contour.getPoints(16);

        if (!start) continue;

        ctx.moveTo(start.x, start.y);
        for (const p of rest) ctx.lineTo(p.x, p.y);
        ctx.closePath();
      }
      ctx.fill('evenodd');
    }
  }

  const texture = new THREE.CanvasTexture(canvas);

  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  return texture;
}

const thickness = 3;

export async function makeModel(shape: KeyChainShape, sizeRatio: number, finish: Finish) {
  const scale = sizeRatio / PX_TO_MM_RATIO;
  const { bounds, decorations, innerPath, mounts, resultBasePath } = shape;
  // Capture Paper data before async font loading. The store can release the old shape meanwhile.
  const base = parse(path(resultBasePath.pathData));
  const relief = innerPath ? path(innerPath.pathData) : '';
  const engraving = await contours(decorations.engraving, decorations.refPaths);
  const raised = parse(relief + (await contours(decorations.emboss, decorations.refPaths)));
  const map = await drawFace(finish, bounds, engraving);

  const body = new THREE.Group();
  const wood = finish === 'wood';
  const back = new THREE.MeshStandardMaterial({ color: finishes[finish], roughness: 0.55 });
  const edge = new THREE.MeshStandardMaterial({ color: wood ? '#793815' : finishes[finish], roughness: 0.25 });
  const front = new THREE.MeshStandardMaterial({ map, roughness: wood ? 0.82 : 0.37 });
  const board = solid(base, scale, thickness, front, edge, back);
  const { position, uv } = board.geometry.attributes;

  for (let i = 0; i < position.count; i++) {
    uv.setXY(
      i,
      (position.getX(i) / scale - bounds.x) / bounds.width,
      1 - (-position.getY(i) / scale - bounds.y) / bounds.height,
    );
  }
  body.add(board);

  if (raised.length) {
    const top = new THREE.MeshStandardMaterial({ color: wood ? '#613219' : '#fae4b9', roughness: 0.45 });
    const extra = solid(raised, scale, 1.55, top, edge, top);

    extra.position.z = 1.56;
    body.add(extra);
  }

  for (const hole of mounts ?? []) {
    const anchor = new THREE.Vector3(hole.x * scale, -hole.y * scale, -thickness / 2);
    // Find the nearest point of the outer contour, excluding the punched interior.
    const rim = base.flatMap((s) => s.getPoints(48)).map((p) => new THREE.Vector3(p.x * scale, -p.y * scale, anchor.z));
    const near = rim.reduce((a, b) => (a.distanceToSquared(anchor) < b.distanceToSquared(anchor) ? a : b));
    const distance = near.distanceTo(anchor);

    if (distance < 0.01 || distance > 12) continue;

    const dir = near.sub(anchor).normalize();
    const radius = Math.max(4.8, distance * 0.7 + 1.8);
    const metal = new THREE.MeshStandardMaterial({ color: '#f1eee7', metalness: 0.86, roughness: 0.2 });
    const jump = new THREE.Mesh(
      new THREE.TorusGeometry(radius, Math.min(0.68, hole.radius * scale * 0.58), 16, 80),
      metal,
    );

    jump.position.copy(anchor).addScaledVector(dir, radius);
    jump.rotation.order = 'ZXY';
    jump.rotation.z = Math.atan2(dir.y, dir.x);
    jump.rotation.x = Math.PI / 2;
    body.add(jump);
    for (const z of [-0.77, 0.77]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(11, 0.8, 18, 100), metal);

      ring.position.copy(anchor).addScaledVector(dir, radius * 2 + 8.5);
      ring.position.z += z;
      body.add(ring);
    }
  }

  const box = new THREE.Box3().setFromObject(body);

  body.position.sub(box.getCenter(new THREE.Vector3()));

  return { body, size: box.getSize(new THREE.Vector3()) };
}

export function disposeModel(body: THREE.Group) {
  const materials = new Set<THREE.MeshStandardMaterial>();

  body.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      for (const m of [node.material].flat()) materials.add(m);
    }
  });
  for (const m of materials) {
    m.map?.dispose();
    m.dispose();
  }
}

export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, canvas });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);

  camera.position.z = 500;

  const scene = new THREE.Scene();
  const pivot = new THREE.Group();
  const light = new THREE.DirectionalLight('#fff6e9', 2.05);

  light.position.set(-3, 4, 6);
  scene.add(pivot, light, new THREE.HemisphereLight(0xffffff, 0xd9e3f2, 1.58));

  const strip = document.createElement('canvas');

  strip.width = 256;
  strip.height = 128;

  const ctx = strip.getContext('2d')!;

  ctx.fillStyle = '#444754';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#ffffff';
  for (const x of [8, 63, 144, 211]) ctx.fillRect(x, 0, 24, 94);
  ctx.fillRect(0, 96, 256, 32);

  const env = new THREE.CanvasTexture(strip);

  env.mapping = THREE.EquirectangularReflectionMapping;
  env.colorSpace = THREE.SRGBColorSpace;
  scene.environment = env;

  let model: Awaited<ReturnType<typeof makeModel>> | undefined;
  let pose = initialPose;

  const draw = () => {
    if (!model) return;

    const w = canvas.clientWidth,
      h = canvas.clientHeight;

    if (!w || !h) return;

    const { pitch, roll, yaw, zoom } = pose;
    const size = model.size;
    const width = Math.abs(Math.cos(roll)) * size.x + Math.abs(Math.sin(roll)) * size.y;
    const height = Math.abs(Math.sin(roll)) * size.x + Math.abs(Math.cos(roll)) * size.y;
    const mmPerPixel = (1.09 * Math.max(width / w, height / h)) / zoom;

    camera.left = (-w * mmPerPixel) / 2;
    camera.right = -camera.left;
    camera.top = (h * mmPerPixel) / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    pivot.rotation.set(pitch, yaw, roll, 'ZXY');
    renderer.render(scene, camera);
  };
  const resize = () => {
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    draw();
  };
  const observer = new ResizeObserver(resize);

  observer.observe(canvas);
  resize();

  return {
    dispose() {
      observer.disconnect();

      if (model) disposeModel(model.body);

      env.dispose();
      renderer.dispose();
    },
    move(next: Pose) {
      pose = next;
      draw();
    },
    show(next: NonNullable<typeof model>) {
      if (model) disposeModel(model.body);

      pivot.clear();
      model = next;
      pivot.add(model.body);
      draw();
    },
  };
}
