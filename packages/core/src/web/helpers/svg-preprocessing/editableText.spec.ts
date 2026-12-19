import { prepareEditableText } from './editableText';

const label = (body: string) =>
  new DOMParser()
    .parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg"><g font-size="10"><text x="7" y="12">${body}</text></g></svg>`,
      'image/svg+xml',
    )
    .querySelector('text')!;

it('converts simple spans to editable text without interpreting escaped XML', () => {
  const text = label('   A <tspan>&lt;B&gt;</tspan>   C  ');

  expect(prepareEditableText(text)).toBe(true);
  expect(text.textContent).toBe('A <B> C');
  expect(text.childElementCount).toBe(0);
});

it.each(['dy="1.2em"', 'dy="12"', 'y="24"'])('retains regular lines with %s', (position) => {
  const text = label(`<tspan x="7">A</tspan><tspan x="7" ${position}>B</tspan>`);

  expect(prepareEditableText(text)).toBe(true);
  expect(text.textContent).toBe('A\nB');
  expect(text.getAttribute('data-line-spacing')).toBe('1.2');
});

it.each([
  'A<tspan fill="red">B</tspan>',
  '<textPath href="#path">A</textPath>',
  '<tspan x="7">A</tspan><tspan x="8" dy="1em">B</tspan>',
])('leaves complex layout intact for outlining, %s', (body) => {
  const text = label(body);
  const original = text.outerHTML;

  expect(prepareEditableText(text)).toBe(false);
  expect(text.outerHTML).toBe(original);
});

it('recognizes exported line metadata and an explicit zero offset on the first line', () => {
  const text = label('<tspan id="line1" x="7" dy="0">One</tspan><tspan class="line" x="7" dy="1.25em">Two</tspan>');

  expect(prepareEditableText(text)).toBe(true);
  expect(text.textContent).toBe('One\nTwo');
  expect(text.getAttribute('data-line-spacing')).toBe('1.25');
});

it('retains a local guide and its start offset on an editable label', () => {
  const text = label('  <textPath href="#guide" startOffset="50%">  A   B </textPath> ');
  const guide = text.ownerDocument.createElementNS(text.namespaceURI, 'path');

  guide.id = 'guide';
  guide.setAttribute('d', 'M0 50 Q60 0 120 50');
  text.before(guide);
  text.removeAttribute('x');
  text.removeAttribute('y');
  expect(prepareEditableText(text)).toBe(true);
  expect(text.firstElementChild?.getAttribute('startOffset')).toBe('50%');
  expect(text.firstElementChild?.getAttribute('href')).toBe('#guide');
  expect(text.textContent).toBe('A B');
});

it('respects inherited xml:space and a local reset', () => {
  const text = label('   A   B  ');

  text.parentElement!.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
  expect(prepareEditableText(text)).toBe(true);
  expect(text.textContent).toBe('   A   B  ');
  text.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'default');
  expect(prepareEditableText(text)).toBe(true);
  expect(text.textContent).toBe('A B');
});

it.each(['25.4mm', '2.54cm', '1in', '6pc', '72pt'])('measures baseline spacing against a %s font size', (size) => {
  const text = label('<tspan x="7">A</tspan><tspan x="7" dy="18">B</tspan>');

  text.parentElement!.setAttribute('font-size', size);
  expect(prepareEditableText(text)).toBe(true);
  expect(Number(text.getAttribute('data-line-spacing'))).toBeCloseTo(0.25);
});

it('leaves positioned lines with a first-character shift for individual run measurement', () => {
  const text = label('<tspan x="25" y="35">AB</tspan><tspan x="25" dy="10">CD</tspan>');

  text.setAttribute('dx', '10');
  expect(prepareEditableText(text)).toBe(false);
  expect(text.childElementCount).toBe(2);
});

it.each([
  ['120%', 'start', 'M0 0H50', false],
  ['120%', 'end', 'M0 0H50', true],
  ['120%', 'start', 'M0 0H50Z', true],
  ['99%', 'start', 'M0 0H50', true],
] as const)('checks label visibility at %s with %s anchor on %s', (offset, anchor, d, visible) => {
  const text = label(`<textPath href="#guide" startOffset="${offset}">ART</textPath>`);
  const guide = text.ownerDocument.createElementNS(text.namespaceURI, 'path');

  guide.id = 'guide';
  guide.setAttribute('d', d);
  text.before(guide);
  text.removeAttribute('x');
  text.removeAttribute('y');
  text.setAttribute('text-anchor', anchor);
  expect(prepareEditableText(text)).toBe(true);
  expect(text.isConnected).toBe(visible);
  expect(guide.isConnected).toBe(true);
});
