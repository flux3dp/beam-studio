import { definitionReferences } from './definitionReferences';

it('collects references from styles, attributes and SVG 2 and legacy gradient links without reading raster data', () => {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
    <defs>
      <linearGradient id="child" href="#base"/>
      <radialGradient id="old" xlink:href="#child"/>
      <style>.cut {clip-path: url( "#clip" )}</style>
    </defs>
    <g style="filter: url('#offset');fill:url(#old)" stroke="url(#outline)"/>
    <path filter="url(#offset)" mask="url(#alpha)"/>
    <image href="data:image/svg+xml,url(#notAReference)"/>
  </svg>`;
  const root = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;

  expect(definitionReferences(root)).toEqual(new Set(['alpha', 'clip', 'old', 'base', 'child', 'outline', 'offset']));
});
