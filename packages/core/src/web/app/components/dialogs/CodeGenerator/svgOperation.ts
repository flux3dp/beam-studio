import { dpmm } from '@core/app/actions/beambox/constant';
import fontFuncs, { convertTextToPathByFontkit, getFontObj } from '@core/app/actions/beambox/font-funcs';
import NS from '@core/app/constants/namespaces';
import importSvgString from '@core/app/svgedit/operations/import/importSvgString';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import { tryWorkerBoolean } from '@core/helpers/swiftray-boolean/client';
import type { Operand } from '@core/helpers/swiftray-boolean/engine';
import type { GeneralFont } from '@core/interfaces/IFont';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

export function extractSvgTags(svgString: string, tag: string): string[] {
  const elements = new DOMParser().parseFromString(svgString, 'image/svg+xml').querySelectorAll(tag);

  return Array.from(elements).map(({ outerHTML }) => outerHTML);
}

function extractFontDetails(fontStyle: string): {
  fontFamily: string;
  fontSize: number;
  isBold: boolean;
  isItalic: boolean;
} {
  // JsBarcode writes the family after the size. Only the prefix contains
  // style flags, even when a family name also includes "Bold" or "Italic".
  const font = fontStyle.match(/font:\s*([^;]*?)((?:\d*\.)?\d+)(?:px|em|rem|pt)\s+([^;]+)/i);
  const isBold = /\bbold\b/i.test(font?.[1] ?? '');
  const isItalic = /\bitalic\b/i.test(font?.[1] ?? '');
  const fontSize = Number.parseFloat(font?.[2] ?? '') || 16;
  const fontFamily = font?.[3].trim() || 'Noto Sans';

  return { fontFamily, fontSize, isBold, isItalic };
}

function findMatchingFont(fontInfos: GeneralFont[], isBold: boolean, isItalic: boolean): GeneralFont {
  return (
    fontInfos.find(
      ({ postscriptName }) =>
        isBold === postscriptName.includes('Bold') && isItalic === postscriptName.includes('Italic'),
    ) || fontInfos[0]
  );
}

function preProcessTextTag(svgElement: SVGElement): SVGElement {
  const texts = svgElement.querySelectorAll('text');

  if (!texts.length) {
    return svgElement;
  }

  texts.forEach((text) => {
    const { fontFamily, fontSize, isBold, isItalic } = extractFontDetails(
      text.getAttribute('style') ?? 'font: 20px Noto Sans',
    );
    const fonts: GeneralFont[] = fontFuncs.requestFontsOfTheFontFamily(fontFamily);
    const font = findMatchingFont(fonts, isBold, isItalic);

    text.setAttribute('font-family', `'${font.family}'`);
    text.setAttribute('font-size', fontSize.toString());
    text.setAttribute('font-style', isItalic ? 'italic' : 'normal');
    text.setAttribute('font-weight', font.weight.toString());
    text.setAttribute('font-postscript', font.postscriptName);
    text.removeAttribute('style');
  });

  return svgElement;
}

function getTranslateValues(transform: string): { x: number; y: number } {
  const match = transform.match(/translate\(([^,]+),?\s*([^)]+)?\)/);

  if (match) {
    const x = Number.parseFloat(match[1]);
    // default to 0 if missing
    const y = match[2] ? Number.parseFloat(match[2]) : 0;

    return { x, y };
  }

  return { x: 0, y: 0 };
}

// Only the generators' plain filled paths are already in viewBox coordinates.
// Keep transforms, styling and other unsupported SVG features on the Paper route.
const codeOperand = (path: SVGPathElement): null | Operand => {
  const d = path.getAttribute('d');
  const rule = path.getAttribute('fill-rule') ?? 'nonzero';

  if (!d || path.childElementCount || (rule !== 'nonzero' && rule !== 'evenodd')) return null;

  if (path.getAttributeNames().some((name) => !['d', 'fill', 'fill-rule', 'shape-rendering', 'xmlns'].includes(name))) {
    return null;
  }

  return { d, evenOdd: rule === 'evenodd', matrix: [1, 0, 0, 1, 0, 0] };
};

