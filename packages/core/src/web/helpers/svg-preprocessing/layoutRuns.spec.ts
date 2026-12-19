import { layoutRuns } from './layoutRuns';

type Metrics = {
  extent?: [number, number, number, number];
  from: [number, number];
  to: [number, number];
};

// jsdom has no native SVG text layout. Supply browser-style character
// metrics and verify the editable runs emitted in the detached input.
function layout(value: string, metrics: Metrics[], style: Partial<CSSStyleDeclaration> = {}) {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text>${value}</text></svg>`,
    'image/svg+xml',
  );

  jest.spyOn(window, 'getComputedStyle').mockReturnValue({
    dominantBaseline: 'auto',
    fontSize: '10px',
    fontVariantCaps: 'normal',
    getPropertyValue: (key: string) => (key === 'font-size' ? '10px' : 'normal'),
    wordSpacing: '0px',
    writingMode: 'horizontal-tb',
    ...style,
  } as CSSStyleDeclaration);

  const point = ([x, y]: [number, number]) => ({ x, y });
  const methods = {
    getEndPositionOfChar: (index: number) => point(metrics[index].to),
    getExtentOfChar(this: Element, index: number) {
      const [x, y, width, height] = this.localName === 'text' ? [0, -9, 10, 11] : metrics[index].extent!;

      return { height, width, x, y };
    },
    getNumberOfChars: () => value.length,
    getRotationOfChar: () => 0,
    getStartPositionOfChar: (index: number) => point(metrics[index].from),
  };
  const restore = (object: object, key: string, value: unknown) => {
    const original = Object.getOwnPropertyDescriptor(object, key);

    Object.defineProperty(object, key, { configurable: true, value });

    return () => (original ? Object.defineProperty(object, key, original) : Reflect.deleteProperty(object, key));
  };
  const resets = [
    restore(window, 'SVGTextContentElement', SVGElement),
    ...Object.entries(methods).map(([key, method]) => restore(SVGElement.prototype, key, method)),
  ];

  try {
    expect(layoutRuns(doc.querySelector('text')!)).toBe(true);

    return Array.from(doc.querySelectorAll('text'), (node) => ({
      anchor: node.getAttribute('text-anchor'),
      value: node.textContent,
      x: Number(node.getAttribute('x')),
      y: Number(node.getAttribute('y')),
    }));
  } finally {
    for (const reset of resets) reset();
    jest.restoreAllMocks();
  }
}

it('keeps the measured advance after a word space', () => {
  const runs = layout(
    'A B',
    [
      { from: [20, 40], to: [26, 40] },
      { from: [26, 40], to: [44, 40] },
      { from: [44, 40], to: [51, 40] },
    ],
    { wordSpacing: '15px' },
  );

  expect(runs).toEqual([
    { anchor: 'start', value: 'A ', x: 20, y: 40 },
    { anchor: 'start', value: 'B', x: 44, y: 40 },
  ]);
});

it('uses the measured alphabetic baseline for hanging labels', () => {
  const runs = layout('A', [{ extent: [20, 38, 6, 11], from: [20, 40], to: [26, 40] }], {
    dominantBaseline: 'hanging',
  });

  expect(runs).toEqual([{ anchor: 'start', value: 'A', x: 20, y: 47 }]);
});

it('centers upright glyphs in their vertical cells', () => {
  const runs = layout(
    '字字',
    [
      { extent: [14.5, 40, 11, 10], from: [20, 40], to: [20, 50] },
      { extent: [14.5, 50, 11, 10], from: [20, 50], to: [20, 60] },
    ],
    { writingMode: 'vertical-rl' },
  );

  expect(runs).toEqual([
    { anchor: 'middle', value: '字', x: 20, y: 48.5 },
    { anchor: 'middle', value: '字', x: 20, y: 58.5 },
  ]);
});

it('keeps a right-to-left run joined and anchored at its right edge', () => {
  const runs = layout('لا', [
    { from: [20, 40], to: [16, 40] },
    { from: [16, 40], to: [12, 40] },
  ]);

  expect(runs).toEqual([{ anchor: 'end', value: 'لا', x: 20, y: 40 }]);
});
