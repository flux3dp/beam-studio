import { SVGPathData as SVG } from 'svg-pathdata';
import { Quaternion, Vector3 } from 'three';

import { DEFAULT_CONTROLLER_INCH, DEFAULT_CONTROLLER_MM } from '@core/app/constants/boxgen-constants';
import { hasBoxKitKerf } from '@core/helpers/boxgen/boxKitData';
import { recordBoxKit } from '@core/helpers/boxgen/boxKitPaths';
import { getLayouts } from '@core/helpers/boxgen/Layout';
import type { IController } from '@core/interfaces/IBoxgen';

import { closedContours, makeShapes } from '../ObjectPreview/geometry';

import { readBoxKits } from './boxKit';
import { buildParts } from './buildParts';
import { detectCollisions } from './collision';
import { collisionInput } from './kinematics';
import { projectFor } from './project';
import type { Source } from './types';

jest.mock('uuid', () => ({ v4: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID() }));

const element = <T extends 'filter' | 'g' | 'path' | 'rect' | 'svg' | 'title'>(tag: T) =>
  document.createElementNS('http://www.w3.org/2000/svg', tag);

const rectangular: IController = { ...DEFAULT_CONTROLLER_MM, height: 60, teethLength: 12, width: 120 };

function generate(data = rectangular, compRadius = 0, paginate = false) {
  const root = element('svg');
  const { pages } = getLayouts(paginate ? 130 : 600, paginate ? 100 : 500, data, {
    compRadius,
    joinOutput: false,
    textLabel: true,
  });
  const temp = element('g');

  temp.setAttribute('data-tempgroup', 'true');
  root.append(temp);

  const layers = pages.map(({ shape }, index) => {
    const layer = element('g');
    const title = element('title');

    title.textContent = `Box 1-${index + 1}`;
    layer.setAttribute('class', 'layer');

    if (index) layer.setAttribute('display', 'none');

    layer.append(title, element('filter'));
    root.append(layer);

    for (const { props } of shape) {
      const path = element('path');
      const scaled = new SVG(props.d).scale(10).translate(35, 120);
      const start = scaled.commands[0];

      // The editor expands the closing line during disassembly.
      if (start.type !== SVG.MOVE_TO) throw new Error('Missing move');

      scaled.commands.splice(-1, 0, { relative: false, type: SVG.LINE_TO, x: start.x, y: start.y });

      path.setAttribute('d', scaled.encode());
      path.setAttribute('data-original-layer', title.textContent);
      temp.append(path);
    }

    return layer;
  });

  recordBoxKit(
    pages.map((layout, index) => ({ layer: layers[index], layout })),
    data,
    compRadius,
  );
  expect(layers[0].getAttribute('data-box-kit')).toMatch(/"id":"[a-f0-9-]{36}"/);

  const ungroup = () => {
    for (const layer of layers) {
      const title = layer.querySelector('title')!.textContent;

      Array.from(temp.children)
        .filter((path) => path.getAttribute('data-original-layer') === title)
        .forEach((path) => layer.append(path));
    }
  };

  return { layers, root, temp, ungroup };
}

