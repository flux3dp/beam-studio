// Runs the real getBBoxFromElements, to check that the center of a cross-layer group comes from
// the frame the user sees. distribute.spec.ts covers the rest with a mocked bbox.
const mockGetSelectedElements = jest.fn();

jest.mock('../selection', () => ({
  getSelectedElements: () => mockGetSelectedElements(),
  tempGroupSelectedElements: jest.fn(),
}));
jest.mock('../history/history', () => ({
  BatchCommand: class {
    addSubCommand = jest.fn();
    isEmpty = () => false;
  },
}));
jest.mock('../history/undoManager', () => ({ addCommandToHistory: jest.fn() }));

const mockMoveElements = jest.fn((..._args: unknown[]) => ({ isEmpty: () => false }));

jest.mock('./move', () => ({ moveElements: (...args: unknown[]) => mockMoveElements(...args) }));
jest.mock('../text/textedit', () => ({ isFitText: () => false }));

class Matrix {
  constructor(
    public a = 1,
    public b = 0,
    public c = 0,
    public d = 1,
    public e = 0,
    public f = 0,
  ) {}

  multiply(m: Matrix) {
    return new Matrix(
      this.a * m.a + this.c * m.b,
      this.b * m.a + this.d * m.b,
      this.a * m.c + this.c * m.d,
      this.b * m.c + this.d * m.d,
      this.a * m.e + this.c * m.f + this.e,
      this.b * m.e + this.d * m.f + this.f,
    );
  }
}

// the only transform in the fixture is rotate(90 50 5)
jest.mock('../transform/transformlist', () => ({
  getTransformList: (elem: Element) =>
    elem.getAttribute('transform')
      ? { getItem: () => ({ matrix: new Matrix(0, 1, -1, 0, 55, -45), type: 4 }), numberOfItems: 1 }
      : null,
}));

import { distributeSelectedElements } from './distribute';

const el = (id: string) => document.getElementById(id)!;

describe('distributeSelectedElements with rotated group members', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(SVGElement.prototype, 'getBBox', {
      configurable: true,
      value(this: Element) {
        const [x, y, width] = ['x', 'y', 'width'].map((attr) => Number(this.getAttribute(attr)));

        return { height: 10, width, x, y };
      },
    });
    Object.defineProperty(SVGSVGElement.prototype, 'createSVGMatrix', {
      configurable: true,
      value: () => new Matrix(),
    });
    Object.defineProperty(SVGSVGElement.prototype, 'createSVGPoint', {
      configurable: true,
      value: () => ({
        matrixTransform(this: { x: number; y: number }, m: Matrix) {
          return { x: m.a * this.x + m.c * this.y + m.e, y: m.b * this.x + m.d * this.y + m.f };
        },
        x: 0,
        y: 0,
      }),
    });
    // g1 is 100x10 turned upright: it covers x 45..55, y -45..55. With g2 the group covers
    // x 45..110 (center 77.5) and y -45..110 (center 32.5). Unrotated boxes would give 55 and 55.
    // The outer objects have their centers at -95 and 205, so the group belongs at 55.
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer">
          <rect id="first" x="-100" y="-100" width="10" />
          <rect id="g1" x="0" y="0" width="100" transform="rotate(90 50 5)" data-group-ids="xg" />
          <rect id="last" x="200" y="200" width="10" />
        </g>
        <g class="layer"><rect id="g2" x="100" y="100" width="10" data-group-ids="xg" /></g>
      </svg>`;
    mockGetSelectedElements.mockReturnValue([el('first'), el('g1'), el('g2'), el('last')]);
  });

  test('horizontally', () => {
    distributeSelectedElements('x');
    expect(mockMoveElements).toHaveBeenCalledTimes(1);
    expect(mockMoveElements).toHaveBeenCalledWith([-22.5, -22.5], [0, 0], [el('g1'), el('g2')], false);
  });

  test('vertically', () => {
    distributeSelectedElements('y');
    expect(mockMoveElements).toHaveBeenCalledTimes(1);
    expect(mockMoveElements).toHaveBeenCalledWith([0, 0], [22.5, 22.5], [el('g1'), el('g2')], false);
  });
});
