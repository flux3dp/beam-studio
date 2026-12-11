import { outlineText } from './outlineText';

jest.mock('@core/app/actions/beambox/font-funcs', () => ({}));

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
