import { getCurText } from '@core/app/svgedit/text/textedit/curText';
import { getFontSize } from '@core/app/svgedit/text/textedit/getters';

interface Point {
  x: number;
  y: number;
}

// A guide compares rectangles, never the interior of an arbitrary path. For a large
// array or overlapping artwork there is no unambiguous frame, so keep the work area.
export const artworkCandidates = (content: SVGSVGElement): SVGGraphicsElement[] => {
  const elements = content.querySelectorAll<SVGGraphicsElement>(
    ':scope > g.layer > rect:not([data-imageborder]), :scope > g.layer > use[data-svg="true"]',
  );

  return elements.length <= 64 ? Array.from(elements) : [];
};

const artworkBounds = (element: SVGGraphicsElement) => {
  const matrix = element.getScreenCTM();

  if (!matrix || matrix.b || matrix.c || getComputedStyle(element).visibility !== 'visible') return null;

  const rect = element.getBoundingClientRect();

  return rect.width && rect.height ? rect : null;
};

const findArtwork = (candidates: SVGGraphicsElement[], { x, y }: Point) => {
  let match: null | SVGGraphicsElement = null;

  for (const element of candidates) {
    const rect = artworkBounds(element);

    if (!rect || x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;

    if (match) return null;

    match = element;
  }

  return match;
};

const extendsBeyond = (bounds: DOMRect, frame: DOMRect) =>
  bounds.left < frame.left || bounds.top < frame.top || bounds.right > frame.right || bounds.bottom > frame.bottom;

export const measurePlacement = (
  content: SVGSVGElement,
  bed: Element,
  text: null | SVGTextElement,
  pointer: null | Point,
  candidates: SVGGraphicsElement[],
  pinned: null | SVGGraphicsElement,
) => {
  if (
    !content.isConnected ||
    (text &&
      (!content.contains(text) ||
        text.matches('[data-textpath], [data-fit-text], [data-params-label], [data-verti="true"]') ||
        text.querySelector('textPath')))
  ) {
    return null;
  }

  const matrix = (text ?? content).getScreenCTM();

  if (!matrix || !(matrix.a * matrix.d - matrix.b * matrix.c)) return null;

  // Chromium may return a legacy SVGMatrix without DOMMatrix.transformPoint().
  const x = Number(text?.getAttribute('x'));
  const y = Number(text?.getAttribute('y'));
  const start = text
    ? { x: matrix.a * x + matrix.c * y + matrix.e, y: matrix.b * x + matrix.d * y + matrix.f }
    : pointer;

  if (!start || !Number.isFinite(start.x + start.y)) return null;

  const artwork = pinned ?? findArtwork(candidates, start);
  const frame = artwork && artworkBounds(artwork);
  const bounds = text?.textContent ? text.getBoundingClientRect() : null;
  const em = text ? getFontSize(text) : getCurText().font_size;
  const width = bounds && text ? text.getBBox().width : em * 2;
  const end = { x: start.x + width * matrix.a, y: start.y + width * matrix.b };
  const caret = bounds ? null : { x: start.x - em * matrix.c, y: start.y - em * matrix.d };
  const outsideBed = !!bounds && extendsBeyond(bounds, bed.getBoundingClientRect());
  const overflow = outsideBed || Boolean(bounds && frame && extendsBeyond(bounds, frame));

  return { artwork, bounds, caret, end, frame, outsideBed, overflow, start };
};
