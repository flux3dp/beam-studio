import { getImagesWithSource } from './getImagesWithSource';

describe('getImagesWithSource', () => {
  test('takes the images of the canvas and of the symbol definitions, not those of imported SVG symbols', () => {
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol data-symbol-def="def-a"><g data-symbol-layer="Cut"><g><image id="in-def" /></g></g></symbol>
          <symbol id="svg_5"><image id="in-imported" /></symbol>
        </defs></svg>
        <svg id="svgcontent">
          <g class="layer"><image id="on-canvas" /><g data-symbol-instance="i1"><image id="in-instance" /></g></g>
        </svg>
      </svg>`;

    expect(getImagesWithSource().map((image) => image.id)).toEqual(['on-canvas', 'in-instance', 'in-def']);
  });

  test('lists an image once while the definitions sit inside the content for a save', () => {
    document.body.innerHTML = `
      <svg id="svg_defs"><svg id="svgcontent">
        <symbol data-symbol-def="def-a"><g data-symbol-layer="Cut"><image id="in-def" /></g></symbol>
      </svg></svg>`;

    expect(getImagesWithSource().map((image) => image.id)).toEqual(['in-def']);
  });
});