async function subtractCode(background: SVGPathElement, code: SVGPathElement, plain: boolean) {
  const base = plain && codeOperand(background);
  const cutout = plain && codeOperand(code);

  if (base && cutout) {
    const d = await tryWorkerBoolean({ mode: 'diff', operands: [base, cutout] });

    if (d !== null) return d;
  }

  const serializer = new XMLSerializer();

  return (
    svgCanvas.pathActions.booleanOperation(
      serializer.serializeToString(background),
      serializer.serializeToString(code),
      2,
    ) ?? ''
  );
}

/* Barcode */
async function getDFromBarcodeSvgElement(svgElement: SVGElement, captions?: string[]) {
  const ds = Array.of<string>();

  preProcessTextTag(svgElement);

  const name = svgElement.querySelector('text')?.getAttribute('font-postscript');
  const fontObj = name && !captions ? await getFontObj(fontFuncs.getFontOfPostscriptName(name)) : undefined;

  svgElement.querySelectorAll('g').forEach((g) => {
    const transform = getTranslateValues(g.getAttribute('transform') ?? '');

    // The single exported path has no parent groups. Preserve every group's
    // origin (EAN/UPC use separate groups for guard bars and digit runs).
    g.removeAttribute('transform');
    g.querySelectorAll('rect').forEach((rect) => {
      rect.setAttribute('x', String(Number(rect.getAttribute('x')) + transform.x));
      rect.setAttribute('y', String(Number(rect.getAttribute('y')) + transform.y));

      const { path } = svgCanvas.convertToPath(rect, true);

      ds.push(path.getAttribute('d') ?? '');
    });

    g.querySelectorAll('text').forEach((text) => {
      const { textContent } = text;

      if (!textContent) {
        return;
      }

      const tspan = document.createElementNS(NS.SVG, 'tspan');

      tspan.setAttribute('x', String(Number(text.getAttribute('x')) + transform.x));
      tspan.setAttribute('y', String(Number(text.getAttribute('y')) + transform.y));
      tspan.textContent = textContent;

      text.textContent = '';
      text.appendChild(tspan);

      if (captions) {
        // JsBarcode uses one SVG unit per mm. Store editable metrics in canvas
        // units and cancel the import scale so later font edits use the same unit.
        text.setAttribute('font-size', String(Number(text.getAttribute('font-size')) * dpmm));
        text.setAttribute('transform', `scale(${1 / dpmm})`);
        tspan.setAttribute('x', String(Number(tspan.getAttribute('x')) * dpmm));
        tspan.setAttribute('y', String(Number(tspan.getAttribute('y')) * dpmm));
        text.setAttribute('x', tspan.getAttribute('x')!);
        text.setAttribute('y', tspan.getAttribute('y')!);
        text.setAttribute('fill', 'black');
        captions.push(new XMLSerializer().serializeToString(text));

        return;
      }

      const outline = convertTextToPathByFontkit(text, fontObj, false);

      if (!outline?.d) throw new Error('Unable to outline barcode caption');

      ds.push(String(outline.d));
    });
  });

  return ds.filter(Boolean).join(' ');
}

async function getSubtractedDFromBarcodeSvgElement(svgElement: SVGElement) {
  // The preview is zoomed with a CSS transform. Bars are in SVG units.
  const [, , viewWidth, viewHeight] =
    svgElement
      .getAttribute('viewBox')
      ?.trim()
      .split(/[\s,]+/)
      .map(Number) ?? [];
  const width = viewWidth || Number.parseFloat(svgElement.getAttribute('width') ?? '');
  const height = viewHeight || Number.parseFloat(svgElement.getAttribute('height') ?? '');

  if (!(width > 0 && height > 0 && Number.isFinite(width + height))) throw new Error('Invalid barcode size');

  const backgroundPath = document.createElementNS(NS.SVG, 'path');

  backgroundPath.setAttribute('fill', 'black');
  backgroundPath.setAttribute('d', `M0 0h${width}v${height}H0z`);

  // JsBarcode emits one translate(x, y) per group. Capture eligibility before
  // getDFromBarcodeSvgElement bakes these translations into the bars and caption.
  const rootTransform = svgElement.style.transform;
  const plain =
    !svgElement.matches('[transform], [mask], [clip-path]') &&
    (!rootTransform || /^translate\(0(?:px)?(?:,\s*0(?:px)?)?\)$/.test(rootTransform)) &&
    !svgElement.querySelector('g g, [transform]:not(g), [style*="transform"], [clip-path], [mask]') &&
    Array.from(svgElement.querySelectorAll('g[transform]')).every((g) =>
      /^translate\(\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\)$/.test(g.getAttribute('transform')!),
    );
  const d = await getDFromBarcodeSvgElement(svgElement);
  const codePath = document.createElementNS(NS.SVG, 'path');

  codePath.setAttribute('fill', 'black');
  codePath.setAttribute('d', d);

  return subtractCode(backgroundPath, codePath, plain);
}

