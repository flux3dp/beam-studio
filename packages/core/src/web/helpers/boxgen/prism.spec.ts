import { DEFAULT_CONTROLLER_MM } from '@core/app/constants/boxgen-constants';

import { getLayouts } from './Layout';
import { boxInsets, prismDimensions, prismPanels, prismWarning } from './prism';

const box = { ...DEFAULT_CONTROLLER_MM, sides: 6, teethLength: 10, width: 40 };
const options = { compRadius: 0.1, joinOutput: false, textLabel: true };
const workarea = { canvasHeight: 210, canvasWidth: 300 };

test.each([3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('builds a closed regular %i-sided prism', (sides) => {
  const panels = prismPanels({ ...box, sides });

  expect(panels).toHaveLength(sides + 2);
  expect(panels.slice(0, 2).map(({ text }) => text)).toEqual(['Top', 'Bottom']);

  for (const { shape } of panels) {
    const points = shape.getPoints();

    expect(points[0]).toEqual(points.at(-1));
    expect(points.every(({ x, y }) => Number.isFinite(x + y))).toBe(true);
  }

  for (const [i, panel] of panels.slice(2).entries()) {
    const [x, y, z] = panel.pose.position;

    expect(panel.text).toBe(`Side ${i + 1}`);
    expect(panel.height).toBe(box.height);
    expect(z).toBeCloseTo(0);
    expect(Math.hypot(x, y)).toBeCloseTo(20 / Math.tan(Math.PI / sides) - 1.5);
  }
});

test('matches cap slots to wall tabs and leaves a flat open rim', () => {
  const [cap, wall] = prismPanels({ ...box, cover: false });
  const y = cap.height / 2;
  const slots = cap.shape.getPoints().filter((p) => Math.abs(p.y - (y - 3.005)) < 0.001);
  const tabs = wall.shape.getPoints().filter((p) => p.y === box.height / 2);

  expect(cap.text).toBe('Bottom');
  expect(slots).toHaveLength(4);
  expect(slots.map(({ x }) => x)).toEqual([-15.005, -4.995, 4.995, 15.005]);
  expect(tabs.map(({ x }) => x)).toEqual([-15, -5, 5, 15]);
  expect(wall.shape.getPoints().filter((p) => p.y === -box.height / 2)).toHaveLength(2);
});

test('uses the apothem for inside side length, subtracting only installed caps', () => {
  expect(boxInsets(box).width).toBeCloseTo(2 * 3 * Math.tan(Math.PI / 6));
  expect(boxInsets({ ...DEFAULT_CONTROLLER_MM, cover: false })).toEqual({ height: 3, width: 6 });
  expect(boxInsets(box).height).toBe(6);
  expect(boxInsets({ ...box, cover: false }).height).toBe(3);
});

test('omits all tabs for a glued box', () => {
  const [cap, wall] = prismPanels({ ...box, cover: false, joint: 'edge' });

  expect(cap.shape.getPoints()).toHaveLength(7);
  expect(wall.shape.getPoints()).toHaveLength(5);
  expect(wall.height).toBe(77);
  expect(wall.pose.position[2]).toBe(1.5);
});

test('paginates and labels the complete set, rejecting a compensated panel that exceeds the bed', () => {
  const { pages } = getLayouts(90, 90, box, options);

  expect(pages.length).toBeGreaterThan(1);
  expect(pages.flatMap((page) => page.label.map(({ props }) => props.children))).toEqual([
    'Top',
    'Bottom',
    'Side 1',
    'Side 2',
    'Side 3',
    'Side 4',
    'Side 5',
    'Side 6',
  ]);
  expect(getLayouts(80, 90, box, options).pages).toHaveLength(0);
  expect(getLayouts(80, 90, box, { ...options, compRadius: 0 }).pages.length).toBeGreaterThan(0);
  expect(prismWarning({ ...box, width: 200 }, workarea)).toBe('polygon_fit_warning');
});

test.each([
  { sides: 2 },
  { sides: 13 },
  { sides: 5.5 },
  { sides: Number.NaN },
  { sides: Infinity },
  { width: 2 },
  { height: 6 },
  { sheetThickness: 0 },
  { teethLength: 0 },
  { joint: 't-slot' as const },
])('rejects invalid settings %j', (values) => {
  const invalid = { ...box, ...values };

  expect(prismDimensions(invalid)).toBeNull();
  expect(prismWarning(invalid, workarea)).toBe('polygon_size_warning');
  expect(getLayouts(300, 210, invalid, options).pages).toHaveLength(0);
});

test.each(['width', 'depth', 'height'])('rejects a basic box with zero internal %s before offsetting', (axis) => {
  const data = { ...DEFAULT_CONTROLLER_MM, [axis]: 6, sheetThickness: 3 };

  expect(prismWarning(data, workarea)).toBe('polygon_size_warning');
  expect(getLayouts(300, 210, data, options).pages).toHaveLength(0);
  expect(prismWarning({ ...data, [axis]: 7 }, workarea)).toBeUndefined();
});

test('checks the outside dimensions and kerf of each basic box panel before pagination', () => {
  const basic = { ...DEFAULT_CONTROLLER_MM, depth: 216 };

  expect(getLayouts(300, 210, basic, options).pages).toHaveLength(0);
  expect(getLayouts(300, 210, { ...basic, depth: 210 }, options).pages).toHaveLength(0);
  expect(getLayouts(300, 210, { ...basic, depth: 210 }, { ...options, compRadius: 0 }).pages.length).toBeGreaterThan(0);
});

test('a T-slot needs room past the stock for the nut pocket', () => {
  const data = { ...DEFAULT_CONTROLLER_MM, joint: 't-slot' as const, sheetThickness: 12, tSlotDiameter: 3 };

  expect(prismWarning({ ...data, tSlotLength: 10 }, workarea)).toBe('tSlot_length_warning');
  expect(prismWarning({ ...data, tSlotLength: 14 }, workarea)).toBe('tSlot_length_warning');
  expect(prismWarning({ ...data, tSlotLength: 16 }, workarea)).toBeUndefined();
  expect(prismWarning({ ...data, tSlotDiameter: 6, tSlotLength: 16 }, workarea)).toBe('tSlot_length_warning');
});

test('panel labels fit even the narrowest side of a small box', () => {
  const panels = getLayouts(
    300,
    210,
    { ...DEFAULT_CONTROLLER_MM, depth: 18, height: 18, teethLength: 5, width: 18 },
    options,
  ).pages[0].label;

  expect(panels).toHaveLength(6);
  for (const { props } of panels) {
    expect(props.fontSize).toBeGreaterThan(0);
    expect(props.fontSize * props.children.length).toBeLessThan(18);
  }
});

test('opposite screw slots must not sever the front and back panels', () => {
  const data = {
    ...DEFAULT_CONTROLLER_MM,
    depth: 35,
    height: 35,
    joint: 't-slot' as const,
    teethLength: 35 / 3,
    tSlotCount: 1,
    width: 35,
  };

  expect(prismWarning({ ...data, tSlotLength: 30 }, workarea)).toBe('tSlot_overlap_warning');
  expect(prismWarning({ ...data, tSlotLength: 17.5 }, workarea)).toBe('tSlot_overlap_warning');
  expect(prismWarning({ ...data, tSlotLength: 12 }, workarea)).toBeUndefined();
  // With a lid removed, the vertical slot may extend past halfway, as
  // long as its pocket still clears the slots coming in from the sides.
  expect(
    prismWarning({ ...data, cover: false, depth: 70, sheetThickness: 6, tSlotLength: 20 }, workarea),
  ).toBeUndefined();
  expect(prismWarning({ ...data, cover: false, depth: 80, tSlotLength: 20 }, workarea)).toBe('tSlot_overlap_warning');
});

test('butt-joint cap and wall labels and sheet packing use their actual cut dimensions', () => {
  const data = { ...DEFAULT_CONTROLLER_MM, joint: 'edge' as const, sheetThickness: 12, teethLength: 400, width: 400 };

  expect(getLayouts(400, 375, data, options).pages.length).toBeGreaterThan(0);
  expect(getLayouts(376, 375, data, options).pages).toHaveLength(0);

  const { label } = getLayouts(400, 375, { ...data, width: 25 }, options).pages[0];

  expect(label).toHaveLength(6);
  for (const { props } of label) {
    const width = ['Back', 'Front'].includes(props.children) ? 80 : 1;

    expect(props.fontSize * props.children.length).toBeLessThan(width);
  }
});

test('rejects a requested short-edge slot that would disappear inside the walls', () => {
  const data = {
    ...DEFAULT_CONTROLLER_MM,
    joint: 't-slot' as const,
    sheetThickness: 12,
    teethLength: 10,
    tSlotCount: 1,
    width: 30,
  };

  expect(prismWarning(data, workarea)).toBe('polygon_size_warning');
  expect(getLayouts(300, 210, data, options).pages).toHaveLength(0);
});

test('an inch screw can intersect a perpendicular pocket even when opposite screws clear', () => {
  const data = {
    ...DEFAULT_CONTROLLER_MM,
    depth: 76.2,
    height: 76.2,
    joint: 't-slot' as const,
    sheetThickness: 3.175,
    teethLength: 76.2 / 5,
    tSlotCount: 2,
    tSlotDiameter: 3.175,
    tSlotLength: 25.4,
    width: 76.2,
  };

  expect(prismWarning(data, workarea)).toBe('tSlot_overlap_warning');
  expect(getLayouts(300, 210, data, options).pages).toHaveLength(0);
  expect(prismWarning({ ...data, tSlotLength: 15.875 }, workarea)).toBeUndefined();
});
