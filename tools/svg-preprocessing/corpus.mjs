import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const digest = (data) => createHash('sha256').update(data).digest('hex');

const dimensions = 'width="40mm" height="20mm" viewBox="0 0 40 20"';
const svg = (body, size = dimensions) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${size}>${body}</svg>`;
const rect = '<rect x="2" y="2" width="32" height="14"/>';
const line = '<path d="M2 2H35V16" fill="none" stroke="#ff0000"/>';
const circle = '<circle cx="15" cy="10" r="8"/>';
const stops = '<stop stop-color="red"/><stop offset="1" stop-color="blue"/>';
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8DAAMJgAgAZ9AL+q0FWvAAAAABJRU5ErkJggg==';
const image = `<image x="4" y="6" width="8" height="8" xlink:href="${png}"/>`;
const curve = 'M2 15C5 2 34 2 38 15';
const triangles = (count) =>
  svg(
    Array.from(
      { length: count },
      (_, i) => `<path d="M${2 * (i % 50)} ${2 * Math.floor(i / 50)}h1v1z" fill="none" stroke="red"/>`,
    ).join(''),
    'width="100mm" height="100mm" viewBox="0 0 100 100"',
  );

const authored = {
  line: svg(line),
  solid: svg(rect),
  'fill-stroke': svg(`<g stroke="blue" fill="red">${circle}</g>`),
  'same-paint': svg(`<g stroke="#cc1100" fill="#cc1100">${circle}</g>`),
  primitives: svg(`<rect x="2" y="1" width="10" height="6" rx="2"/><ellipse cx="5" cy="15" rx="4" ry="2"/>
    <line x1="13" x2="16" y1="2" y2="18" stroke="blue"/><polygon points="25 3 25 10 30 10"/>
    <polyline points="28 15 36 18 38 5" fill="none" stroke="red"/>`),
  curves: svg('<path d="M2 14c1 -3 2 -5 3 -5S8 17 9 9Q11 3 13 9T18 9A5 4 45 0 1 28 9l6 2z"/>'),
  hole: svg('<path fill-rule="evenodd" d="M2 2H32V18H2Z M7 6H22V13H7Z"/>'),
  'nonzero-hole': svg('<path fill-rule="nonzero" d="M2 2H32V18H2Z M7 6V13H22V6Z"/>'),
  transforms: svg(
    `<g transform="translate(4 0) rotate(18 12 9)"><g transform="scale(.52 .8) skewX(5)">${rect}</g></g>`,
  ),
  reflection: svg(`<g transform="matrix(-1 0 0 1 40 0)">${line}</g>`),
  layers: svg(`<g id="Outline">${line}</g><g id="Paint">${circle}</g>`),
  'nested-layers': svg(`<g id="A">${circle}<g id="nested">${line}</g></g><g id="B"><rect width="4" height="4"/></g>`),
  'anchor-layers': svg(
    '<g transform="translate(5 0)"><g id="A"><path d="M1 2h12v5z" fill="red"/></g></g><g id="Ref"><path d="M40 2h4v5z" fill="blue"/></g>',
    'width="72" height="36" viewBox="0 0 72 36"',
  ),
  'inkscape-css': svg(
    `<style>.blue{fill:#0000ff}.cut{stroke:#ff0000;stroke-width:.2;fill:none}</style>
    <g id="A" inkscape:groupmode="layer" inkscape:label="Board"><rect class="blue" width="5" height="5"/><path class="cut" d="M7 1H12V6Z"/></g>
    <g id="B" inkscape:groupmode="layer" inkscape:label="Tag" style="fill:#00ff00"><circle cx="20" cy="4" r="3"/><rect x="30" width="4" height="5" fill="blue"/></g>`,
    dimensions + ' xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"',
  ),
  'duplicate-label': svg(
    `<g id="one" inkscape:groupmode="layer" inkscape:label="圖層">${line}</g>
    <g id="two" inkscape:groupmode="layer" inkscape:label="圖層">${circle}</g>`,
    dimensions + ' xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"',
  ),
  'root-id': svg(`${circle}<g id="A">${line}</g>`, dimensions + ' id="Artwork"'),
  'class-layer': svg(`<g class="layer"><title>Score</title>${line}</g>`),
  'css-cascade': svg(`<style><![CDATA[.outer rect {fill:#f00 !important} g > circle {fill:currentColor}]]></style>
    <g class="outer" color="blue"><rect width="10" height="8" style="fill:green"/>${circle}</g>`),
  hidden: svg(`<g display="none">${rect}</g><g visibility="hidden">${line}</g>${circle}`),
  opacity: svg(`<g opacity=".45"><rect width="18" height="15" fill="blue"/>${circle}</g>`),
  white: svg(`<g fill="#fff">${circle}</g>${line}`),
  use: svg(
    '<defs><path id="tile" d="M0 0H10V10H0Z" fill="none" stroke="red"/></defs><use href="#tile"/><use href="#tile" x="18" y="5" transform="translate(5 0)"/>',
  ),
  symbol: svg(
    '<defs><symbol id="shape" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></symbol></defs><use xlink:href="#shape" x="8" y="3" width="16" height="12"/>',
  ),
  clip: svg(`<defs><clipPath id="c">${circle}</clipPath></defs><g clip-path="url(#c)">${rect}</g>`),
  mask: svg(`<defs><mask id="m"><g fill="white">${circle}</g></mask></defs><g mask="url(#m)">${rect}</g>`),
  gradient: svg(
    `<defs><linearGradient id="SVGID_1_">${stops}</linearGradient></defs><rect width="20" height="10" fill="url(#SVGID_1_)"/>`,
    'width="20mm" height="10mm" viewBox="0 0 20 10"',
  ),
  radial: svg(`<defs><radialGradient id="p">${stops}</radialGradient></defs><g fill="url(#p)">${circle}</g>`),
  pattern: svg(
    `<defs><pattern id="p" patternUnits="userSpaceOnUse" width="4" height="4"><circle cx="2" cy="2" r="1"/></pattern></defs><g fill="url(#p)">${rect}</g>`,
  ),
  filter: svg(`<defs><filter id="f"><feOffset dx="2" dy="1"/></filter></defs><g filter="url(#f)">${circle}</g>`),
  text: svg('<text x="3" y="12" font-family="Arial" font-size="7">Flux</text>'),
  'text-montserrat': svg(
    '<text x="3" y="12" font-family="Montserrat" font-weight="500" font-size="6">Flux<tspan dx="1">2.0</tspan></text>',
  ),
  'textPath-montserrat': svg(
    `<defs><path id="arc" d="${curve}"/></defs><text font-family="Montserrat" font-weight="500" font-size="5"><textPath xlink:href="#arc" startOffset="10%">Beam</textPath></text>`,
  ),
  textPath: svg(
    `<defs><path id="arc" d="${curve}"/></defs><text font-size="5"><textPath xlink:href="#arc" startOffset="10%">Beam</textPath></text>`,
  ),
  'text-cjk': svg('<text x="3" y="12" font-size="6">匯入<tspan dx="2">文字</tspan></text>'),
  dashed: svg('<path d="M2 5H38" fill="none" stroke="red" stroke-dasharray="3 2" stroke-dashoffset="1"/>'),
  'scaled-dashes': svg(
    `<path d="${curve}" transform="scale(.85 1.2)" stroke-width=".4" stroke-dasharray="3 1 2" fill="none" stroke="red"/>`,
  ),
  bitmap: svg(image),
  'bitmap-offset': svg(`<g transform="translate(2.5 1)">${image}</g>${line}`),
  'bitmap-pair': svg(`${image}<g transform="translate(18 -1)">${image}</g>${circle}`),
  'nested-viewport': svg(`<svg x="5" y="4" width="25" height="10" viewBox="0 0 40 20">${circle}</svg>`),
  'mm-missing-height': svg(line, 'width="25.4mm" viewBox="0,0,96,48"'),
  'viewbox-only': svg(line, 'viewBox="0 0 40 20"'),
  origin: svg(line, 'width="40mm" height="20mm" viewBox="-2 -1 40 20"'),
  inches: svg(line, 'width="2in" height="1in" viewBox="0 0 40 20"'),
  'aspect-none': svg(circle, 'width="40mm" height="20mm" viewBox="0 0 40 40" preserveAspectRatio="none"'),
  'paths-100': triangles(100),
  'paths-1000': triangles(1000),
};

// Only allow the reviewed offline inputs. Never scan a downloads directory and upload its contents.
const external = {
  Affinity: '3734d1e898a87397c869e0079993722093d68cc9bcaadda9ef05abf95188b85e',
  CorelDRAW: '40a449205a72618e72bb024d4690058210864590fe19d397f849457b7f3dbb06',
  CorelDRAW2: '8354c931e9f3a4d2d03004bef25fd842c1c723cff4177bc7f5fa1b7f09ce0f3a',
  'Illustrator-Inkscape': 'dfb36592020faf630cae97beb3569234016bdc36ee7b2d3dec1a457e7917758a',
  Illustrator: 'f88a2f78cbafdf36acae5975ccb5aab76f25227df3fcfae304ec7e86111dac95',
  'PDF.pdf': '8f55e62d7bbd4dbed2168211b9b52c57a5c9dcfb743122d0237b87f89f3715cb',
  'ai.ai': 'a546fa2fe173c19a678eaaaffd33f37945e32bb1a97f7a11f866aad25ac0270d',
  'svg-net': '9dd009ec9983f2aeabe2d363bd13e160eab77887aba1d7f398683fc67d111e7d',
};

export function corpus(externalDir) {
  const inputs = new Map(Object.entries(authored));
  const templates = 'packages/core/src/web/app/components/dialogs/StampGenerator/templates';
  for (const name of readdirSync(templates, { recursive: true })
    .filter((s) => s.endsWith('.svg'))
    .sort()) {
    inputs.set('template-' + name.replaceAll(/[\\/]/g, '-').slice(0, -4), readFileSync(join(templates, name), 'utf8'));
  }
  for (const name of ['svg', 'gradient', 'bitmap']) {
    inputs.set('fixture-' + name, readFileSync(`apps/web/cypress/fixtures/${name}.svg`, 'utf8'));
  }
  if (externalDir) {
    for (const [name, hash] of Object.entries(external)) {
      const source = readFileSync(join(externalDir, name + '.svg'), 'utf8');
      if (digest(source) !== hash) throw new Error('Unexpected file digest: ' + name);
      inputs.set('export-' + name, source);
    }
  }
  return inputs;
}
