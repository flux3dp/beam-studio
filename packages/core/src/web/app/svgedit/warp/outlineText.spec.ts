import { outlineText } from './outlineText';

jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  __esModule: true,
  convertTextToPathByFontkit: () => ({ d: 'M1 2L5 6' }),
  default: { getFontOfPostscriptName: (name: string) => ({ postscriptName: name }) },
  getFontObj: async () => ({ hasGlyphForCodePoint: () => true }),
}));

test.each(['fill="red"', 'font-weight="700"', 'rotate="45"', 'lengthAdjust="spacingAndGlyphs"'])(
  'rejects per-span appearance before resolving a font: %s',
  async (attr) => {
    const doc = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg"><text><tspan x="0" y="10">A</tspan><tspan ' +
        attr +
        '>B</tspan></text></svg>',
      'image/svg+xml',
    );

    await expect(outlineText(doc.querySelector('text')!)).rejects.toThrow('Unsupported text layout');
  },
);

test('outlines text after setElementsColor marks each span with the parent vector effect', async () => {
  const doc = new DOMParser().parseFromString(
    '<svg xmlns="http://www.w3.org/2000/svg"><text x="120" y="200" fill="#333333" stroke="#333333" stroke-width="2" style="pointer-events:inherit" data-ratiofixed="true" font-family="Montserrat" font-postscript="Montserrat-Medium" font-size="80" xml:space="preserve" vector-effect="non-scaling-stroke" fill-opacity="1"><tspan x="120" y="200.00" vector-effect="non-scaling-stroke">Beam Studio</tspan></text></svg>',
    'image/svg+xml',
  );
  const fonts = Object.getOwnPropertyDescriptor(document, 'fonts');

  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: Promise.resolve() } });
  try {
    const text = doc.querySelector('text')!;

    await expect(outlineText(text)).resolves.toBe('M1 2L5 6');
    text.setAttribute('data-verti', 'true');
    text.querySelector('tspan')!.setAttribute('letter-spacing', '0');
    await expect(outlineText(text)).resolves.toBe('M1 2L5 6');
    text.querySelector('tspan')!.setAttribute('letter-spacing', '1em');
    await expect(outlineText(text)).rejects.toThrow('Unsupported text layout');
  } finally {
    if (fonts) Object.defineProperty(document, 'fonts', fonts);
    else Reflect.deleteProperty(document, 'fonts');
  }
});
