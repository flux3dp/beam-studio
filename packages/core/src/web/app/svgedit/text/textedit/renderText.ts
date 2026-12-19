import ObjectPanelController from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelController';
import NS from '@core/app/constants/namespaces';
import selector from '@core/app/svgedit/selector';
import textActions from '@core/app/svgedit/text/textactions';
import updateElementColor from '@core/helpers/color/updateElementColor';

import { recalculateDimensions } from '../../transform/recalculate';
import { getBBox } from '../../utils/getBBox';

import {
  getColumnCount,
  getFitTextAlign,
  getFitTextSize,
  getFontSize,
  getIsVertical,
  getLetterSpacing,
  getLineSpacing,
  getTextContent,
  isFitText,
} from './getters';
import { editRuns, hasInlineRuns, inlineRows } from './inlineText';

// SVG consumes one position per code point. All marks in one grapheme
// must share the same baseline, including when the next glyph wraps.
function verticalPositions(chars: string[], start: number, step: number): string[] {
  if (!chars.length) return [start.toFixed(2)];

  return chars.flatMap((char, index) => Array.from(char, () => (start + step * index).toFixed(2)));
}

const renderTextPath = (text: SVGTextElement, val?: string) => {
  if (typeof val === 'string') {
    const textPath = text.querySelector('textPath');

    if (textPath) {
      textPath.textContent = val;
    }
  }
};

// Replace direct SVG text nodes only when creating the first positioned spans.
// Keep metadata and avoid a second traversal on ordinary edits.
function removeDirectText(text: SVGTextElement) {
  for (const node of Array.from(text.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) node.remove();
  }
}

