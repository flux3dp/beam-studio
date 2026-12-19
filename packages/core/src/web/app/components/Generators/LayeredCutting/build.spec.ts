import paper from 'paper';

import { buildStack, defaults } from './build';
import { connect, trace } from './contours';
import { imageRequest, promptFor } from './prompt';
import { scene } from './scenes';

const mask = (rows: string[]) => ({
  height: rows.length,
  pixels: Uint8Array.from([...rows.join('')].map(Number)),
  width: rows[0].length,
});

describe('Layered cutting sheets', () => {
  beforeAll(() => paper.setup(document.createElement('canvas')));

  test('the starter is a registered stack, with the backing on sheet one and complete local cuts', () => {
    const stack = buildStack(scene('alpine'), defaults, 'Sheet');

    if (typeof stack === 'string') throw new Error(stack);

    expect(stack.parts).toHaveLength(5);
    expect(stack.widthMm).toBe(148);
    expect(stack.heightMm).toBeCloseTo(104);
    expect(stack.pages[0]).toHaveLength(3);
    expect(stack.pages.flat()).toEqual(stack.cut.map((_, i) => i));
    expect(stack.engrave).toEqual([]);
    stack.parts.forEach(({ cuts, position, thickness }, i) => {
      expect(cuts).toEqual(stack.pages[i]);
      expect(position).toEqual([0, 0, (i + 0.5) * thickness]);
      expect(cuts.slice(-3).map((k) => stack.cut[k])).toEqual(stack.cut.slice(0, 3));

      const contours = cuts.map((k) => new paper.Path({ insert: false, pathData: stack.cut[k] }));
      const outside = contours.pop()!;

      expect(outside.bounds.width).toBeCloseTo(1480);
      expect(outside.bounds.height).toBeCloseTo(1040);
      for (const p of contours) {
        expect(p.closed).toBe(true);
        expect(p.getIntersections(p)).toHaveLength(0);
        expect(outside.bounds.contains(p.bounds)).toBe(true);
        expect(
          contours.some((other) => other !== p && (p.intersects(other) || p.contains(other.firstSegment.point))),
        ).toBe(false);
      }
    });
  });

  test('uses physical tolerances for pin clearance', () => {
    const art = scene('alpine');

    expect(typeof buildStack(art, { ...defaults, pin: 3.1, rim: 6.1 }, '')).toBe('object');
    expect(buildStack(art, { ...defaults, pin: 3.101, rim: 6.1 }, '')).toBe('frame');
  });

  test('an isolated square gets a bridge to the rim and identical layers collapse', () => {
    const art = mask(['1111111', '1111111', '1100011', '1100011', '1100011', '1111111', '1111111']);

    art.pixels = art.pixels.map((v) => v * 255);

    const stack = buildStack(art, { ...defaults, pin: 0 }, 'Sheet');

    if (typeof stack === 'string') throw new Error(stack);

    expect(stack.bridges).toBe(1);
    expect(stack.parts).toHaveLength(2);
    expect(stack.cut).toHaveLength(3);
  });

  test('corner contact does not support a floating island and saddles trace a simple loop', () => {
    const art = mask(['10000', '01100', '01100', '00000', '00000']);

    expect(connect(art, 1, 1)).toBe(1);

    const loops = trace(mask(['01', '10']), 10, 0)!;

    expect(loops).toHaveLength(1);

    const p = new paper.Path({ insert: false, pathData: loops[0] });

    expect(p.getIntersections(p)).toHaveLength(0);
  });

  test('supports isolated details from nearby material or removes them on request', () => {
    const rows = ['000000000', '000000000', '000000000', '000011000', '000011000', '000000000', '111111111'];
    const art = mask(rows);
    const cleaned = mask(rows);

    expect(connect(art, 1, 1)).toBe(1);
    expect(art.pixels.slice(0, 27).includes(1)).toBe(false);
    expect(art.pixels.slice(45, 54).includes(1)).toBe(true);
    expect(connect(cleaned, 0, 1)).toBe(1);
    expect(cleaned.pixels.slice(0, 54).includes(1)).toBe(false);
  });

  test('invalid dimensions, flat art and pin breakouts cannot be imported', () => {
    expect(buildStack(scene('alpine'), { ...defaults, width: Number.NaN }, '')).toBe('size');
    expect(buildStack(scene('alpine'), { ...defaults, pin: 6 }, '')).toBe('frame');
    expect(buildStack(mask(['00', '00']), defaults, '')).toBe('flat');
  });

  test('a zero radius preserves the rectangular cuts and invalid active sizes are rejected', () => {
    const art = scene('alpine');
    const rectangle = buildStack(art, defaults, '');

    expect(buildStack(art, { ...defaults, frame: 'rounded', radius: 0 }, '')).toEqual(rectangle);
    expect(buildStack(art, { ...defaults, radius: Number.NaN }, '')).toEqual(rectangle);
    for (const radius of [-1, 301, Number.NaN]) {
      expect(buildStack(art, { ...defaults, frame: 'rounded', radius }, '')).toBe('size');
    }
    expect(buildStack(art, { ...defaults, frame: 'rounded', rim: 20, width: 40 }, '')).toBe('frame');
    expect(buildStack(art, { ...defaults, frame: 'bear', rim: 40, width: 100 }, '')).toBe('frame');
  });

  test.each([2, 3, 4, 5, 6])('chooses a distinct tone for each of %i requested sheets', (count) => {
    const prompt = promptFor(0, count);
    const colors = prompt.match(/#[a-f0-9]{6}/g)!;

    expect(new Set(colors).size).toBe(count);
    expect(colors[0]).toBe('#ffffff');
    expect(colors[count - 1]).toBe('#000000');
    expect(prompt.length).toBeLessThanOrEqual(2000);
  });

  test.each([0, 1, 2])(
    'assigns a silhouette per sheet and keeps custom subjects within the prompt limit (%i)',
    (theme) => {
      for (const count of [2, 3, 4, 5, 6]) {
        const prompt = promptFor(theme, count);
        const custom = promptFor(theme, count, 'An observatory');

        expect(prompt).toContain('bottom edge');
        expect(prompt).not.toMatch(/undefined|theatre/);
        expect(custom).toContain('An observatory');
        expect(custom).not.toMatch(/lighthouse|fern garden|bell tower/);
        expect(custom.match(/#[a-f0-9]{6}/g)).toHaveLength(count);
        expect(promptFor(theme, count, 'a'.repeat(500)).length).toBeLessThan(2000);
      }
    },
  );

  test.each([2, 3, 4, 5, 6])('retains the village brief and excludes local shape metadata at %i sheets', (count) => {
    const prompt = promptFor(2, count);

    expect(prompt).toMatch(/village.*houses.*bell tower.*steeple/);
    expect(prompt).not.toMatch(/bear|eagle|winged|separately/i);
    expect(imageRequest(prompt).prompt_data.inputs.description).toBe(prompt);
  });

  test('retains animals when the maker explicitly requests them in a freeform subject', () => {
    const subject = '月光下的小島 with a bear and an eagle';
    const prompt = promptFor(-1, 5, subject);

    expect(prompt).toContain(subject);
    expect(prompt).toContain('5 flat fills');
    expect(prompt).not.toMatch(/lighthouse|fern garden|bell tower/);
  });

  test('sends exactly the edited prompt and one image request, without inherited style or image inputs', () => {
    const text = promptFor(1, 4);

    expect(text).toContain('4 flat');
    expect(imageRequest('  a tree ')).toEqual({
      aspect_ratio: '1:1',
      max_images: 1,
      prompt_data: { inputs: { description: 'a tree', image_counts: '1' }, style: 'customize' },
      size: '1K',
    });
  });
});
