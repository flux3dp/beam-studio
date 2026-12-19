// Pins what the code generator's svgOperation sends to the canvas: helpers/variableText.tsx regenerates
// codes through the same functions, so their output must stay the same for the same inputs.
const mockImportSvgString = jest.fn();

jest.mock(
  '@core/app/svgedit/operations/import/importSvgString',
  () =>
    (...args: unknown[]) =>
      mockImportSvgString(...args),
);

const mockTryWorkerBoolean = jest.fn();

jest.mock('@core/helpers/swiftray-boolean/client', () => ({
  tryWorkerBoolean: (...args: unknown[]) => mockTryWorkerBoolean(...args),
}));

const mockBooleanOperation = jest.fn();
const mockConvertToPath = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (globalSVG: unknown) => void) =>
    callback({
      Canvas: {
        convertToPath: (...args: unknown[]) => mockConvertToPath(...args),
        pathActions: { booleanOperation: (...args: unknown[]) => mockBooleanOperation(...args) },
      },
    }),
}));

const mockRequestFonts = jest.fn();
const mockGetFontObj = jest.fn();
const mockConvertTextToPathByFontkit = jest.fn();

jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  __esModule: true,
  convertTextToPathByFontkit: (...args: unknown[]) => mockConvertTextToPathByFontkit(...args),
  default: {
    getFontOfPostscriptName: jest.fn(),
    requestFontsOfTheFontFamily: (family: string) => {
      mockRequestFonts(family);

      return [{ family, postscriptName: 'NotoSans-Regular', weight: 400 }];
    },
  },
  getFontObj: (...args: unknown[]) => mockGetFontObj(...args),
}));

import { importBarcodeSvgElement, importQrCodeSvgElement } from './svgOperation';

const NS_SVG = 'http://www.w3.org/2000/svg';

const createQrSvg = (bgColor = 'transparent', color = 'black'): SVGSVGElement => {
  const svg = document.createElementNS(NS_SVG, 'svg');

  svg.setAttribute('height', '1000');
  svg.setAttribute('width', '1000');
  svg.setAttribute('viewBox', '0 0 21 21');
  svg.innerHTML = `<path fill="${bgColor}" d="M0,0 h21v21H0z"></path><path fill="${color}" d="M0 0h7v7H0z"></path>`;

  return svg;
};

const createBarcodeSvg = (): SVGSVGElement => {
  const svg = document.createElementNS(NS_SVG, 'svg');

  svg.setAttribute('height', '120px');
  svg.setAttribute('width', '222px');
  svg.setAttribute('viewBox', '0 0 222 120');
  svg.innerHTML =
    '<g transform="translate(10, 10)"><rect x="0" y="0" width="4" height="100"></rect>' +
    '<text style="font: 20px Noto Sans" x="101" y="122">123</text></g>';

  return svg;
};

