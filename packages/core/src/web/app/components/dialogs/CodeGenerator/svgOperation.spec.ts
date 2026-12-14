// Pins what the code generator's svgOperation sends to the canvas: helpers/variableText.tsx regenerates
// codes through the same functions, so their output must stay the same for the same inputs.
const mockImportSvgString = jest.fn();

jest.mock('@core/app/svgedit/operations/import/importSvgString', () => ({
  __esModule: true,
  default: (...args: unknown[]) => mockImportSvgString(...args),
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

const mockGetFontObj = jest.fn();
const mockConvertTextToPathByFontkit = jest.fn();

jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  __esModule: true,
  convertTextToPathByFontkit: (...args: unknown[]) => mockConvertTextToPathByFontkit(...args),
  default: {
    getFontOfPostscriptName: jest.fn(),
    requestFontsOfTheFontFamily: () => [{ family: 'Noto Sans', postscriptName: 'NotoSans-Regular', weight: 400 }],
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
  });

  it('imports a QR code unchanged except for the transparent background', async () => {
    const result = await importQrCodeSvgElement(createQrSvg(), false);

    expect(result).toBe('imported');
    expect(mockImportSvgString).toHaveBeenCalledTimes(1);
    expect(mockImportSvgString).toHaveBeenCalledWith(
      '<svg xmlns="http://www.w3.org/2000/svg" height="1000" width="1000" viewBox="0 0 21 21"><path fill="black" d="M0 0h7v7H0z"/></svg>',
      { hidden: undefined, parentCmd: undefined, removeDefaultLayer: true, type: 'layer' },
    );
  });

  it('imports an inverted QR code as the background minus the code', async () => {
    mockBooleanOperation.mockReturnValue('M1 1z');

    const batchCmd = { id: 'batch' } as any;

    await importQrCodeSvgElement(createQrSvg('black', 'white'), true, { batchCmd, hidden: true });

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

  it('keeps a regular caption as positioned text and escapes the content', async () => {
    const path = document.createElementNS(NS_SVG, 'path');
    const svg = createBarcodeSvg();

    svg.querySelector('text')!.textContent = 'A & B';
    path.setAttribute('d', 'M10 10h4v100h-4z');
    mockConvertToPath.mockReturnValue({ path });
    await importBarcodeSvgElement(svg, false, { editableCaption: true });

    const doc = new DOMParser().parseFromString(mockImportSvgString.mock.calls[0][0], 'image/svg+xml');

    expect(doc.querySelector('text')?.textContent).toBe('A & B');
    expect(doc.querySelector('tspan')?.getAttribute('x')).toBe('111');
    expect(doc.querySelector('tspan')?.getAttribute('y')).toBe('132');
    expect(doc.querySelector('path')?.getAttribute('d')).toBe('M10 10h4v100h-4z');
    expect(mockConvertTextToPathByFontkit).not.toHaveBeenCalled();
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
});
