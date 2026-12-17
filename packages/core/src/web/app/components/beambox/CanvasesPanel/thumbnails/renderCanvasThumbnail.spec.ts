const mockGetActiveCanvasId = jest.fn();
const mockGetCanvasLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getActiveCanvasId: () => mockGetActiveCanvasId(),
  getCanvasLayers: (...args: any[]) => mockGetCanvasLayers(...args),
  getCurrentLayerName: () => 'Cut',
}));

jest.mock('@core/app/svgedit/utils/findDef', () => () => null);

jest.mock('@core/app/svgedit/workarea', () => ({ height: 3750, minY: 0, width: 4000 }));

const mockSwitchImageSymbol = jest.fn();

jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({
  switchImageSymbol: (...args: any[]) => mockSwitchImageSymbol(...args),
}));

import { buildCanvasThumbnailSource } from './renderCanvasThumbnail';

const svgWrapper = (markup: string) => {
  document.body.innerHTML = `<svg><g id="svgcontent">${markup}</g></svg>`;
};

/** The layers of a canvas as layerManager gives them, read from the page */
const layersOf = (canvasId: string) =>
  Array.from(document.querySelectorAll('g.layer'))
    .filter((group) => (group.getAttribute('data-canvas-id') ?? 'c0') === canvasId)
    .map((group) => ({
      getGroup: () => group,
      getName: () => group.querySelector('title')!.textContent,
      isVisible: () => group.getAttribute('display') !== 'none',
    }));

/** The drawn layers and the ids of their objects, bottom to top */
const drawn = (canvasId: string) => {
  const { svg } = buildCanvasThumbnailSource(canvasId);
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;

  return Array.from(root.children, (group) => [
    group.querySelector('title')?.textContent,
    ...Array.from(group.children)
      .filter(({ tagName }) => tagName !== 'title')
      .map(({ id }) => id),
  ]);
};

describe('buildCanvasThumbnailSource', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetActiveCanvasId.mockReturnValue('c0');
    mockGetCanvasLayers.mockImplementation(layersOf);
  });

  test('a canvas with just an imported circle or polyline has a picture', () => {
    svgWrapper(`<g class="layer"><title>Cut</title><circle id="dot" r="20"/></g>
      <g class="layer" data-canvas-id="c-back"><title>Mark</title><polyline id="line" points="0,0 20,20"/></g>`);

    expect(drawn('c0')).toEqual([['Cut', 'dot']]);
    expect(drawn('c-back')).toEqual([['Mark', 'line']]);
  });

  test('nonbreaking spaces in a layer title survive the standalone SVG used for a row', () => {
    svgWrapper('<g class="layer"><title>Front&nbsp;plate</title><rect id="cut"/></g>');
    expect(drawn('c0')).toEqual([['Front\u00A0plate', 'cut']]);
  });

  test('draws the shown layers of the canvas only', () => {
    svgWrapper(`
      <g class="layer"><title>Cut</title><rect id="a" /></g>
      <g class="layer" display="none"><title>Hidden</title><rect id="b" /></g>
      <g class="layer" data-canvas-id="c-back"><title>Back</title><rect id="c" /></g>
    `);

    expect(drawn('c0')).toEqual([['Cut', 'a']]);
    expect(drawn('c-back')).toEqual([['Back', 'c']]);
  });

  test('draws multi-selected objects in their layers, in their order, and leaves the selection alone', () => {
    svgWrapper(`
      <g class="layer"><title>Cut</title><rect id="a" /><rect id="c" /></g>
      <g class="layer" display="none"><title>Hidden</title></g>
      <g class="layer"><title>Engrave</title></g>
      <g data-tempgroup="true">
        <rect id="b" data-original-layer="Cut" data-next-sibling="c" />
        <rect id="h" data-original-layer="Hidden" visibility="hidden" />
        <rect id="e" data-original-layer="Engrave" />
      </g>
    `);

    const before = document.body.innerHTML;

    expect(drawn('c0')).toEqual([
      ['Cut', 'a', 'b', 'c'],
      ['Engrave', 'e'],
    ]);
    expect(document.body.innerHTML).toBe(before);
  });

  test('a canvas whose every object is selected is not empty', () => {
    svgWrapper(`
      <g class="layer"><title>Cut</title></g>
      <g data-tempgroup="true"><rect id="a" data-original-layer="Cut" /></g>
    `);

    expect(buildCanvasThumbnailSource('c0').isEmpty).toBe(false);
  });

  test('the selection on the active canvas stays out of the other pictures', () => {
    svgWrapper(`
      <g class="layer"><title>Cut</title></g>
      <g class="layer" data-canvas-id="c-back"><title>Back</title></g>
      <g data-tempgroup="true"><rect id="a" data-original-layer="Cut" /></g>
    `);

    expect(buildCanvasThumbnailSource('c-back').isEmpty).toBe(true);
  });
});