describe('test svgOperation output', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockImportSvgString.mockResolvedValue(['imported']);
    mockTryWorkerBoolean.mockResolvedValue(null);
  });

  it('imports a QR code unchanged except for the transparent background', async () => {
    const result = await importQrCodeSvgElement(createQrSvg(), false);

    expect(result).toBe('imported');
    expect(mockTryWorkerBoolean).not.toHaveBeenCalled();
    expect(mockImportSvgString).toHaveBeenCalledTimes(1);
    expect(mockImportSvgString).toHaveBeenCalledWith(
      '<svg xmlns="http://www.w3.org/2000/svg" height="1000" width="1000" viewBox="0 0 21 21"><path fill="black" d="M0 0h7v7H0z"/></svg>',
      { hidden: undefined, parentCmd: undefined, removeDefaultLayer: true, type: 'layer' },
    );
  });

  it('keeps the inverted QR paths in background-first order with their own winding rules', async () => {
    const svg = createQrSvg('black', 'white');
    const code = svg.querySelectorAll('path')[1];
    const d = 'M0 0H21V21H0ZM1 1V6H6V1Z';

    code.setAttribute('fill-rule', 'evenodd');
    code.setAttribute('shape-rendering', 'crispEdges');
    mockTryWorkerBoolean.mockResolvedValue(d);
    await importQrCodeSvgElement(svg, true);

    expect(mockTryWorkerBoolean).toHaveBeenCalledWith({
      mode: 'diff',
      operands: [
        { d: 'M0,0 h21v21H0z', evenOdd: false, matrix: [1, 0, 0, 1, 0, 0] },
        { d: 'M0 0h7v7H0z', evenOdd: true, matrix: [1, 0, 0, 1, 0, 0] },
      ],
    });
    expect(mockBooleanOperation).not.toHaveBeenCalled();
    expect(mockImportSvgString.mock.calls[0][0]).toContain(`<path fill="black" d="${d}"/>`);
  });

  it('accepts an empty subtraction without retrying in Paper', async () => {
    mockTryWorkerBoolean.mockResolvedValue('');
    await importQrCodeSvgElement(createQrSvg('black', 'white'), true);
    expect(mockBooleanOperation).not.toHaveBeenCalled();
    expect(mockImportSvgString.mock.calls[0][0]).toContain('<path fill="black" d=""/>');
  });

  it.each([
    ['transform', 'scale(2)'],
    ['style', 'transform: translateX(3px)'],
    ['clip-path', 'url(#clip)'],
  ])('keeps an unsupported QR %s on the original Paper route', async (key, value) => {
    const svg = createQrSvg('black', 'white');

    svg.querySelectorAll('path')[1].setAttribute(key, value);
    mockBooleanOperation.mockReturnValue('M2 2z');
    await importQrCodeSvgElement(svg, true);

    expect(mockTryWorkerBoolean).not.toHaveBeenCalled();
    expect(mockBooleanOperation).toHaveBeenCalledWith(
      expect.any(String),
      expect.stringContaining(`${key}="${value}"`),
      2,
    );
    expect(mockImportSvgString.mock.calls[0][0]).toContain('d="M2 2z"');
  });

  it('falls back on an unavailable engine when importing an inverted QR code', async () => {
    mockBooleanOperation.mockReturnValue('M1 1z');

    const batchCmd = { id: 'batch' } as any;

    const svg = createQrSvg('black', 'white');

    mockTryWorkerBoolean.mockImplementationOnce(async () => {
      svg.querySelectorAll('path')[1].setAttribute('d', 'M9 9Z');

      return null;
    });
    await importQrCodeSvgElement(svg, true, { batchCmd, hidden: true });

    expect(mockTryWorkerBoolean).toHaveBeenCalledTimes(1);
    expect(mockBooleanOperation).toHaveBeenCalledWith(
      '<path xmlns="http://www.w3.org/2000/svg" fill="black" d="M0,0 h21v21H0z"/>',
      '<path xmlns="http://www.w3.org/2000/svg" fill="white" d="M0 0h7v7H0z"/>',
      2,
    );
    // jsdom serializes the namespace twice; a browser writes it once
    expect(mockImportSvgString).toHaveBeenCalledWith(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns="http://www.w3.org/2000/svg" height="1000" width="1000" viewBox="0 0 21 21"><path fill="black" d="M1 1z"/></svg>',
      { hidden: true, parentCmd: batchCmd, removeDefaultLayer: false, type: 'layer' },
    );
  });

  const invertedBarcode = () => {
    const svg = createBarcodeSvg();
    const path = document.createElementNS(NS_SVG, 'path');

    svg.setAttribute('style', 'transform: translate(0,0)');
    svg.getBoundingClientRect = () => ({ height: 120, width: 222 }) as DOMRect;
    svg.querySelector('rect')!.getBBox = () => ({ x: 0, y: 0 }) as DOMRect;
    path.setAttribute('d', 'M10 10h4v100h-4z');
    mockConvertToPath.mockReturnValue({ path });
    // The inner contour runs in the opposite direction and remains filled after subtraction.
    mockConvertTextToPathByFontkit.mockReturnValue({ d: 'M20 20H30V35H20ZM22 22V33H28V22Z' });

    return svg;
  };

  it('does not import bars alone when an inverted caption has no outline', async () => {
    const svg = invertedBarcode();

    mockConvertTextToPathByFontkit.mockReturnValueOnce(null);

    await expect(importBarcodeSvgElement(svg, true)).rejects.toThrow('Unable to outline barcode caption');
    expect(mockImportSvgString).not.toHaveBeenCalled();
    expect(mockTryWorkerBoolean).not.toHaveBeenCalled();
  });

  it('uses the intrinsic barcode dimensions for inverse fill at 50 percent preview zoom', async () => {
    const svg = invertedBarcode();

    svg.getBoundingClientRect = () => ({ height: 60, width: 111 }) as DOMRect;
    await importBarcodeSvgElement(svg, true);
    expect(mockTryWorkerBoolean.mock.calls[0][0].operands[0].d).toBe('M0 0h222v120H0z');
  });

  it('keeps submitted barcode dimensions when the preview changes during subtraction', async () => {
    const svg = invertedBarcode();

    mockTryWorkerBoolean.mockImplementationOnce(async () => {
      svg.setAttribute('viewBox', '0 0 350 200');
      svg.setAttribute('width', '350px');

      return 'M0 0H222V120Z';
    });
    await importBarcodeSvgElement(svg, true);
    expect(mockImportSvgString.mock.calls[0][0]).toContain('width="222mm" height="120mm" viewBox="0 0 222 120"');
  });

  it('preserves fractional barcode type size in the editable caption', async () => {
    const svg = invertedBarcode();

    svg.querySelector('text')!.setAttribute('style', 'font: 12.5px Noto Sans');
    await importBarcodeSvgElement(svg, false, { editableCaption: true });
    expect(mockImportSvgString.mock.calls[0][0]).toContain('font-size="125"');
    expect(mockImportSvgString.mock.calls[0][0]).toContain('transform="scale(0.1)"');
    expect(mockRequestFonts).toHaveBeenCalledWith('Noto Sans');
  });

  it('does not interpret a family name containing Italic as a style instruction', async () => {
    const svg = invertedBarcode();

    svg.querySelector('text')!.setAttribute('style', 'font: 20px Italiana Italic');
    await importBarcodeSvgElement(svg, false, { editableCaption: true });
    expect(mockRequestFonts).toHaveBeenCalledWith('Italiana Italic');
    expect(mockImportSvgString.mock.calls[0][0]).toContain('font-style="normal"');
  });

  it('subtracts positioned bars and caption outlines with nonzero winding in one hidden import', async () => {
    const svg = invertedBarcode();
    const d = 'M0 0H222V120H0ZM10 10V110H14V10ZM20 20V35H30V20ZM22 22H28V33H22Z';

    mockTryWorkerBoolean.mockResolvedValue(d);
    await importBarcodeSvgElement(svg, true, { editableCaption: true, hidden: true });

    expect(svg.querySelector('rect')).toHaveAttribute('x', '10');
    expect(svg.querySelector('rect')).toHaveAttribute('y', '10');
    expect(mockTryWorkerBoolean).toHaveBeenCalledWith({
      mode: 'diff',
      operands: [
        { d: 'M0 0h222v120H0z', evenOdd: false, matrix: [1, 0, 0, 1, 0, 0] },
        { d: 'M10 10h4v100h-4z M20 20H30V35H20ZM22 22V33H28V22Z', evenOdd: false, matrix: [1, 0, 0, 1, 0, 0] },
      ],
    });
    expect(mockBooleanOperation).not.toHaveBeenCalled();
    expect(mockImportSvgString).toHaveBeenCalledWith(
      expect.stringContaining(`<path d="${d}" fill="black" fill-opacity="1"></path></svg>`),
      expect.objectContaining({ hidden: true, removeDefaultLayer: false }),
    );
  });

  it.each(['translate(10, 10)', 'rotate(90)'])(
    'keeps the Paper fallback for barcode groups with %s',
    async (transform) => {
      const svg = invertedBarcode();

      svg.querySelector('g')!.setAttribute('transform', transform);
      mockBooleanOperation.mockReturnValue('M2 2z');
      await importBarcodeSvgElement(svg, true);

      expect(mockTryWorkerBoolean).toHaveBeenCalledTimes(transform === 'rotate(90)' ? 0 : 1);
      expect(mockBooleanOperation).toHaveBeenCalledWith(
        expect.stringContaining('d="M0 0h222v120H0z"'),
        expect.stringContaining('d="M10 10h4v100h-4z M20 20H30V35H20ZM22 22V33H28V22Z"'),
        2,
      );
      expect(mockImportSvgString.mock.calls[0][0]).toContain('d="M2 2z"');
    },
  );

  it('keeps a regular caption as positioned text and escapes the content', async () => {
    const path = document.createElementNS(NS_SVG, 'path');
    const svg = createBarcodeSvg();

    svg.querySelector('text')!.textContent = 'A & B';
    path.setAttribute('d', 'M10 10h4v100h-4z');
    mockConvertToPath.mockReturnValue({ path });
    await importBarcodeSvgElement(svg, false, { editableCaption: true });

    const doc = new DOMParser().parseFromString(mockImportSvgString.mock.calls[0][0], 'image/svg+xml');

    expect(doc.querySelector('text')?.textContent).toBe('A & B');
    expect(doc.querySelector('tspan')?.getAttribute('x')).toBe('1110');
    expect(doc.querySelector('tspan')?.getAttribute('y')).toBe('1320');
    expect(doc.querySelector('path')?.getAttribute('d')).toBe('M10 10h4v100h-4z');
    expect(mockConvertTextToPathByFontkit).not.toHaveBeenCalled();
    expect(mockTryWorkerBoolean).not.toHaveBeenCalled();
  });

  it('imports a barcode as one path at 1 px = 1 mm', async () => {
    const path = document.createElementNS(NS_SVG, 'path');

    path.setAttribute('d', 'M10 10h4v100h-4z');
    mockConvertToPath.mockReturnValue({ path });
    mockConvertTextToPathByFontkit.mockReturnValue({ d: 'M100 120z' });

    await importBarcodeSvgElement(createBarcodeSvg(), false);

    expect(mockImportSvgString).toHaveBeenCalledWith(
      `<svg width="222mm" height="120mm" viewBox="0 0 222 120" xmlns="http://www.w3.org/2000/svg">
  <path d="M10 10h4v100h-4z M100 120z" fill="black" fill-opacity="1"></path></svg>`,
      { hidden: undefined, parentCmd: undefined, removeDefaultLayer: true, type: 'layer' },
    );
  });

  it('preserves each EAN group origin when flattening non-inverted bars', async () => {
    const svg = createBarcodeSvg();

    svg.querySelector('text')!.remove();
    svg.innerHTML += '<g transform="translate(194, 10)"><rect x="2" y="0" width="2" height="100"/></g>';
    mockConvertToPath.mockImplementation((rect: SVGRectElement) => {
      const path = document.createElementNS(NS_SVG, 'path');

      path.setAttribute('d', `M${rect.getAttribute('x')} ${rect.getAttribute('y')}v100`);

      return { path };
    });

    await importBarcodeSvgElement(svg, false);

    expect(mockImportSvgString.mock.calls[0][0]).toContain('d="M10 10v100 M196 10v100"');
    expect(svg.querySelector('rect')).toHaveAttribute('x', '10');
  });
});