const renderTspan = (text: SVGTextElement, val?: string) => {
  const tspans = (Array.from(text.childNodes) as Element[]).filter(
    (child) => child.tagName === 'tspan',
  ) as SVGTextContentElement[];

  if (!tspans.length && val !== undefined) removeDirectText(text);

  const lines = typeof val === 'string' ? val.split('\u0085') : tspans.map((tspan) => tspan.textContent ?? '');
  const isVertical = getIsVertical(text);
  const columnCount = isVertical ? null : getColumnCount(text);

  textActions.setIsVertical(isVertical);

  if (tspans.length && !isVertical && columnCount === null) {
    // Editing characters doesn't require rebuilding the line layout. Preserve
    // native SVG writing modes, absolute origins and relative line shifts.
    if (hasInlineRuns(text, tspans)) {
      if (val === undefined) return;

      const rows = inlineRows(text);

      if (rows.length === lines.length) {
        rows.forEach((row, i) => editRuns(row, lines[i]));

        return;
      }

      removeDirectText(text);
    } else if (val !== undefined && lines.length === tspans.length) {
      tspans.forEach((span, i) => {
        if (span.childElementCount) editRuns(Array.from(span.childNodes), lines[i]);
        else if (span.textContent !== lines[i]) span.textContent = lines[i];
      });

      return;
    } else if (val !== undefined && lines.length < tspans.length) {
      // Keep the matching suffix's own formatting when whole lines vanish.
      let suffix = 0;

      while (
        suffix < lines.length &&
        tspans[tspans.length - 1 - suffix].textContent === lines[lines.length - 1 - suffix]
      ) {
        suffix++;
      }

      const deleted = tspans.splice(lines.length - suffix, tspans.length - lines.length);

      for (const span of deleted) span.remove();
    }
  }

  const lineSpacing = getLineSpacing(text);
  const charHeight = getFontSize(text);
  const letterSpacing = getLetterSpacing(text);
  // Keep scalar line indents relative to the first line when text reflows
  // or moves. Vertical positioning and table columns have their own layout.
  const textX = text.getAttribute('x')!;
  const firstX = tspans[0]?.getAttribute('x');
  const preserveIndent =
    !isVertical &&
    columnCount === null &&
    Number.isFinite(Number(textX)) &&
    firstX != null &&
    Number.isFinite(Number(firstX)) &&
    tspans[0].getAttribute('letter-spacing') !== '0';
  const columnWidths = columnCount === null ? null : Array<number>(columnCount).fill(0);
  const renderedTspans: SVGTextContentElement[] = [];
  // A cell followed by empty cells for the rest of its row spans every column, e.g. the heading of
  // a params label or one of its long values. Do not let its width enlarge the first data column.
  const spanningRows = new Set<number>();

  if (columnCount !== null) {
    for (let row = 0; row * columnCount < lines.length; row += 1) {
      const cells = lines.slice(row * columnCount, (row + 1) * columnCount);

      if (cells.length === columnCount && cells[0].length > 0 && cells.slice(1).every((cell) => cell.length === 0)) {
        spanningRows.add(row);
      }
    }
  }

  let isNewElementCreated = false;

  for (let i = 0; i < Math.max(lines.length, tspans.length); i += 1) {
    if (i < lines.length) {
      let tspan: SVGTextContentElement;

      if (tspans[i]) {
        tspan = tspans[i];
      } else {
        tspan = document.createElementNS(NS.SVG, 'tspan') as unknown as SVGTextContentElement;
        text.appendChild(tspan);
        isNewElementCreated = true;
      }

      if (tspan.textContent !== lines[i]) tspan.textContent = lines[i];

      // Vertical layout places characters individually. Inheriting an SVG
      // letter-spacing as well would add space along the horizontal axis.
      if (isVertical) {
        tspan.setAttribute('letter-spacing', '0');

        const xPos = Number(text.getAttribute('x')) - i * lineSpacing * charHeight;
        const yPos = Number(text.getAttribute('y'));
        const chars = Array.from(graphemes.segment(lines[i]), ({ segment }) => segment);
        const y = verticalPositions(chars, yPos, (1 + letterSpacing) * charHeight);
        const x = y.map(() => xPos.toFixed(2));

        tspan.setAttribute('x', x.join(' '));
        tspan.setAttribute('y', y.join(' '));
      } else {
        if (tspan.getAttribute('letter-spacing') === '0') tspan.removeAttribute('letter-spacing');

        const priorX = preserveIndent && i > 0 ? tspan.getAttribute('x') : null;
        const indent = priorX === null || priorX === firstX ? 0 : Number(priorX) - Number(firstX);

        tspan.setAttribute('x', indent && Number.isFinite(indent) ? String(Number(textX) + indent) : textX);
        tspan.setAttribute(
          'y',
          (
            Number(text.getAttribute('y')) +
            (columnCount === null ? i : Math.floor(i / columnCount)) * lineSpacing * charHeight
          ).toFixed(2),
        );
        text.appendChild(tspan);

        if (columnWidths && !spanningRows.has(Math.floor(i / columnWidths.length))) {
          const columnIndex = i % columnWidths.length;

          columnWidths[columnIndex] = Math.max(columnWidths[columnIndex], getBBox(tspan).width);
        }
      }

      renderedTspans.push(tspan);
    } else if (tspans[i]) {
      tspans[i].remove();
    }
  }

  if (columnWidths) {
    const xOffsets: number[] = [];
    let xOffset = Number(text.getAttribute('x'));

    columnWidths.forEach((width) => {
      xOffsets.push(xOffset);
      xOffset += width;
    });

    renderedTspans.forEach((tspan, index) => {
      tspan.setAttribute('x', xOffsets[index % columnWidths.length].toFixed(2));
    });
  }

  if (isNewElementCreated) updateElementColor(text);
};

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * Render fitText tspan elements with character-boundary auto-wrap.
 * Font size stays fixed; text wraps when it exceeds the box width.
 * Continuation tspans are marked with data-wrapped="1".
 */
