import NS from '@core/app/constants/namespaces';

import { prepareSvg } from './prepareSvg';

const file = (text: string) => ({ text: async () => text }) as Blob;
const svg = (attributes: string, content = '<path d="M0 0h10v10Z"/>') =>
  `<svg xmlns="${NS.SVG}" ${attributes}>${content}</svg>`;
const parse = async (text: string) => {
  const { normalized } = await prepareSvg(file(text));
  const doc = new DOMParser().parseFromString(normalized ?? text, 'image/svg+xml');

  expect(doc.querySelector('parsererror')).toBeNull();

  return doc;
};

describe('SVG import preflight', () => {
  it('keeps stroke-only text translucent without inducing a page mask', async () => {
    const label = '<text style="opacity:0.5;fill:none;stroke:#000"><tspan style="stroke-width:1">AB</tspan></text>';
    const doc = await parse(svg('', label));

    expect(doc.querySelector('text')?.getAttribute('style')).toBe('stroke-opacity:0.5;fill:none;stroke:#000');
  });

  it.each(['stroke-opacity="0.8"', 'style="stroke-opacity:0.8"'])(
    'preserves stroke opacity inherited from the SVG root via %s',
    async (attributes) => {
      const label = '<text style="opacity:0.5;fill:none;stroke:black">AB</text>';
      const doc = await parse(svg(attributes, label));

      expect(doc.querySelector('text')?.getAttribute('style')).toBe('opacity:0.5;fill:none;stroke:black');
    },
  );

  it.each([
    '<text style="opacity:0.5;fill:red;stroke:black">AB</text>',
    '<text style="opacity:0.5;fill:none;stroke:black"><tspan>A</tspan><tspan>B</tspan></text>',
    '<text style="opacity:0.5;fill:none;stroke:black"><tspan fill="red">AB</tspan></text>',
    '<g stroke-opacity="0.8"><text style="opacity:0.5;fill:none;stroke:black">AB</text></g>',
  ])('does not change composite text paint for %s', async (content) => {
    const doc = await parse(svg('', content));

    expect(doc.querySelector('text')?.getAttribute('style')).toContain('opacity:0.5;');
    expect(doc.querySelector('text')?.getAttribute('style')).not.toContain('stroke-opacity');
  });

  it.each([
    'width="100%" height="100%" viewBox="0 0 1000 1000"',
    'width="740mm" height="410mm" viewBox="0 0 7400 4100"',
    'width="72pt" height="36pt"',
    'viewBox="0 0 96 48"',
  ])('passes a valid viewport through without serializing it again, %s', async (attrs) => {
    expect((await prepareSvg(file(svg(attrs)))).normalized).toBeUndefined();
  });

  it.each([
    ['width="25.4mm"', '25.4mm', '12.7mm'],
    ['height="12.7 MM"', '25.4mm', '12.7mm'],
    ['width="101.6Q" height="auto"', '25.4mm', '12.7mm'],
    ['height=".5in" width="100%"', '1in', '0.5in'],
    ['width="7.2e1pt"', '72pt', '36pt'],
  ])('derives the matching dimension from %s without losing the viewBox origin', async (attrs, width, height) => {
    const { documentElement: root } = await parse(svg(`${attrs} viewBox="-5, -2  9.6e1,48"`));

    expect(root.getAttribute('viewBox')).toBe('-5 -2 96 48');
    expect(root.getAttribute('width')).toBe(width);
    expect(root.getAttribute('height')).toBe(height);
  });

  it('keeps Illustrator namespace and style values and the SVG switch fallback while dropping DTD declarations', async () => {
    const text = `\uFEFF \n<?xml version="1.0"?>
      <!DOCTYPE svg [<!ENTITY ns_ai "http://ns.adobe.com/AdobeIllustrator/10.0/"><!ENTITY st0 "fill:#f00;">]>
      <svg xmlns:i="&ns_ai;"><switch><foreignObject requiredExtensions="&ns_ai;"/>
      <g><path style="&st0;" d="M0 0h1"/></g></switch></svg>`;
    const doc = await parse(text);

    expect(doc.doctype).toBeNull();
    expect(doc.documentElement.namespaceURI).toBe(NS.SVG);
    expect(doc.documentElement.lookupNamespaceURI('i')).toBe('http://ns.adobe.com/AdobeIllustrator/10.0/');
    expect(doc.querySelector('switch g path')?.getAttribute('style')).toBe('fill:#f00;');
  });

  it('uses the declared encoding and serializes a UTF-8 document without stale metadata', async () => {
    const text = '<?xml version="1.0" encoding="UTF-16"?><svg><g id="圖層"/></svg>';
    const bytes = Buffer.from('\uFEFF' + text, 'utf16le');
    const xml = { arrayBuffer: async () => bytes, text: async () => bytes.toString() } as unknown as Blob;
    const { normalized } = await prepareSvg(xml);

    expect(normalized).toContain('圖層');
    expect(normalized).not.toContain('UTF-16');
  });

  it('repairs a missing xlink and Inkscape binding while retaining the existing namespaces', async () => {
    const doc = await parse(svg('inkscape:version="1.4"', '<defs><path id="p"/></defs><use xlink:href="#p"/>'));

    expect(doc.documentElement.getAttributeNS(NS.INKSCAPE, 'version')).toBe('1.4');
    expect(doc.querySelector('use')?.getAttributeNS(NS.XLINK, 'href')).toBe('#p');
  });

  it('keeps case-sensitive CSS selectors and linked paints distinct in CorelDRAW and Illustrator styles', async () => {
    const doc = await parse(
      svg(
        '',
        `
      <style><![CDATA[#Ink stop {stop-color:red} .fil0 {fill: url( '#Ink' )}]]></style>
      <path id="beam-paint-1" class="fil0" stroke="url(#ink)" d="M0 0h5"/>
      <path fill="url(#Ink)" d="M1 0h4"/>
      <defs><linearGradient id="Ink" href="#base"/><linearGradient id="ink"/>
      <linearGradient id="base"><stop offset="0" stop-color="red"/></linearGradient></defs>`,
      ),
    );
    const alias = doc.documentElement.firstElementChild?.querySelector('linearGradient');

    expect(alias?.getAttributeNS(NS.XLINK, 'href')).toBe('#Ink');
    expect(alias?.id).toBe('beam-paint-2');
    expect(doc.querySelector('style')?.textContent).toContain('#Ink stop');
    expect(doc.querySelector('style')?.textContent).toContain('url(#beam-paint-2)');
    expect(doc.getElementById('Ink')?.getAttributeNS(NS.XLINK, 'href')).toBe('#base');
    expect(doc.querySelector('path[fill]')?.getAttribute('fill')).toBe('url(#beam-paint-2)');
    expect(doc.querySelector('path[stroke]')?.getAttribute('stroke')).toBe('url(#ink)');
    expect(doc.querySelectorAll('stop')).toHaveLength(1);
  });

  it('moves late clip definitions before the artwork and preserves transforms and scoped local references', async () => {
    const doc = await parse(
      svg(
        '',
        `
      <g clip-path="url(#clip)"><use href="#item.a" x="12" y="7" transform="scale(2)"/></g>
      <defs><clipPath id="clip"><rect width="25" height="20"/></clipPath><path id="item.a" d="M0 0h1"/></defs>`,
      ),
    );
    const use = doc.querySelector('use')!;

    expect(doc.documentElement.firstElementChild?.tagName).toBe('defs');
    expect(use.getAttributeNS(NS.XLINK, 'href')).toBe('#item.a');
    expect(use.getAttribute('transform')).toBe('scale(2)');
    expect(use.getAttribute('x')).toBe('12');
    expect(use.getAttribute('y')).toBe('7');
    expect(doc.querySelector('g')?.getAttribute('clip-path')).toBe('url(#clip)');
  });

  it('serializes embedded SVG 2 images only once while keeping XLink for the compatibility importer', async () => {
    const data = 'data:image/jpeg;base64,AAABBB';
    const doc = await parse(svg('', `<image href="${data}" width="1" height="1"/>`));

    expect(doc.querySelector('image')!.getAttributeNS(NS.XLINK, 'href')).toBe(data);
    expect(doc.querySelector('image')!.hasAttribute('href')).toBe(false);
  });

  it('keeps an image href used by a stylesheet selector', async () => {
    const data = 'data:image/png;base64,AAABBB';
    const doc = await parse(svg('', `<style>image[href] {opacity:.5}</style><image href="${data}"/>`));

    expect(doc.querySelector('image')!.getAttribute('href')).toBe(data);
    expect(doc.querySelector('image')!.getAttributeNS(NS.XLINK, 'href')).toBe(data);
  });

  it('does not promote external use references to xlink or rewrite external paint references', async () => {
    const text = svg('', '<use href="other.svg#p"/><linearGradient id="Ink"/><path fill="url(other.svg#Ink)"/>');
    const doc = await parse(text);

    expect(doc.querySelector('use')?.hasAttributeNS(NS.XLINK, 'href')).toBe(false);
    expect(doc.querySelector('path')?.getAttribute('fill')).toBe('url(other.svg#Ink)');
  });

  it.each([
    '<html/>',
    '<svg xmlns="urn:other"/>',
    '<svg><path></svg>',
    '<svg bad:attr="value"/>',
    '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///missing">]><svg/>',
    '<!DOCTYPE svg [<!ENTITY x "&other;">]><svg/>',
    svg('viewBox="0 0 0 10"'),
    svg('viewBox="0 0 NaN 10"'),
    svg('viewBox="0 0 20"'),
    svg('width="-5mm"'),
  ])('stops invalid or unsafe XML during preflight, %s', async (text) => {
    await expect(prepareSvg(file(text))).rejects.toThrow();
  });
});

