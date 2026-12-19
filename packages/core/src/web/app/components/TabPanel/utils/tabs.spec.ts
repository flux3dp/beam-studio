import paper from 'paper';

import { TARGET_PATH_NAME } from './constant';
import { cutPathAtPoint } from './cutPathAtPoint';
import { cutPathByGap } from './cutPathByGap';
import { drawPerpendicularLineOnPath } from './drawPerpendicularLineOnPath';

import { getClosestHit } from './getClosestHit';

beforeAll(() => paper.setup(new paper.Size(600, 500)));
afterEach(() => paper.project.clear());

const setup = (source: string) => {
  const path = new paper.CompoundPath(source);

  path.name = TARGET_PATH_NAME;

  return path;
};

test.each([0.25, 1, 4])('targets nearby contours at zoom %s and ignores distant clicks', (zoom) => {
  const path = setup('M0 0H400V400H0Z');

  path.strokeColor = new paper.Color('black');
  paper.view.zoom = zoom;
  try {
    expect(getClosestHit(new paper.Point(200, 5 / zoom))?.item).toBe(path.firstChild);
    expect(getClosestHit(new paper.Point(200, 16 / zoom))).toBeNull();
    expect(getClosestHit(new paper.Point(200, 200))).toBeNull();
  } finally {
    paper.view.zoom = 1;
  }
});

test('keeps all cuts even when the bridge is wider than the cut', () => {
  const source = 'M0 0H410V275H0Z';

  setup(source);

  const result = cutPathByGap({ gap: 30, source, width: 40 });

  expect(result.children).toHaveLength(19);
  expect(result.length).toBeCloseTo(570);
  expect(result.bounds.width).toBeCloseTo(410);
  expect(result.bounds.height).toBeCloseTo(275);
});

test('a short final cut is retained when it follows a complete bridge', () => {
  const source = 'M0 0H800V400H0Z';

  setup(source);

  const result = cutPathByGap({ gap: 100, source, width: 5 });

  expect(result.children).toHaveLength(23);
  expect(result.length).toBeCloseTo(2285);
});

test('a partial bridge at closure cannot widen the first tab', () => {
  const source = 'M0 0H651V400H0Z';

  setup(source);

  const result = cutPathByGap({ gap: 100, source, width: 5 });

  expect(result.children).toHaveLength(20);
  expect(result.length).toBeCloseTo(2002);
  expect((result.firstChild as paper.Path).firstSegment.point.x).toBeCloseTo(5);
  expect((result.lastChild as paper.Path).lastSegment.point.y).toBeCloseTo(0);
});

test('reapplying a layout starts from the saved baseline and keeps a horizontal path in place', () => {
  const source = 'M110 220H520';

  setup(source);

  const apply = () => cutPathByGap({ gap: 50, source, width: 20 });

  const initial = apply().pathData;
  const result = apply();

  expect(result.pathData).toBe(initial);
  expect(result.children).toHaveLength(6);
  expect(result.length).toBeCloseTo(290);
  expect(result.bounds.x).toBeCloseTo(130);
  expect(result.bounds.y).toBeCloseTo(220);
});

test('hover leaves the contour closed and a manual bridge wraps around the seam', () => {
  const path = setup('M0 0H100V100H0Z');
  const child = path.firstChild as paper.Path;
  const point = new paper.Point(0, 2);

  drawPerpendicularLineOnPath(child, point, 40, 1);
  expect(child.closed).toBe(true);
  expect(child.length).toBeCloseTo(400);
  cutPathAtPoint(child, point, 40);
  expect(path.children).toHaveLength(1);
  expect(path.length).toBeCloseTo(360);
  expect((path.firstChild as paper.Path).firstSegment.point.x).toBeCloseTo(18);
  expect((path.firstChild as paper.Path).lastSegment.point.y).toBeCloseTo(22);
});

test('manual placement still splits an open path into two separate cuts', () => {
  const path = setup('M0 0H100');

  cutPathAtPoint(path.firstChild as paper.Path, new paper.Point(60, 0), 10);
  expect(path.children).toHaveLength(2);
  expect(path.length).toBeCloseTo(90);
});
