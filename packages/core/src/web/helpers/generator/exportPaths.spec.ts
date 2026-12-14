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

import type { IBatchCommand } from '@core/interfaces/IHistory';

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
    mockAddSvgElementFromJson.mockImplementation(
      ({ attr, element }: { attr: Record<string, string>; element: string }) => {
        const elem = document.createElementNS(NS_SVG, element);

        elem.setAttribute('id', attr.id);

        if (attr.d) elem.setAttribute('d', attr.d);

        return elem;
      },
    );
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

  it('inserts a multiline label with the original baseline and relative spacing without consuming the preview', async () => {
    const batch = { addSubCommand: jest.fn() } as unknown as IBatchCommand;
    const source = document.createElementNS(NS_SVG, 'text');

    source.innerHTML = '<tspan x="45" y="10">A</tspan><tspan x="45" y="34">B</tspan>';
    source.setAttribute('font-size', '20');
    source.setAttribute('letter-spacing', '2');
    source.setAttribute('data-line-spacing', '1.2');

    const [text] = await exportPathsToSvgCanvas([source], { x: 3, y: 4 }, batch, 2);

    expect(text.localName).toBe('text');
    expect(text).toHaveAttribute('x', '45');
    expect(text).toHaveAttribute('y', '10');
    expect(text).toHaveAttribute('letter-spacing', '0.1em');
    expect(text).toHaveAttribute('transform', 'scale(2)');
    expect(text).toHaveAttribute('data-line-spacing', '1.2');
    expect(text.children).toHaveLength(2);
    expect(source.children).toHaveLength(2);
    expect(mockConvertPath).not.toHaveBeenCalled();
    expect(mockMoveElements).toHaveBeenCalledWith([-6], [-8], [text], false);
    expect(batch.addSubCommand).toHaveBeenCalledTimes(1);
  });

  it('makes independent editor curve groups with hidden guides and unique references', async () => {
    const batch = { addSubCommand: jest.fn() } as unknown as IBatchCommand;
    const source = document.createElementNS(NS_SVG, 'text');
    const guide = makePath('M1 2 L20 2');

    guide.id = 'preview';
    source.innerHTML = '<textPath href="#preview" dominant-baseline="central">Arc</textPath>';
    source.setAttribute('transform', 'scale(-1 1)');

    const groups = await exportPathsToSvgCanvas([source, source], { x: 0, y: 0 }, batch, 1, [guide]);

    expect(groups[0].querySelector('path')!.id).not.toBe(groups[1].querySelector('path')!.id);
    for (const group of groups) {
      const local = group.querySelector('path')!;

      expect(group).toHaveAttribute('data-textpath-g', '1');
      expect(group).toHaveAttribute('transform', 'scale(-1 1)');
      expect(local).toHaveAttribute('display', 'none');
      expect(group.querySelector('textPath')).toHaveAttribute('href', '#' + local.id);
      expect(group.querySelector('textPath')).toHaveAttribute('dominant-baseline', 'central');
      expect(group.textContent).toBe('Arc');
    }
  });

  it('returns an empty array when nothing was created', async () => {
    const result = await exportPathsToSvgCanvas([makePath(null)], { x: 0, y: 0 }, { addSubCommand: jest.fn() } as any);

    expect(result).toEqual([]);
    expect(mockMoveElements).not.toHaveBeenCalled();
  });
});