const renderFitTextTspan = (text: SVGTextElement, val?: string) => {
  const existingTspans = (Array.from(text.childNodes) as Element[]).filter(
    (child) => child.tagName === 'tspan',
  ) as SVGTextContentElement[];
  const lines = typeof val === 'string' ? val.split('\u0085') : getTextContent(text).split('\n');
  const isVertical = getIsVertical(text);
  const lineSpacing = getLineSpacing(text);
  const charHeight = getFontSize(text);
  const letterSpacing = getLetterSpacing(text);
  const align = getFitTextAlign(text);

  let isNewElementCreated = false;

  textActions.setIsVertical(isVertical);

  if (!existingTspans.length) removeDirectText(text);

  // Remove all existing tspans — we rebuild them
  for (const tspan of existingTspans) {
    tspan.remove();
  }

  const createTspan = (): SVGTextContentElement => {
    const tspan = document.createElementNS(NS.SVG, 'tspan') as unknown as SVGTextContentElement;

    if (isVertical) tspan.setAttribute('letter-spacing', '0');

    text.appendChild(tspan);
    isNewElementCreated = true;

    return tspan;
  };

  if (isVertical) {
    const fitTextSize = getFitTextSize(text);
    const textX = Number(text.getAttribute('x'));
    const textY = Number(text.getAttribute('y'));
    const charSpacing = (1 + letterSpacing) * charHeight;
    // A mathematically exact fit can land one floating-point step below an integer.
    const intervals = charSpacing > 0 ? (fitTextSize - charHeight) / charSpacing : 0;
    const charsPerColumn = Math.max(1, Math.floor(intervals + Number.EPSILON * Math.abs(intervals) * 4) + 1);

    let columnIndex = 0;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];

      if (line.length === 0) {
        const tspan = createTspan();
        const xPos = textX - columnIndex * lineSpacing * charHeight;
        let emptyY = textY + charHeight;

        if (align === 'middle' || align === 'justify') {
          emptyY = textY + charHeight + fitTextSize / 2;
        } else if (align === 'end') {
          emptyY = textY + charHeight + fitTextSize - charHeight;
        }

        tspan.textContent = '';
        tspan.setAttribute('x', xPos.toFixed(2));
        tspan.setAttribute('y', emptyY.toFixed(2));
        columnIndex += 1;

        continue;
      }

      const characters = Array.from(graphemes.segment(line), ({ segment }) => segment);

      for (let start = 0; start < characters.length; start += charsPerColumn) {
        const chunk = characters.slice(start, start + charsPerColumn);
        const tspan = createTspan();

        tspan.textContent = chunk.join('');

        if (start > 0) {
          tspan.setAttribute('data-wrapped', '1');
        }

        const xPos = textX - columnIndex * lineSpacing * charHeight;
        const n = chunk.length;
        const usedHeight = charHeight + (n - 1) * charSpacing;
        const remainingSpace = fitTextSize - usedHeight;
        let yOffset = 0;
        let effectiveSpacing = charSpacing;

        if (align === 'middle') {
          yOffset = remainingSpace / 2;
        } else if (align === 'end') {
          yOffset = remainingSpace;
        } else if (align === 'justify') {
          if (n > 1) {
            effectiveSpacing = (fitTextSize - charHeight) / (n - 1);
          } else {
            yOffset = remainingSpace / 2;
          }
        }

        const yValues = verticalPositions(chunk, textY + charHeight + yOffset, effectiveSpacing);
        const xValues = yValues.map(() => xPos.toFixed(2));

        tspan.setAttribute('x', xValues.join(' '));
        tspan.setAttribute('y', yValues.join(' '));

        columnIndex += 1;
      }
    }

    // Vertical mode: remove text-anchor to avoid unwanted horizontal shift
    text.removeAttribute('text-anchor');
  } else {
    const fitTextSize = getFitTextSize(text);
    const textX = text.getAttribute('x')!;
    const baseY = Number(text.getAttribute('y'));

    let visualLineIndex = 0;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];

      if (line.length === 0 || fitTextSize <= 0) {
        const tspan = createTspan();

        tspan.textContent = '';
        tspan.setAttribute('x', textX);
        tspan.setAttribute('y', (baseY + visualLineIndex * lineSpacing * charHeight).toFixed(2));
        tspan.removeAttribute('textLength');
        tspan.removeAttribute('lengthAdjust');
        tspan.removeAttribute('data-wrapped');
        visualLineIndex += 1;

        continue;
      }

      const breaks = Array.from(graphemes.segment(line), ({ index }) => index);

      breaks.push(line.length);

      let start = 0;

      while (start < breaks.length - 1) {
        const tspan = createTspan();

        tspan.textContent = line.slice(breaks[start]);
        tspan.setAttribute('x', textX);
        tspan.setAttribute('y', (baseY + visualLineIndex * lineSpacing * charHeight).toFixed(2));

        if (align === 'justify') {
          tspan.setAttribute('textLength', fitTextSize.toString());
          tspan.setAttribute('lengthAdjust', 'spacing');
        } else {
          tspan.removeAttribute('textLength');
          tspan.removeAttribute('lengthAdjust');
        }

        if (start > 0) {
          tspan.setAttribute('data-wrapped', '1');
        } else {
          tspan.removeAttribute('data-wrapped');
        }

        visualLineIndex += 1;

        const naturalWidth = tspan.getComputedTextLength();

        if (naturalWidth <= fitTextSize) {
          // Fits — done with this manual line
          break;
        }

        // Always consume at least one whole grapheme, even if wider than the box.
        let low = start + 1;
        let high = breaks.length - 1;
        let breakAt = low;

        while (low <= high) {
          const mid = Math.floor((low + high) / 2);

          tspan.textContent = line.slice(breaks[start], breaks[mid]);

          if (tspan.getComputedTextLength() <= fitTextSize) {
            breakAt = mid;
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }

        tspan.textContent = line.slice(breaks[start], breaks[breakAt]);
        start = breakAt;
      }
    }

    // Horizontal mode: set text-anchor for SVG rendering
    text.setAttribute('text-anchor', align === 'justify' ? 'middle' : align);
  }

  if (isNewElementCreated) updateElementColor(text);
};

