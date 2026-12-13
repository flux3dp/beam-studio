import { snapshot } from './snapshot';

const read = () => snapshot(new AbortController().signal);
const markup = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });

const fromMatrix = DOMMatrix.fromMatrix;

beforeEach(() => {
  DOMMatrix.fromMatrix = () => {
    const matrix = new DOMMatrix();

    matrix.transformPoint = (point) => point as DOMPoint;

    return matrix;
  };
  document.body.innerHTML = `<svg id="svgcontent" xmlns="http://www.w3.org/2000/svg">
    <g class="layer" data-strength="0.00" data-configName="acrylic_5mm_cutting">
      <title>Guides</title>
      <rect width="10000" height="10000"/>
      <path id="guide" d="M0 20Q20 5 60 20" stroke="red" fill="none"/>
    </g>
    <g class="layer">
      <title>Label</title>
      <text><textPath href="#guide">BEAM</textPath></text>
    </g>
  </svg>`;

  const root = document.querySelector('svg')!;
  const label = document.querySelector('text')!;

  // Only the label has measurable geometry. Asking for a guide's bounds would fail this test.
  Object.assign(root, { getCTM: () => ({ inverse: () => ({ multiply: () => new DOMMatrix() }) }) });
  Object.assign(label, { getBBox: () => ({ height: 20, width: 60, x: 0, y: 0 }), getCTM: () => new DOMMatrix() });
});

afterEach(() => {
  DOMMatrix.fromMatrix = fromMatrix;
  document.body.replaceChildren();
});

it.each([true, false])(
  'keeps text layout without giving a zero-power guide a surface or outline (hidden %s)',
  async (hidden) => {
    if (hidden) document.querySelector('.layer')!.setAttribute('display', 'none');

    const before = document.body.innerHTML;
    const result = await read();

    expect(result.artwork).toEqual({ height: 2, width: 6, x: 0, y: 0 });
    expect(result.outlines).toEqual([]);
    expect(result.thickness).toBe(3);
    for (const blob of [result.texture, result.engraving!]) {
      const svg = new DOMParser().parseFromString(await markup(blob), 'image/svg+xml');
      const guide = svg.querySelector('defs > path')!;

      expect(guide.getAttribute('d')).toBe('M0 20Q20 5 60 20');
      expect(guide.hasAttribute('stroke')).toBe(false);
      expect(svg.querySelector('textPath')?.getAttribute('href')).toBe('#' + guide.id);
      expect(svg.querySelector('svg > path, rect')).toBeNull();
    }
    expect(document.body.innerHTML).toBe(before);
  },
);

it.each(['5', '7', '-1', '8', '9'])(
  'retains ink module %s regardless of its unused power setting',
  async (moduleId) => {
    const layer = document.querySelector('text')!.parentElement!;

    layer.setAttribute('data-module', moduleId);
    layer.setAttribute('data-strength', '0');

    const result = await read();

    expect(result.printing).toBe(true);
    expect(result.engraving).toBeUndefined();
  },
);