test.each([
  { compRadius: 0, joint: 'finger', teethLength: 12 },
  { compRadius: 0.1, joint: 't-slot', teethLength: 20 },
  { compRadius: 0, joint: 'edge', teethLength: 120 },
] as const)('assembles actual $joint contours in the nominal outside planes', ({ compRadius, joint, teethLength }) => {
  const { layers, root, temp } = generate({ ...rectangular, joint, teethLength }, compRadius);
  const original = root.outerHTML;
  const [kit] = readBoxKits(layers, 'c0');

  expect(kit.name).toBe('Box 1');
  expect(kit.layers).toEqual(layers);
  expect(root.outerHTML).toBe(original);
  expect(kit.faces.map((face) => face.name)).toEqual(['Top', 'Bottom', 'Front', 'Back', 'Left', 'Right']);
  expect(kit.faces.map((face) => face.position)).toEqual([
    [0, 0, 28.5],
    [0, 0, -28.5],
    [58.5, 0, 0],
    [-58.5, 0, 0],
    [0, -38.5, 0],
    [0, 38.5, 0],
  ]);

  for (const [index, face] of kit.faces.entries()) {
    const q = new Quaternion(...face.rotation);
    const normal = new Vector3(0, 0, 1).applyQuaternion(q);
    const rings = closedContours(face.outlines);

    expect(face.thickness).toBe(3);

    if (!compRadius) expect(face.outlines[0].d).toBe(temp.children[index].getAttribute('d'));

    expect(makeShapes(rings)).toHaveLength(1);
    expect(normal.distanceTo(new Vector3(...face.position).normalize())).toBeCloseTo(0);

    if (index > 1) expect(new Vector3(0, 1, 0).applyQuaternion(q).z).toBeCloseTo(1);

    const xs = rings[0].map((point) => point.X);
    const ys = rings[0].map((point) => point.Y);
    const width = index === 2 || index === 3 ? 80 : joint === 'edge' ? 114 : 120;
    const height = index > 1 ? 60 : joint === 'edge' ? 74 : 80;

    expect((Math.max(...xs) - Math.min(...xs)) / 1000).toBeCloseTo(width);
    expect((Math.max(...ys) - Math.min(...ys)) / 1000).toBeCloseTo(height);

    if (joint !== 'edge') expect(xs.length).toBeGreaterThan(12);
  }
});

test('includes hidden pages, skips the open lid and retains the supplied thickness', () => {
  const { layers, root, ungroup } = generate({ ...DEFAULT_CONTROLLER_INCH, cover: false }, 0.127, true);

  expect(layers.length).toBeGreaterThan(1);
  expect(layers.slice(1).every((layer) => layer.getAttribute('display') === 'none')).toBe(true);

  const original = root.outerHTML;
  const [kit] = readBoxKits(layers.toReversed(), 'c0');

  expect(root.outerHTML).toBe(original);
  expect(kit.faces.map((face) => face.name)).toEqual(['Bottom', 'Front', 'Back', 'Left', 'Right']);
  expect(kit.faces.every((face) => face.thickness === 3.175)).toBe(true);
  expect(kit.faces[0].position[2]).toBeCloseTo(-(76.2 - 3.175) / 2);

  ungroup();
  layers[0].querySelector('title')!.textContent = 'My box';
  root.querySelectorAll('path').forEach((path) => {
    path.setAttribute('d', new SVG(path.getAttribute('d')!).toRel().round(100000).encode());
  });

  const reopened = new DOMParser().parseFromString(new XMLSerializer().serializeToString(root), 'image/svg+xml');
  const [saved] = readBoxKits(Array.from(reopened.querySelectorAll<SVGGElement>('g.layer')), 'c0');

  expect(saved.id).toBe(kit.id);
  expect(saved.name).toBe('My box');
  expect(saved.faces).toHaveLength(5);
});

test.each([
  { compRadius: 0, data: rectangular, expected: 6 },
  { compRadius: 0.1, data: rectangular, expected: 6 },
  {
    compRadius: 0.127,
    data: { ...DEFAULT_CONTROLLER_INCH, sides: 7, teethLength: 6.35, width: 38.1 },
    expected: 9,
  },
  {
    compRadius: 0.1,
    data: { ...rectangular, cover: false, joint: 'edge' as const, sides: 5, teethLength: 80, width: 35 },
    expected: 6,
  },
  ...Array.from({ length: 10 }, (_, i) => ({
    compRadius: i % 2 ? 0.1 : 0,
    data: { ...rectangular, cover: i % 2 === 0, sides: i + 3, teethLength: 6, width: 24 },
    expected: i + (i % 2 ? 4 : 5),
  })),
])('does not overlap $expected assembled panels with compensation $compRadius mm', ({ compRadius, data, expected }) => {
  const { layers } = generate(data, compRadius, true);

  expect(layers.every((layer) => hasBoxKitKerf(layer) === compRadius > 0)).toBe(true);

  const [kit] = readBoxKits(layers, 'c0');
  const sources = kit.faces.map(
    ({ id, name, outlines, position, rotation, thickness }): Source => ({
      canvasId: 'c0',
      group: false,
      id,
      kit: { id: kit.id, name: kit.name, pose: { position, rotation } },
      layers: [{ color: '#ffffff', material: 'wood', outlines, thickness }],
      name,
    }),
  );
  const parts = buildParts(sources, ['c0']);
  const [assembly] = projectFor(parts, '', 'Assembly').assemblies;

  expect(assembly.instances).toHaveLength(expected);
  expect(detectCollisions(collisionInput(assembly, new Map(parts.map((part) => [part.id, part]))))).toEqual([]);
});