it('keeps the base drawing and drops active content and references before either divider sees it', async () => {
  const doc = await parse(
    svg(
      'onload="start()"',
      `
    <?xml-stylesheet href="elsewhere.css"?>
    <script href="outside.js">start()</script>
    <a xlink:href="outside" target="_blank"><rect onclick="act()" x="2" width="4" height="6">
      <animate attributeName="x" to="900"/><set attributeName="fill" to="red"/>
    </rect></a>
    <image href="linked.png" onerror="oops()"/>
  `,
    ),
  );

  expect(doc.querySelector('rect')?.getAttribute('x')).toBe('2');
  expect(doc.querySelector('image')?.getAttribute('href')).toBe('linked.png');
  expect(new XMLSerializer().serializeToString(doc)).not.toMatch(
    /outside|onload|onclick|onerror|target|animate|<set|elsewhere/,
  );
});

it('keeps late definitions in place for sibling and positional CSS selectors', async () => {
  const doc = await parse(
    svg('', '<rect/><defs><clipPath id="clip"/></defs><style>rect:first-child{fill:red}</style>'),
  );

  expect(doc.documentElement.firstElementChild?.localName).toBe('rect');
});

it('repairs a bare root after a commented example and a quoted greater-than sign', async () => {
  const doc = await parse('<!-- Example: <svg> --><svg aria-label="2 > 1" width="5" height="6"><rect/></svg>');

  expect(doc.documentElement.namespaceURI).toBe(NS.SVG);
  expect(doc.documentElement.getAttribute('aria-label')).toBe('2 > 1');
});

it('accepts a foreign parsererror field in metadata and literal declaration text in a description', async () => {
  const data =
    '<metadata><parsererror xmlns="urn:example">Legacy</parsererror></metadata>' +
    '<desc><![CDATA[Example: <!ENTITY % sample "hello">]]></desc><rect width="5" height="8"/>';
  const { doc } = await prepareSvg(file(svg('width="5" height="8"', data)));

  expect(doc.querySelector('metadata')?.textContent).toBe('Legacy');
  expect(doc.querySelector('rect')?.getAttribute('width')).toBe('5');
});
