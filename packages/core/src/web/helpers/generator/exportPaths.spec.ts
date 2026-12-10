const mockAddSvgElementFromJson = jest.fn();
const mockConvertPath = jest.fn();
let mockNextId = 0;

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (globalSVG: unknown) => void) =>
    callback({
      Canvas: {
        addSvgElementFromJson: (...args: unknown[]) => mockAddSvgElementFromJson(...args),
        getNextId: () => `svg_${(mockNextId += 1)}`,
        pathActions: { convertPath: (...args: unknown[]) => mockConvertPath(...args) },
      },
    }),
}));

jest.mock('@core/app/svgedit/history/history', () => ({
  InsertElementCommand: class {
    elem: Element;

    constructor(elem: Element) {
      this.elem = elem;
    }
  },
}));

const mockMoveElements = jest.fn();

jest.mock('@core/app/svgedit/operations/move', () => ({
  moveElements: (...args: unknown[]) => mockMoveElements(...args),
}));

jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

import { exportPathsToSvgCanvas } from './exportPaths';

const NS_SVG = 'http://www.w3.org/2000/svg';

const makePath = (d: null | string): SVGPathElement => {
  const path = document.createElementNS(NS_SVG, 'path') as SVGPathElement;

  if (d !== null) path.setAttribute('d', d);

  return path;
};

describe('exportPathsToSvgCanvas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAddSvgElementFromJson.mockImplementation(({ attr }: { attr: Record<string, string> }) => {
      const elem = document.createElementNS(NS_SVG, 'path');

      elem.setAttribute('id', attr.id);
      elem.setAttribute('d', attr.d);

      return elem;
    });
    mockConvertPath.mockImplementation((elem: SVGPathElement) => elem.getAttribute('d'));
    mockMoveElements.mockReturnValue({ isEmpty: () => true });
  });

  it('returns the canvas paths it created, skipping paths without data', async () => {
    const batchCmd = { addSubCommand: jest.fn() } as any;

    const result = await exportPathsToSvgCanvas(
      [makePath('M0 0L1 1'), makePath(null), makePath('M2 2L3 3')],
      { x: 0, y: 0 },
      batchCmd,
    );

    expect(result).toHaveLength(2);
    expect(result).toEqual(mockAddSvgElementFromJson.mock.results.map(({ value }) => value));
    expect(result.map((path) => path.getAttribute('d'))).toEqual(['M0 0L1 1', 'M2 2L3 3']);
  });

  it('returns an empty array when nothing was created', async () => {
    const result = await exportPathsToSvgCanvas([makePath(null)], { x: 0, y: 0 }, { addSubCommand: jest.fn() } as any);

    expect(result).toEqual([]);
    expect(mockMoveElements).not.toHaveBeenCalled();
  });
});