test('keeps independent kits and rejects missing, duplicate or foreign pages', () => {
  const a = generate(rectangular, 0, true).layers;
  const b = generate(rectangular, 0, true).layers;
  const both = readBoxKits([...a, ...b], 'c0');

  expect(new Set(both.map(({ id }) => id)).size).toBe(2);
  expect(readBoxKits([...a, ...b.slice(1)], 'c0')).toEqual([both[0]]);
  expect(readBoxKits([...a, a[0]], 'c0')).toEqual([]);

  a[1].setAttribute('data-canvas-id', 'another-canvas');
  expect(readBoxKits(a, 'c0')).toEqual([]);
});

test('only reports built-in compensation on a page that carries a positive numeric radius', () => {
  const layer = element('g');

  expect(hasBoxKitKerf(layer)).toBe(false);
  for (const data of ['{', '{}', '{"v":2,"radius":0.1}', '{"v":1,"radius":"0.1"}', '{"v":1,"radius":-1}']) {
    layer.setAttribute('data-box-kit', data);
    expect(hasBoxKitKerf(layer)).toBe(false);
  }
  layer.setAttribute('data-box-kit', '{"v":1,"radius":0.1}');
  expect(hasBoxKitKerf(layer)).toBe(true);
});

test('never generates a profile from unbounded or inconsistent parameters', () => {
  const { layers } = generate();
  const data = JSON.parse(layers[0].getAttribute('data-box-kit')!) as Record<string, unknown>;

  for (const changes of [{ tooth: 1e-12 }, { tooth: 11 }, { radius: 100 }, { slot: [4, -1] }, { roles: ['Bottom'] }]) {
    layers[0].setAttribute('data-box-kit', JSON.stringify({ ...data, ...changes }));
    expect(readBoxKits(layers, 'c0')).toEqual([]);
  }
});

test('matches live profiles after a stacking change, but a single edited panel invalidates the whole box', () => {
  const { layers, temp, ungroup } = generate();
  const panel = temp.children[2];

  ungroup();
  layers[0].append(panel);

  const [kit] = readBoxKits(layers, 'c0');

  // Front and Back are identical profiles. Each path must be used exactly once in that pair.
  expect(kit.faces.slice(2, 4).map((face) => face.outlines[0].d)).toEqual([
    layers[0].querySelectorAll('path')[2].getAttribute('d'),
    panel.getAttribute('d'),
  ]);

  panel.setAttribute('d', new SVG(panel.getAttribute('d')!).scale(1.01).encode());
  expect(readBoxKits(layers, 'c0')).toEqual([]);
});

test.each(['missing', 'extra', 'invalid path', 'manual', 'broken JSON', 'future version', 'bad dimensions'])(
  'defers %s to ordinary part discovery',
  (condition) => {
    const { layers, temp } = generate(rectangular, 0, true);
    const first = layers[0];
    const data = JSON.parse(first.getAttribute('data-box-kit')!) as Record<string, unknown>;

    if (condition === 'missing') temp.firstElementChild!.remove();

    if (condition === 'extra') first.append(element('rect'));

    if (condition === 'invalid path') temp.firstElementChild!.setAttribute('d', 'bad path');

    if (condition === 'manual') first.removeAttribute('data-box-kit');

    if (condition === 'broken JSON') first.setAttribute('data-box-kit', '{');

    if (condition === 'future version') first.setAttribute('data-box-kit', JSON.stringify({ ...data, v: 2 }));

    if (condition === 'bad dimensions') {
      first.setAttribute('data-box-kit', JSON.stringify({ ...data, size: [80, 40, 20, -3] }));
    }

    expect(readBoxKits(layers, 'c0')).toEqual([]);
  },
);
