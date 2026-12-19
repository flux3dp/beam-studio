import { flattenStyles } from './styles';

const parse = (source: string) =>
  new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${source}</svg>`, 'image/svg+xml');

it('resolves inherited custom property aliases at their definition', async () => {
  const doc = parse(
    '<g style="--base:red;--ink:var(--base)"><rect style="--base:green;fill:var(--ink);stroke:var(--base)"/></g>',
  );
  const css = globalThis.CSS;

  Object.defineProperty(globalThis, 'CSS', { configurable: true, value: { supports: () => true } });
  try {
    await flattenStyles(doc);
    expect(doc.querySelector('rect')?.getAttribute('fill')).toBe('red');
    expect(doc.querySelector('rect')?.getAttribute('stroke')).toBe('green');
  } finally {
    Object.defineProperty(globalThis, 'CSS', { configurable: true, value: css });
  }
});

it('bounds cyclic references', async () => {
  const doc = parse('<g style="--a:var(--b);--b:var(--a)"><rect style="fill:var(--a)"/></g>');

  await expect(flattenStyles(doc)).rejects.toThrow('css-value');
});
