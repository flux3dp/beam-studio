import { Ray, Vector3 } from 'three';

import { createHandles, measureHandle } from './transformHandles';

const center = new Vector3();
const axis = new Vector3(0, 0, 1);
const top = (x: number, y: number) => new Ray(new Vector3(x, y, 30), new Vector3(0, 0, -1));

it('picks a constant-size arrow and ring after zooming', () => {
  const handles = createHandles();

  handles.root.scale.setScalar(0.5);
  expect(handles.pick(top(45, 0))).toBeUndefined();
  handles.root.visible = true;
  expect(handles.pick(top(45, 0))?.axis.toArray()).toEqual([1, 0, 0]);
  expect(handles.pick(top(19, 19))?.rotate).toBe(true);
  expect(handles.pick(top(-49, -49))).toBeUndefined();
  handles.dispose();
});

it('projects onto the chosen axis and measures both directions from the start', () => {
  const measure = measureHandle({ axis: new Vector3(1, 0, 0), rotate: false }, center, top(42, 0), 1);

  expect(measure(top(14, 8))).toBeCloseTo(-28);

  const rotate = measureHandle({ axis, rotate: true }, center, top(54, 0), 1);

  expect(rotate(top(0, 54))).toBeCloseTo(90);
  expect(rotate(top(0, -54))).toBeCloseTo(-90);
});

it('handles an edge-on rotation ring', () => {
  const rotate = measureHandle({ axis: new Vector3(1, 0, 0), rotate: true }, center, top(0, 3), 1);

  expect(rotate(top(0, 3 + 27 * Math.PI))).toBeCloseTo(90);
});
