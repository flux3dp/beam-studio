const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
jest.mock('@core/helpers/api/alert-config', () => ({ read: () => false, write: jest.fn() }));
// the shared __mock__ returns a fixed value, the tests need the real attribute lookup
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (layer: Element, key: string) => layer.getAttribute(`data-${key}`),
}));

import doLayersContainsVector from './check-vector';
import {
  doesLayerContainFill,
  getCutLayerWarnings,
  hasCutLayerWithFill,
  isCutPreset,
  showCutLayerFillAlert,
} from './check-cut-layer-fill';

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

  test('only attributes temporarily selected vectors to their source layer', () => {
    const layer = setup('', '<title>Cut 1/8"</title><image/>');

    layer.insertAdjacentHTML('afterend', '<g data-tempgroup="true"><rect fill="none" data-original-layer="B" /></g>');
    expect(doLayersContainsVector([layer])).toBe(false);
    document.querySelector('rect')!.setAttribute('data-original-layer', 'Cut 1/8"');
    expect(doLayersContainsVector([layer])).toBe(true);
  });

  test('distinguishes the visible filled runs and selected members on the source layer', () => {
    const layer = setup(
      '',
      '<title>Design</title><g display="none"><rect/></g><symbol><rect/></symbol><path d="M5 5L10 10"/><rect fill="color(srgb 1 1 1)"/>',
    );

    expect(doesLayerContainFill(layer)).toBe(false);
    layer.insertAdjacentHTML(
      'afterend',
      '<g data-tempgroup="true"><rect fill="#333" data-original-layer="Other"/></g>',
    );
    expect(doesLayerContainFill(layer)).toBe(false);
    document.querySelector('[data-original-layer]')!.setAttribute('data-original-layer', 'Design');
    expect(doesLayerContainFill(layer)).toBe(true);
    expect(doesLayerContainFill(setup('', '<text fill="none"><tspan fill="black">SALE</tspan></text>'))).toBe(true);
    expect(doesLayerContainFill(setup('', '<path d="M0 0L1 1 1 0"/>'))).toBe(true);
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

  describe('Start preflight', () => {
    const image = '<image href="test"/>';
    const vector = '<path d="M0 0h10" stroke="red" fill="none" stroke-width=".1"/>';
    const solid = '<path d="M0 0h5v5Z" fill="black" stroke="red"/>';

    test.each([image, solid, '<g><rect/></g>', '<text>Filled text</text>'])('no cut line in %s', (markup) => {
      const layer = setup('', markup);

      expect(getCutLayerWarnings([layer])).toEqual({ missingVectors: [layer], mixed: false });
    });

    test.each([
      vector,
      '<line x2="4" stroke="red"/>',
      '<rect fill-opacity="0" stroke="red"/>',
      '<g><text style="fill:none;stroke:black">A</text></g>',
    ])('a usable stroke in %s preserves the optional mixed warning', (markup) => {
      const layer = setup('', image + markup, 'sticker_kiss_cut');

      expect(getCutLayerWarnings([layer])).toEqual({ missingVectors: [], mixed: true });
    });

    test.each([
      '<defs>' + vector + '</defs>',
      '<clipPath>' + vector + '</clipPath>',
      '<mask>' + vector + '</mask>',
      '<g style="display:none">' + vector + '</g>',
      '<g visibility="hidden">' + vector + '</g>',
      '<g visibility="collapse">' + vector + '</g>',
      '<g opacity="0">' + vector + '</g>',
      '<path d="M0 0h5" fill="none" stroke="none"/>',
      '<path d="M0 0h5" fill="none" stroke="red" stroke-width="0"/>',
      '<path d="M0 0h5" fill="none" stroke="red" stroke-opacity="0"/>',
      '<path fill="none" stroke="red"/>',
    ])('ignores non-cutting content in %s', (markup) => {
      const layer = setup('', image + markup);

      expect(getCutLayerWarnings([layer]).missingVectors).toEqual([layer]);
    });

    test.each(['<path d="M1 1Z"/>', '<line x1="1" x2="1"/>', '<rect width="0"/>', '<polyline points="1,1"/>'])(
      'a zero-length stroke cannot cover up a missing cut in %s',
      (markup) => {
        const layer = setup('', image + markup);
        const item = layer.lastElementChild!;

        item.setAttribute('fill', 'none');
        item.setAttribute('stroke', 'black');
        Object.assign(item, { getTotalLength: () => 0 });
        expect(getCutLayerWarnings([layer]).missingVectors).toEqual([layer]);
        Object.assign(item, { getTotalLength: () => 1 });
        expect(getCutLayerWarnings([layer]).mixed).toBe(true);
      },
    );

    test('resolves cycles, cached symbols and independent wireframe instances', () => {
      const defs =
        '<symbol id="a"><use href="#b"/>' +
        solid +
        '</symbol><symbol id="b"><use href="#a"/></symbol>' +
        '<symbol id="cache" data-origin-symbol="a">' +
        image +
        '</symbol>';
      const layer = setup(defs, '<use xlink:href="#cache"/>');

      expect(getCutLayerWarnings([layer]).missingVectors).toEqual([layer]);
      layer.insertAdjacentHTML('beforeend', '<use href="#a" data-wireframe="true"/>');
      expect(getCutLayerWarnings([layer])).toEqual({ missingVectors: [], mixed: true });
      layer.firstElementChild!.remove();
      expect(getCutLayerWarnings([layer])).toEqual({ missingVectors: [], mixed: false });
    });

    test.each([
      ['data-module', '5'],
      ['data-ref', '1'],
      ['data-ref', 'true'],
      ['data-repeat', '-1'],
      ['data-fullcolor', '1'],
      ['display', 'none'],
      ['data-repeat', '0'],
    ])('skips non-output layers with %s = %s', (name, value) => {
      const layer = setup('', image);

      layer.setAttribute(name, value);
      expect(getCutLayerWarnings([layer])).toEqual({ missingVectors: [], mixed: false });
    });

    test('requires declared cut intent and artwork', () => {
      for (const config of ['', 'wood_engraving', 'my_cutting']) {
        const layer = setup('', image, config);

        expect(getCutLayerWarnings([layer]).missingVectors).toHaveLength(0);
        layer.setAttribute('data-common-line', '1');
        expect(getCutLayerWarnings([layer]).missingVectors).toEqual([layer]);
        layer.setAttribute('data-kerf', '0.1');
        expect(getCutLayerWarnings([layer]).missingVectors).toHaveLength(0);
      }

      expect(getCutLayerWarnings([setup('', '<title>L</title>')]).missingVectors).toHaveLength(0);
      expect(getCutLayerWarnings([setup('', vector)]).missingVectors).toHaveLength(0);
    });

    test('checks layers using cut presets exclusive to the Material Browser', () => {
      const cut = setup('', image, 'hinoki_5mm_cutting');

      expect(getCutLayerWarnings([cut])).toEqual({ missingVectors: [cut], mixed: false });
      cut.setAttribute('data-configName', 'jpp_ipi_laser_tuff_1_16in_engraving');
      expect(getCutLayerWarnings([cut])).toEqual({ missingVectors: [], mixed: false });
    });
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
