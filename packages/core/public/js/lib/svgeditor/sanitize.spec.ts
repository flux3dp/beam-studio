/**
 * sanitizeSvg runs when a file is opened, and drops every attribute that is not whitelisted. This
 * loads the real sanitize.js and checks that a document with symbols (docs/prd/symbol.md §6.1) comes
 * through a save-and-open round trip with every symbol attribute intact.
 */
import { SymbolAttr } from '@core/app/svgedit/symbolDef/constants';

const { svgedit } = window;

const symbolDocument = `
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
  <defs>
    <symbol id="def" data-symbol-def="def-uuid" data-symbol-name="Badge &amp; Co" data-symbol-origin="src-uuid:1a2b" data-symbol-version="1" data-unknown="x">
      <g data-symbol-layer="Cut" data-symbol-slot="slot-1" data-unknown="x">
        <rect x="0" y="0" width="10" height="10" />
      </g>
    </symbol>
  </defs>
  <g class="layer" data-color="#333333">
    <title>Cut</title>
    <g id="instance" data-symbol-instance="instance-uuid" data-symbol-ref="def-uuid" data-symbol-vt-offset="3" data-unknown="x">
      <use xlink:href="#def" />
    </g>
  </g>
</svg>`;

const openFile = (text: string): Document => {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');

  svgedit.sanitize.sanitizeSvg(doc.documentElement);

  return doc;
};

describe('sanitizeSvg with symbol attributes', () => {
  const original = { ...svgedit };

  beforeAll(() => {
    // what sanitize.js reads from the other svgedit modules (browser.js, svgutils.js)
    svgedit.getReverseNS = () =>
      Object.fromEntries(Object.entries(svgedit.NS as Record<string, string>).map(([key, uri]) => [uri, key.toLowerCase()]));
    svgedit.browser = { ...svgedit.browser, isGecko: () => false };
    svgedit.utilities = {
      getHref: (elem: Element) => elem.getAttributeNS(svgedit.NS.XLINK, 'href') || elem.getAttribute('href'),
      getUrlFromAttr: (value: string) => value.match(/url\(["']?([^"')]*)["']?\)/)?.[1] ?? value,
      setHref: (elem: Element, value: string) => elem.setAttributeNS(svgedit.NS.XLINK, 'xlink:href', value),
    };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./sanitize.js');
  });

  afterAll(() => {
    Object.keys(svgedit).forEach((key) => delete svgedit[key]);
    Object.assign(svgedit, original);
  });

  test('keeps the gradient calibration marker on bitmaps and placements across repeated opens', () => {
    const source = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
      <defs><symbol id="s"><image data-gradient-calibration="1" data-pwm="1" /></symbol></defs>
      <use xlink:href="#s" data-gradient-calibration="1" data-pwm="1" />
    </svg>`;
    const reopened = openFile(new XMLSerializer().serializeToString(openFile(source)));

    expect(reopened.querySelectorAll('[data-gradient-calibration="1"][data-pwm="1"]')).toHaveLength(2);
  });

  test('keeps every symbol attribute of PRD §6.1 through a save and open', () => {
    const saved = new XMLSerializer().serializeToString(openFile(symbolDocument));
    const doc = openFile(saved);
    const def = doc.querySelector('symbol')!;
    const defLayer = def.querySelector('g')!;
    const instance = doc.getElementById('instance')!;

    expect(def.getAttribute(SymbolAttr.def)).toBe('def-uuid');
    expect(def.getAttribute(SymbolAttr.name)).toBe('Badge & Co');
    expect(def.getAttribute(SymbolAttr.version)).toBe('1');
    expect(defLayer.getAttribute(SymbolAttr.defLayer)).toBe('Cut');
    expect(defLayer.getAttribute(SymbolAttr.slot)).toBe('slot-1');
    expect(instance.getAttribute(SymbolAttr.instance)).toBe('instance-uuid');
    expect(instance.getAttribute(SymbolAttr.ref)).toBe('def-uuid');
    expect(instance.getAttribute(SymbolAttr.vtOffset)).toBe('3');
    expect(instance.querySelector('use')!.getAttributeNS(svgedit.NS.XLINK, 'href')).toBe('#def');
  });

  test('covers every attribute in SymbolAttr', () => {
    const doc = openFile(symbolDocument);
    const kept = new Set(
      Array.from(doc.querySelectorAll('*')).flatMap((elem) => Array.from(elem.attributes).map(({ name }) => name)),
    );

    Object.values(SymbolAttr).forEach((attr) => expect(kept).toContain(attr));
  });

  test('still drops attributes that are not whitelisted', () => {
    const doc = openFile(symbolDocument);

    expect(doc.querySelectorAll('[data-unknown]')).toHaveLength(0);
  });
});