/**
 * Render text element
 * @param elem text | text path container element
 * @param val text to display, break line with \u0085, use current text content if not provided
 * @param showGrips show grip or not
 */
export const renderText = (elem: SVGGElement | SVGTextElement, val?: string, showGrips?: boolean): void => {
  if (!elem) {
    return;
  }

  let textElem = elem;
  const isFitTextElem = isFitText(elem);
  let isPlainText = false;

  if (elem.getAttribute('data-textpath-g')) {
    const text = elem.querySelector('text');

    if (text) {
      renderTextPath(text, val);
      textElem = text;
    }
  } else if (elem.getAttribute('data-textpath')) {
    renderTextPath(elem as SVGTextElement, val);
  } else if (isFitTextElem) {
    renderFitTextTspan(elem as SVGTextElement, val);
  } else {
    // render multiLine Text
    renderTspan(elem as SVGTextElement, val);
    isPlainText = true;
  }

  recalculateDimensions(textElem);

  const selectorManager = selector.getSelectorManager();
  const curve = textElem.closest<SVGGElement>('g[data-textpath-g]');

  if (curve) {
    // Canvas typing uses the inner selector. Panel edits and history target the wrapper.
    selectorManager.resizeSelectors([curve, textElem]);

    if (showGrips && curve.closest('#svgcontent')) ObjectPanelController.updateDimensionValues(getBBox(curve));

    return;
  }

  if (showGrips) {
    selectorManager.requestSelector(textElem)?.resize();
  }

  if (isFitTextElem) {
    // The fit text bbox may change after rendering, so update selector and dimension panel
    if (!showGrips) {
      selectorManager.resizeSelectors([textElem]);
    }

    // A temporary selection owns its combined dimensions. Publishing each
    // child's bounds here would leave the last box in the panel.
    if (!textElem.closest('g[data-tempgroup="true"]')) {
      ObjectPanelController.updateDimensionValues(getBBox(textElem as SVGTextElement));
    }
  } else if (isPlainText && showGrips && textElem.closest('#svgcontent')) {
    // Interactive edits (canvas typing, panel textarea) change the size live, keep W/H in sync.
    // Skip texts outside the canvas, e.g. the offscreen editable source of a 3D text.
    ObjectPanelController.updateDimensionValues(getBBox(textElem as SVGTextElement));
  }
};

export const renderAll = (elems: SVGElement[]): void => {
  elems.forEach((elem) => renderText(elem as SVGTextElement));
};
