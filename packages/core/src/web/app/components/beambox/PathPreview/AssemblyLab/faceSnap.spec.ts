import { Vector3 } from 'three';

import { buildParts } from './buildParts';
import { prepareSnap } from './faceSnap';
import type { Assembly, Instance } from './types';

function fixture(side = 3) {
  const [part] = buildParts(
    [
      {
        canvasId: 'a',
        group: false,
        id: 'a',
        layers: [
          {
            color: '#ededed',
            material: 'wood',
            outlines: [{ d: 'M 0 0 H 10 V ' + side + ' H 0 Z', matrix: [1, 0, 0, 1, 0, 0] }],
            thickness: 3,
          },
        ],
        name: 'Bar',
      },
    ],
    ['a'],
  );
  const item = (id: string, x: number): Instance => ({
    anchors: [],
    id,
    partId: part.id,
    position: [x, 0, 0],
    rotation: [0, 0, 0, 1],
  });
  const assembly: Assembly = { id: 'a', instances: [item('bar', 0), item('end', 20)], joints: [], name: 'a' };

  return { assembly, library: new Map([[part.id, part]]) };
}

it('coincides opposite square ends, with a short reach and an axis constraint', () => {
  const { assembly, library } = fixture();
  const snap = prepareSnap(assembly, library, 'bar');

  expect(snap(new Vector3(9, 0, 0))?.correction.toArray()).toEqual([1, 0, 0]);
  expect(snap(new Vector3(9, 1, 0))?.correction.toArray()).toEqual([1, -1, 0]);
  expect(snap(new Vector3(9, 1, 0), new Vector3(1, 0, 0))).toBeUndefined();
  expect(snap(new Vector3(5, 0, 0))).toBeUndefined();
  expect(snap(new Vector3(20, 0, 0))).toBeUndefined();
});

it('excludes non-square ends and attached children', () => {
  const rect = fixture(4);

  expect(prepareSnap(rect.assembly, rect.library, 'bar')(new Vector3(9, 0, 0))).toBeUndefined();

  const { assembly, library } = fixture();

  assembly.joints.push({ angle: 0, child: 'end', childAnchor: 'c', parent: 'bar', parentAnchor: 'p', revolute: false });
  expect(prepareSnap(assembly, library, 'bar')(new Vector3(9, 0, 0))).toBeUndefined();
});
