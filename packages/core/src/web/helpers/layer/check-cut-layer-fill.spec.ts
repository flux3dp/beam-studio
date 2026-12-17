const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
jest.mock('@core/helpers/api/alert-config', () => ({ read: () => false, write: jest.fn() }));
// the shared __mock__ returns a fixed value, the tests need the real attribute lookup
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (layer: Element, key: string) => layer.getAttribute(`data-${key}`),
}));

import doLayersContainsVector from './check-vector';
import { doesLayerContainFill, hasCutLayerWithFill, isCutPreset, showCutLayerFillAlert } from './check-cut-layer-fill';

const setup = (defs: string, layer: string, configName = 'wood_3mm_cutting') => {
  document.body.innerHTML = `<svg xmlns:xlink="http://www.w3.org/1999/xlink">
    <defs>${defs}</defs>
    <g class="layer">${layer}</g>
  </svg>`;

  const layerElem = document.querySelector('g.layer')!;

  // the HTML parser lowercases attribute names; writeDataLayer keeps the camelCase via setAttribute
  layerElem.setAttribute('data-configName', configName);

  return layerElem;
};

describe('check-cut-layer-fill', () => {
  test.each(['xlink:href', 'href'])('interprets %s fragments as literal ids in the layer checks', (attr) => {
    const layer = setup(
      '<symbol id="0007"><image/></symbol><symbol id="12:part"><path fill="none"/></symbol>' +
        '<symbol id="01.a_image" data-origin-symbol="12:part"><image/></symbol>',
      `<use data-bitmap="1" ${attr}="#0007" /><use ${attr}="#01.a_image"/>`,
    );

    expect(doesLayerContainFill(layer)).toBe(true);
    expect(doLayersContainsVector([layer])).toBe(true);
    layer.firstElementChild!.remove();
    expect(doesLayerContainFill(layer)).toBe(false);
    expect(doLayersContainsVector([layer])).toBe(true);
  });

  test('canvas shapes', () => {
    expect(doesLayerContainFill(setup('', '<rect fill="none" /><path fill="#333" fill-opacity="0" />'))).toBe(false);
    expect(doesLayerContainFill(setup('', '<rect fill="none" /><path fill="#333" />'))).toBe(true);
    expect(doesLayerContainFill(setup('', '<image />'))).toBe(true);
  });

  test('white and transparent fills are not engraved', () => {
    expect(doesLayerContainFill(setup('', '<rect fill="#FFF" /><path fill="white" /><text fill="#ffffff" />'))).toBe(
      false,
    );
    expect(doesLayerContainFill(setup('', '<rect fill="rgb(250, 250, 250)" />'))).toBe(false);
    expect(doesLayerContainFill(setup('', '<rect fill="rgba(0, 0, 0, 0)" />'))).toBe(false);
    expect(doesLayerContainFill(setup('', '<rect fill="rgb(240, 240, 240)" />'))).toBe(true);
    expect(doesLayerContainFill(setup('', '<rect fill="url(#gradient)" />'))).toBe(true);
  });

  test('use content', () => {
    const filledSymbol = '<symbol id="s"><clipPath><rect /></clipPath><path fill="#000" /></symbol>';

    expect(doesLayerContainFill(setup(filledSymbol, '<use xlink:href="#s" />'))).toBe(true);
    expect(doesLayerContainFill(setup(filledSymbol, '<use xlink:href="#s" data-wireframe="true" />'))).toBe(false);
    // clipPath children alone never count
    expect(
      doesLayerContainFill(setup('<symbol id="s"><clipPath><rect /></clipPath></symbol>', '<use xlink:href="#s" />')),
    ).toBe(false);
    // image symbol resolves back to the original vector symbol
    expect(
      doesLayerContainFill(
        setup(
          '<symbol id="o"><path fill="none" /></symbol><symbol id="img" data-origin-symbol="o"><image /></symbol>',
          '<use xlink:href="#img" />',
        ),
      ),
    ).toBe(false);
  });

  test('defs content counts only when drawn through a use', () => {
    // parseSvgByLayer copies the file's <defs> into the symbol; a clip shape referenced from there is not drawn
    const clipByRef =
      '<symbol id="s"><defs><path id="p" fill="#000" /></defs><clipPath><use xlink:href="#p" /></clipPath>' +
      '<path fill="none" /></symbol>';

    expect(doesLayerContainFill(setup(clipByRef, '<use xlink:href="#s" />'))).toBe(false);
    expect(
      doesLayerContainFill(
        setup(
          '<symbol id="s"><defs><path id="p" fill="#000" /></defs><use xlink:href="#p" /></symbol>',
          '<use xlink:href="#s" />',
        ),
      ),
    ).toBe(true);
  });

  test('only cut presets count', () => {
    expect(hasCutLayerWithFill([setup('', '<path fill="#000" />')])).toBe(true);
    expect(hasCutLayerWithFill([setup('', '<path fill="#000" />', 'wood_engraving')])).toBe(false);
    expect(hasCutLayerWithFill([setup('', '<path fill="#000" />', 'my_cutting')])).toBe(false);
    expect(hasCutLayerWithFill([setup('', '<image />', 'sticker_kiss_cut')])).toBe(true);
    // BeamGo presets: only the cut mode counts
    expect(hasCutLayerWithFill([setup('', '<path fill="#000" />', 'beamgo-10-12-cut')])).toBe(true);
    expect(hasCutLayerWithFill([setup('', '<path fill="#000" />', 'beamgo-10-0-line')])).toBe(false);
    expect(hasCutLayerWithFill([setup('', '<path fill="#000" />', 'beamgo-10-0-fill')])).toBe(false);
  });

  test('keys only the Material Browser has count too', () => {
    // not in presetNames (no legacy dropdown label), named by the catalog mapping
    expect(isCutPreset('hinoki_5mm_cutting')).toBe(true);
    expect(isCutPreset('jpp_ipi_laser_tuff_1_16in_engraving')).toBe(false);
    expect(isCutPreset('my_cutting')).toBe(false);
  });

  test('closing the alert with Esc continues', async () => {
    const promise = showCutLayerFillAlert();

    mockPopUp.mock.calls[0][0].onClose();
    await expect(promise).resolves.toBeUndefined();
  });
});