export async function importBarcodeSvgElement(
  svgElement: SVGElement,
  isInvert: boolean,
  opts?: Partial<{ batchCmd: IBatchCommand; editableCaption: boolean; hidden: boolean }>,
): Promise<SVGElement> {
  // Variable barcodes must regenerate as a whole. Inverted captions are holes in the background.
  const captions = opts?.editableCaption && !isInvert ? ([] as string[]) : undefined;
  const width = (svgElement.getAttribute('width') ?? '').replace('px', 'mm');
  const height = (svgElement.getAttribute('height') ?? '').replace('px', 'mm');
  const viewBox = svgElement.getAttribute('viewBox') ?? '';
  const d = isInvert
    ? await getSubtractedDFromBarcodeSvgElement(svgElement)
    : await getDFromBarcodeSvgElement(svgElement, captions);
  const svgString = `<svg width="${width}" height="${height}" viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">
  <path d="${d}" fill="black" fill-opacity="1"></path>${captions?.join('') ?? ''}</svg>`;

  const newElements = await importSvgString(svgString, {
    hidden: opts?.hidden,
    parentCmd: opts?.batchCmd,
    removeDefaultLayer: !opts?.hidden,
    type: 'layer',
  });

  console.assert(newElements.length === 1, 'Expected importBarcodeSvgElement import to return one element');

  return newElements[0];
}

/* QR Code */
async function handleQrCodeInvertColor(svgElement: SVGElement): Promise<string> {
  const size = svgElement.getAttribute('viewBox')?.split(' ')[2];
  const svg = document.createElementNS(NS.SVG, 'svg');

  svg.setAttribute('xmlns', NS.SVG);
  svg.setAttribute('height', '1000');
  svg.setAttribute('width', '1000');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);

  // The generator can rerender while the worker runs. The fallback must subtract
  // the same paths the user submitted, even if the live QR value has changed.
  const source = svgElement.cloneNode(true) as SVGElement;
  const [backgroundPath, codePath] = source.querySelectorAll('path');
  const plain =
    source.children.length === 2 &&
    backgroundPath?.parentNode === source &&
    codePath?.parentNode === source &&
    !source.matches('[transform], [fill-rule], [mask], [clip-path]') &&
    !source.style.transform &&
    !source.style.fillRule;
  const subtractedD = await subtractCode(backgroundPath, codePath, plain);
  const path = document.createElementNS(NS.SVG, 'path');

  path.setAttribute('fill', 'black');
  path.setAttribute('d', subtractedD);

  svg.appendChild(path);

  const svgString = new XMLSerializer().serializeToString(svg);

  svg.remove();

  return svgString;
}

export async function importQrCodeSvgElement(
  svgElement: SVGElement,
  isInvert: boolean,
  opts?: Partial<{ batchCmd: IBatchCommand; hidden: boolean }>,
): Promise<SVGElement> {
  // Remove transparent background in normal QR code
  svgElement.querySelector('[fill="transparent"]')?.remove();

  const svgString = isInvert
    ? await handleQrCodeInvertColor(svgElement)
    : new XMLSerializer().serializeToString(svgElement);

  const newElements = await importSvgString(svgString, {
    hidden: opts?.hidden,
    parentCmd: opts?.batchCmd,
    removeDefaultLayer: !opts?.hidden,
    type: 'layer',
  });

  console.assert(newElements.length === 1, 'Expected importQrCodeSvgElement import to return one element');

  return newElements[0];
}
