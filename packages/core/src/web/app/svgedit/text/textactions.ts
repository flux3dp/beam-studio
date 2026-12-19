/**
 * SVGCanvas Text Actions
 */

import textPathEdit from '@core/app/actions/beambox/textPathEdit';
import type { CanvasMouseMode } from '@core/app/stores/canvas/canvasStore';
import { getMouseMode, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import history from '@core/app/svgedit/history/history';
import { deleteElements, deleteSelectedElements } from '@core/app/svgedit/operations/delete';
import selector from '@core/app/svgedit/selector';
import workareaManager from '@core/app/svgedit/workarea';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

import undoManager from '../history/undoManager';
import { getEventPageXY } from '../interaction/mouse/utils/getEventPoint';
import selectionManager from '../selection';
import { recalculateDimensions } from '../transform/recalculate';
import { getBBox } from '../utils/getBBox';

import { fromClipboardText, replaceTextSelection, toClipboardText } from './clipboardText';
import { isClipped } from './curve/bounds';
import { matrixToCanvas } from './curve/model';
import {
  caretAtGlyph,
  moveCaret,
  type PreferredColumn,
  rowMarginIndex,
  rowTarget,
  selectDrag,
  wordBoundary,
} from './moveCaret';
import { selectionAnchor, verticalGapIndex } from './pointerCaret';
import { getTextContent, isFitText } from './textedit';
import { hasInlineRuns } from './textedit/inlineText';
import { isRightToLeft, selectedRuns } from './visualSelection';

enum TextType {
  MULTI_LINE = 1,
  NULL = 0,
  TEXT_PATH = 2,
}

interface BBox {
  angle?: number;
  height: number;
  runStart?: number;
  width: number;
  x: number;
  y: number;
}

export interface ToSelectModeOptions {
  /** Value to compare against the pre-edit value when recording history. Defaults to the text input value. */
  newValue?: string;
  shouldClearSelection?: boolean;
}

const { svgedit } = window;
const { NS } = svgedit;

class TextActions {
  public isEditing = false;

  private curtext: null | SVGTextElement = null;
  private textinput!: HTMLInputElement;
  private cursor: Element | null = null;
  private selblock: null | SVGPathElement = null;
  private blinker: NodeJS.Timeout | null = null;
  private chardata: Array<{ bboxes: BBox[]; isWrapped?: boolean }> = [];
  private hasRtlGlyphs = false;
  private textbb: BBox = { height: 0, width: 0, x: 0, y: 0 };
  private matrix: DOMMatrix | null = null;
  private lastX: number = 0;
  private lastY: number = 0;
  private hitLetterGap = false;
  private allowDbl: boolean = false;
  private isVertical = false;
  // A soft break shares one input offset between two visual caret positions.
  private preferredColumn: null | PreferredColumn = null;
  private wrappedEnd: null | number = null;

  private fontSize = 100;

  private previousMode: CanvasMouseMode = 'select';

  private valueBeforeEdit = '';

  private screenToPt(xIn: number, yIn: number) {
    const out = {
      x: xIn,
      y: yIn,
    };

    const zoom = workareaManager.zoomRatio;

    out.x /= zoom;
    out.y /= zoom;

    if (this.matrix) {
      const pt = svgedit.math.transformPoint(out.x, out.y, this.matrix.inverse());

      out.x = pt.x;
      out.y = pt.y;
    }

    return out;
  }

  private ptToScreen(xIn: number, yIn: number) {
    const out = {
      x: xIn,
      y: yIn,
    };

    if (this.matrix) {
      const pt = svgedit.math.transformPoint(out.x, out.y, this.matrix);

      out.x = pt.x;
      out.y = pt.y;
    }

    const zoom = workareaManager.zoomRatio;

    out.x *= zoom;
    out.y *= zoom;

    return out;
  }

  private getCurtextType(): TextType {
    const { curtext } = this;

    if (!curtext) return TextType.NULL;

    if (curtext.getAttribute('data-textpath')) return TextType.TEXT_PATH;

    return TextType.MULTI_LINE;
  }

  getCurtext() {
    return this.curtext;
  }

  private calculateChardata() {
    const { chardata, curtext, fontSize, isVertical, textbb } = this;

    this.hasRtlGlyphs = false;

    const calculateMultilineTextChardata = () => {
      if (!curtext) return;

      const tspans = Array.from(curtext.childNodes).filter(
        (child): child is SVGTextContentElement =>
          child.nodeType === Node.ELEMENT_NODE && (child as Element).tagName === 'tspan',
      ) as SVGTextContentElement[];

      // Single-line SVG labels may mix plain text and styled inline spans.
      // Measure the complete line so its offsets match the editable value.
      if (!isVertical && !this.textinput.value.includes('\u0085') && hasInlineRuns(curtext, tspans)) {
        tspans.length = 0;
      }

      if (!tspans.length && curtext.getNumberOfChars()) tspans.push(curtext);

      const rowNumbers = tspans.length;
      const charHeight = fontSize;
      let lastRowX: null | number = null;

      // No contents
      if (rowNumbers === 0) {
        let bb;

        if (isVertical) {
          bb = {
            height: 0,
            width: charHeight,
            x: textbb.x,
            y: textbb.y + textbb.height / 2,
          };
        } else {
          bb = {
            height: charHeight,
            width: 0,
            x: textbb.x + textbb.width / 2,
            y: textbb.y,
          };
        }

        chardata.push({ bboxes: [bb] });

        return;
      }

      // When text is vertical, we use the widest char as first row's width
      let firstRowMaxWidth = 0;
      const isFitTextElement = isFitText(curtext);

      if (this.isVertical && rowNumbers > 0) {
        for (let i = 0; i < tspans[0].textContent!.length; i += 1) {
          const start = tspans[0].getStartPositionOfChar(i);
          const end = tspans[0].getEndPositionOfChar(i);

          firstRowMaxWidth = Math.max(firstRowMaxWidth, Math.abs(end.x - start.x));
        }
      }

      for (let i = 0; i < rowNumbers; i += 1) {
        const isWrapped = Boolean(isFitTextElement && tspans[i].getAttribute('data-wrapped'));

        // Mark previous row as wrapped if current row is wrapped, so that we can ignore the last char bbox of previous row when placing cursor
        if (i > 0) chardata.at(-1)!.isWrapped = isWrapped;

        const rowData: (typeof chardata)[number] = { bboxes: [], isWrapped: false };

        chardata.push(rowData);

        let start: DOMPoint | undefined;
        let end: DOMPoint | undefined;
        let runStart = 0;
        const rowText = tspans[i].textContent || '';

        // temporarily set text content to get bbox
        if (rowText === '') tspans[i].textContent = 'a';

        const tspanbb = getBBox(tspans[i], { ignoreTransform: true });

        const length = tspans[i] === curtext ? curtext.getNumberOfChars() : rowText.length || 1;

        for (let j = 0; j < length; j += 1) {
          start = tspans[i].getStartPositionOfChar(j);
          end = tspans[i].getEndPositionOfChar(j);

          if (!svgedit.browser.supportsGoodTextCharPos()) {
            const { width, zoomRatio } = workareaManager;
            const offset = width * zoomRatio;

            start.x -= offset;
            end.x -= offset;

            start.x /= zoomRatio;
            end.x /= zoomRatio;
          }

          let width = end.x - start.x;

          if (!isVertical) {
            if (width < 0) this.hasRtlGlyphs = true;

            if (j && rowData.bboxes[j - 1].width < 0 !== width < 0) runStart = j;
          }

          if (isVertical) {
            width = i === 0 ? firstRowMaxWidth || charHeight : lastRowX! - start!.x;
          }

          let y: number;

          if (isVertical) y = start!.y - charHeight;
          else if (svgedit.browser?.isChrome()) y = tspanbb.y;
          else y = textbb.y + charHeight * i;

          rowData.bboxes.push({
            height: charHeight,
            runStart,
            width,
            x: start.x,
            y,
          });
        }

        // Add a last bbox for cursor at end of text
        // Because we insert a space for empty line, we don't add last bbox for empty line
        if (rowText !== '') {
          let width = 0;

          if (isVertical) {
            width = i === 0 ? firstRowMaxWidth || charHeight : lastRowX! - start!.x;
          }

          let y: number;

          if (isVertical) y = end!.y;
          else if (svgedit.browser?.isChrome()) y = tspanbb.y;
          else y = textbb.y + charHeight * i;

          rowData.bboxes.push({
            height: isVertical ? 0 : charHeight,
            width,
            x: isVertical ? start!.x : end!.x,
            y,
          });
        } else {
          // set textContent back
          tspans[i].textContent = '';
        }

        lastRowX = start!.x;
      }
    };

    const calculateTextPathCharBBox = (extent: DOMRect, start: DOMPoint, end: DOMPoint): BBox => {
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      const width = Math.hypot(end.y - start.y, end.x - start.x);
      const normalAngle = angle + 0.5 * Math.PI;
      const points: IPoint[] = [];

      // Intersect point with x = extent.x & x = extent.x + extent.width
      if (Math.abs(Math.cos(normalAngle)) > Number.EPSILON) {
        const p1y = start.y + (extent.x - start.x) * Math.tan(normalAngle);

        if (p1y >= extent.y && p1y <= extent.y + extent.height) {
          points.push({ x: extent.x, y: p1y });
        }

        const p2y = start.y + (extent.x + extent.width - start.x) * Math.tan(normalAngle);

        if (p2y >= extent.y && p2y <= extent.y + extent.height) {
          points.push({ x: extent.x + extent.width, y: p2y });
        }
      }

      // Intersect point with y = extent.y & y = extent.y + extent.height
      if (Math.abs(Math.sin(normalAngle)) > Number.EPSILON) {
        const p1x = start.x + (extent.y - start.y) / Math.tan(normalAngle);

        if (p1x > extent.x && p1x < extent.x + extent.width) {
          points.push({ x: p1x, y: extent.y });
        }

        const p2x = start.x + (extent.y + extent.height - start.y) / Math.tan(normalAngle);

        if (p2x > extent.x && p2x < extent.x + extent.width) {
          points.push({ x: p2x, y: extent.y + extent.height });
        }
      }

      if (points.length < 2) {
        return extent;
      }

      const height = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      const vP2P1DotNormalVector =
        (points[1].x - points[0].x) * Math.cos(normalAngle) + (points[1].y - points[0].y) * Math.sin(normalAngle);
      const leftTopPoint = vP2P1DotNormalVector > 0 ? points[0] : points[1];

      return {
        angle,
        height,
        width,
        x: leftTopPoint.x,
        y: leftTopPoint.y,
      };
    };

    const calculateTextPathChardata = () => {
      if (!curtext) return;

      const charNum = curtext.getNumberOfChars();
      const firstRow = [] as BBox[]; // The first and the only row for text path

      let end: BBox | undefined;

      for (let i = 0; i < charNum; i += 1) {
        const extent = curtext.getExtentOfChar(i);

        if (isClipped(extent)) {
          // Preserve input indices without drawing a selection at the SVG origin.
          if (end) firstRow.push(end);

          continue;
        }

        const startPosition = curtext.getStartPositionOfChar(i);
        const endPosition = curtext.getEndPositionOfChar(i);
        const bbox = calculateTextPathCharBBox(extent, startPosition, endPosition);
        const { angle = 0, height, width, x, y } = bbox;

        if (!end && i) {
          firstRow.length = i;
          firstRow.fill({ angle, height, width: 0, x, y });
        }

        firstRow.push(bbox);
        end = { angle, height, width: 0, x: x + width * Math.cos(angle), y: y + width * Math.sin(angle) };
      }

      if (end) {
        firstRow.push(end);
      } else if (charNum) {
        firstRow.length = charNum + 1;
        firstRow.fill({ height: 0, width: 0, x: 0, y: 0 });
      }

      if (charNum === 0) {
        const textPath = curtext.querySelector('textPath');

        if (textPath) {
          textPath.textContent = '\x00';

          const extent = curtext.getExtentOfChar(0);
          const startPosition = curtext.getStartPositionOfChar(0);
          const endPosition = curtext.getEndPositionOfChar(0);
          const bbox = calculateTextPathCharBBox(extent, startPosition, endPosition);

          firstRow.push(bbox);
          textPath.textContent = '';
        }
      }

      chardata.push({ bboxes: firstRow });
    };
    const currentTextType = this.getCurtextType();

    if (currentTextType === TextType.NULL) {
      const bb = {
        height: 0,
        width: 0,
        x: 0,
        y: 0,
      };

      chardata.push({ bboxes: [bb] });

      return;
    }

    if (currentTextType === TextType.TEXT_PATH) {
      calculateTextPathChardata();
    } else {
      calculateMultilineTextChardata();
    }
  }

  private indexToRowAndIndex(index: number) {
    if (!this.chardata || this.chardata.length === 0) {
      this.calculateChardata();
    }

    let rowIndex = 0;
    let currentRow = this.chardata[rowIndex];
    let isWrapped = currentRow.isWrapped;
    let currentRowLength = currentRow.bboxes.length - (isWrapped ? 1 : 0);

    const preferPreviousRow = index === this.wrappedEnd;

    while (index >= currentRowLength) {
      if (preferPreviousRow && isWrapped && index === currentRowLength) break;

      index -= currentRowLength;

      rowIndex += 1;

      if (rowIndex === this.chardata.length) {
        return {
          index: this.chardata[rowIndex - 1].bboxes.length - 1,
          rowIndex: this.chardata.length - 1,
        };
      }

      currentRow = this.chardata[rowIndex];
      isWrapped = currentRow.isWrapped;
      currentRowLength = currentRow.bboxes.length - (isWrapped ? 1 : 0);
    }

    return { index, rowIndex };
  }

  private calculateSelectionBlockPathD = (start: number, end: number) => {
    const { index: startIndex, rowIndex: startRowIndex } = this.indexToRowAndIndex(start);
    const { index: endIndex, rowIndex: endRowIndex } = this.indexToRowAndIndex(end);
    const { chardata } = this;

    const currentTextType = this.getCurtextType();

    if (currentTextType === TextType.MULTI_LINE) {
      if (this.hasRtlGlyphs) {
        const paths: string[] = [];

        for (let row = startRowIndex; row <= endRowIndex; row++) {
          const { bboxes } = chardata[row];
          const first = row === startRowIndex ? startIndex : 0;
          const last = row === endRowIndex ? endIndex : bboxes.length - 1;

          for (const { height, width, x, y } of selectedRuns(bboxes, first, last)) {
            const points = [
              [x, y],
              [x + width, y],
              [x + width, y + height],
              [x, y + height],
            ]
              .map(([px, py]) => this.ptToScreen(px, py))
              .map((p) => `${p.x},${p.y}`);

            paths.push(`M ${points.join('L')} z`);
          }
        }

        return paths.join(' ');
      }

      const startbb = chardata[startRowIndex].bboxes[startIndex];
      const endbb = chardata[endRowIndex].bboxes[endIndex];
      let points: Array<[number, number]> | IPoint[] | string[] = [];

      const { textbb } = this;

      // drawing selection block
      // For fit-text, chars in the same manual line can be on different visual lines
      // due to auto-wrapping. Check actual positions to determine if they're visually on the same line.
      const sameVisualLine =
        startRowIndex === endRowIndex &&
        (this.isVertical ? Math.abs(startbb.x - endbb.x) < 1 : Math.abs(startbb.y - endbb.y) < 1);

      if (sameVisualLine) {
        if (this.isVertical) {
          points = [
            [startbb.x, startbb.y],
            [endbb.x, endbb.y],
            [endbb.x + endbb.width, endbb.y],
            [startbb.x + startbb.width, startbb.y],
          ];
        } else {
          points = [
            [startbb.x, startbb.y],
            [endbb.x, endbb.y],
            [endbb.x, endbb.y + endbb.height],
            [startbb.x, startbb.y + startbb.height],
          ];
        }
      } else if (this.isVertical) {
        points = [
          [startbb.x + startbb.width, startbb.y],
          [startbb.x + startbb.width, textbb.y + textbb.height],
          [endbb.x + endbb.width, textbb.y + textbb.height],
          [endbb.x + endbb.width, endbb.y],
          [endbb.x, endbb.y],
          [endbb.x, textbb.y],
          [startbb.x, textbb.y],
          [startbb.x, startbb.y],
        ];
      } else {
        points = [
          [startbb.x, startbb.y],
          [textbb.x + textbb.width, startbb.y],
          [textbb.x + textbb.width, endbb.y],
          [endbb.x, endbb.y],
          [endbb.x, endbb.y + endbb.height],
          [textbb.x, endbb.y + endbb.height],
          [textbb.x, startbb.y + startbb.height],
          [startbb.x, startbb.y + startbb.height],
        ];
      }

      points = points.map((p) => this.ptToScreen(p[0], p[1]));
      points = points.map((p) => `${p.x},${p.y}`);

      return `M ${points.join('L')} z`;
    }

    if (currentTextType === TextType.TEXT_PATH) {
      let d = '';

      for (let i = startRowIndex; i <= endRowIndex; i += 1) {
        // but startRowIndex and endRowIndex should always be zero
        const jStart = i === startRowIndex ? startIndex : 0;
        const jEnd = i === endRowIndex ? endIndex : chardata[i].bboxes.length;

        for (let j = jStart; j < jEnd; j += 1) {
          const { angle = 0, height, width, x, y } = chardata[i].bboxes[j];
          const s = Math.sin(angle);
          const c = Math.cos(angle);
          const points = [
            [x, y],
            [x + width * c, y + width * s],
            [x + width * c - height * s, y + width * s + height * c],
            [x - height * s, y + height * c],
          ]
            .map((p) => this.ptToScreen(p[0], p[1]))
            .map((p) => `${p.x},${p.y}`);

          d += `M ${points.join('L')} z`;
        }
      }

      return d;
    }

    return '';
  };

  private setSelection(start: number, end: number, skipInput = false) {
    if (start === end) {
      this.setCursor(end);

      return;
    }

    if (!skipInput) {
      this.textinput.setSelectionRange(start, end);
    }

    this.selblock = document.getElementById('text_selectblock') as unknown as null | SVGPathElement;

    if (!this.selblock && document.getElementById('text_cursor')) {
      this.selblock = document.createElementNS(NS.SVG, 'path') as unknown as SVGPathElement;
      svgedit.utilities.assignAttributes(this.selblock, {
        fill: 'green',
        id: 'text_selectblock',
        opacity: 0.5,
        style: 'pointer-events:none',
      });
      svgedit.utilities.getElem('selectorParentGroup').appendChild(this.selblock);
    }

    this.cursor?.setAttribute('visibility', 'hidden');

    const dString = this.calculateSelectionBlockPathD(start, end);

    if (this.selblock) {
      svgedit.utilities.assignAttributes(this.selblock, {
        d: dString,
        display: 'inline',
      });
    }
  }

  private getIndexFromPoint(mouseX: number, mouseY: number) {
    this.hitLetterGap = false;
    this.wrappedEnd = null;

    this.preferredColumn = null;

    // Position cursor here
    const svgroot = document.getElementById('svgroot') as unknown as SVGSVGElement;
    const pt = svgroot.createSVGPoint();

    pt.x = mouseX;
    pt.y = mouseY;

    // No content, so return 0
    if (this.chardata.length === 1 && this.chardata[0].bboxes.length === 1) {
      return 0;
    }

    // Determine if cursor should be on left or right of character
    let charpos = this.curtext!.getCharNumAtPosition(pt);
    let rowIndex = 0;

    if (charpos < 0) {
      // A horizontal drag can extend well beyond the text without leaving its row.
      if (this.getCurtextType() === TextType.MULTI_LINE) {
        if (this.isVertical) {
          const gap = verticalGapIndex(this.chardata, mouseX, mouseY);

          if (gap >= 0) {
            this.hitLetterGap = true;

            return caretAtGlyph(this.textinput.value, gap, false);
          }
        }

        const edge = rowMarginIndex(this.chardata, mouseX, mouseY, this.isVertical);

        if (edge >= 0) return edge;
      }

      this.textbb = getBBox(this.curtext!, { ignoreTransform: true });

      // Out of text range, look at mouse coords
      const totalLength = this.chardata.reduce((acc, cur) => acc + cur.bboxes.length, 0);

      charpos = totalLength - 1;

      if (mouseX <= this.chardata[0].bboxes[0].x) {
        charpos = 0;
      }

      if (
        this.textbb.x < mouseX &&
        mouseX < this.textbb.x + this.textbb.width &&
        this.textbb.y < mouseY &&
        mouseY < this.textbb.y + this.textbb.height
      ) {
        return -1;
      }
    } else {
      let index = charpos;
      let manualBreaks = 0;

      while (index >= this.chardata[rowIndex].bboxes.length - 1) {
        if (!this.chardata[rowIndex].isWrapped) manualBreaks++;

        index -= this.chardata[rowIndex].bboxes.length - 1;
        rowIndex += 1;
      }

      const { angle = 0, height, width, x, y } = this.chardata[rowIndex].bboxes[index];
      const direction = this.isVertical ? angle + 0.5 * Math.PI : angle;
      const distance = (mouseX - x) * Math.cos(direction) + (mouseY - y) * Math.sin(direction);
      const advance = this.isVertical ? height : width;
      const after = advance < 0 ? distance < advance / 2 : distance > advance / 2;
      const cursor = caretAtGlyph(this.textinput.value, charpos + manualBreaks, after);
      const row = this.chardata[rowIndex];

      if (row.isWrapped && cursor === charpos + manualBreaks - index + row.bboxes.length - 1) {
        this.wrappedEnd = cursor;
      }

      return cursor;
    }

    return Math.min(charpos, this.textinput.value.length);
  }

  private setCursorFromPoint(mouseX: number, mouseY: number) {
    this.setCursor(this.getIndexFromPoint(mouseX, mouseY));
  }

  private setEndSelectionFromPoint(x: number, y: number, apply = false) {
    const i1 = this.textinput.selectionStart!;
    const i2 = this.getIndexFromPoint(x, y);

    if (i2 < 0) {
      return;
    }

    const start = Math.min(i1, i2);
    const end = Math.max(i1, i2);

    if (apply) selectDrag(this.textinput, i1, i2);

    this.setSelection(start, end, true);
  }

  private adjacentRowIndex = (focus: number, delta: number): number => {
    const { index, rowIndex } = this.indexToRowAndIndex(focus);
    const target = rowIndex + delta;

    if (target < 0) return 0;

    if (target >= this.chardata.length) return this.textinput.value.length;

    const { value } = this.textinput;

    this.preferredColumn = rowTarget(this.chardata, target, { column: index, focus, value }, this.preferredColumn);

    this.wrappedEnd = this.preferredColumn.wrappedEnd ? this.preferredColumn.focus : null;

    return this.preferredColumn.focus;
  };

  dbClickSelectAll = (): void => {
    if (!this.curtext) return;

    this.setSelection(0, this.textinput.value.length);
  };

  private selectWord(evt: MouseEvent) {
    if (!this.allowDbl || !this.curtext) {
      return;
    }

    const rootSctm =
      (document.getElementById('svgcontent') as unknown as SVGGraphicsElement).getScreenCTM()?.inverse() ??
      new DOMMatrix();
    const zoom = workareaManager.zoomRatio;
    const { x, y } = getEventPageXY(evt);
    const ept = svgedit.math.transformPoint(x, y, rootSctm);
    const mouseX = ept.x * zoom;
    const mouseY = ept.y * zoom;
    const pt = this.screenToPt(mouseX, mouseY);

    const index = this.getIndexFromPoint(pt.x, pt.y);
    const str = this.curtext.textContent!;
    const first = str.substr(0, index).replace(/[a-z0-9]+$/i, '').length;
    const m = str.substr(index).match(/^[a-z0-9]+/i);
    const last = (m ? m[0].length : 0) + index;

    this.setSelection(first, last);
  }

  select(elem: SVGTextElement) {
    this.curtext = elem;
    this.setInputValueFromCurtext();
    this.toEditMode(true);
  }

  start(elem: SVGTextElement) {
    this.curtext = elem;
    this.setInputValueFromCurtext();
    this.toEditMode();
  }

  setInputValueFromCurtext() {
    const curtext = this.curtext!;
    const path = curtext.hasAttribute('data-textpath') ? curtext.querySelector('textPath') : null;

    this.textinput.value = (path?.textContent ?? getTextContent(curtext)).replaceAll('\n', '\u0085');
  }

  mouseDown(evt: MouseEvent, mouseTarget: EventTarget, startX: number, startY: number) {
    const pt = this.screenToPt(startX, startY);

    this.textinput.focus();

    if (evt.shiftKey) {
      // Drag selection starts at the stationary end, including when the
      // existing range was selected backwards.
      this.setCursor(selectionAnchor(this.textinput));
      this.setEndSelectionFromPoint(pt.x, pt.y);
    } else {
      this.setCursorFromPoint(pt.x, pt.y);
    }

    this.lastX = startX;
    this.lastY = startY;
    // TODO: Find way to block native selection
  }

  mouseMove(mouseX: number, mouseY: number) {
    const pt = this.screenToPt(mouseX, mouseY);

    this.setEndSelectionFromPoint(pt.x, pt.y);
  }

  mouseUp(evt: MouseEvent, mouseX: number, mouseY: number) {
    const pt = this.screenToPt(mouseX, mouseY);

    this.setEndSelectionFromPoint(pt.x, pt.y, true);

    // TODO: Find a way to make this work: Use transformed BBox instead of evt.target
    //  if (last_x === mouse_x && last_y === mouse_y
    //  && !svgedit.math.rectsIntersect(transbb, {x: pt.x, y: pt.y, width:0, height:0})) {
    //  textActions.toSelectMode(true);
    //  }
    const curtext = this.curtext!;
    const { lastX, lastY } = this;

    if (
      !this.hitLetterGap &&
      evt.target !== curtext &&
      (evt.target as Node).parentNode !== curtext &&
      mouseX < lastX + 2 &&
      mouseX > lastX - 2 &&
      mouseY < lastY + 2 &&
      mouseY > lastY - 2
    ) {
      this.toSelectMode({ shouldClearSelection: true });
    }
  }

  setCursor(index?: number) {
    let cursorIndex = index;
    const empty = this.textinput.value === '';

    this.textinput.focus();

    if (cursorIndex === undefined) {
      if (empty) {
        cursorIndex = 0;
      } else if (this.textinput.selectionEnd !== this.textinput.selectionStart) {
        return;
      } else {
        cursorIndex = this.textinput.selectionEnd!;
      }
    }

    if (cursorIndex !== this.wrappedEnd) this.wrappedEnd = null;

    if (!empty) {
      this.textinput.setSelectionRange(cursorIndex, cursorIndex);
    }

    const { index: columnIndex, rowIndex } = this.indexToRowAndIndex(cursorIndex);
    const charbb = this.chardata[rowIndex].bboxes[columnIndex];

    if (!charbb) {
      return;
    }

    this.cursor = document.getElementById('text_cursor');

    if (!this.cursor) {
      this.cursor = document.createElementNS(NS.SVG, 'line');
      svgedit.utilities.assignAttributes(this.cursor, {
        id: 'text_cursor',
        stroke: '#333',
        'stroke-width': 1,
      });
      svgedit.utilities.getElem('selectorParentGroup').appendChild(this.cursor);
    }

    if (!this.blinker) {
      this.blinker = setInterval(() => {
        const show = this.cursor?.getAttribute('display') === 'none';

        this.cursor?.setAttribute('display', show ? 'inline' : 'none');
      }, 600);
    }

    const angle = charbb.angle || 0;
    const sinAngle = Math.sin(angle);
    const cosAngle = Math.cos(angle);
    const startPt = this.ptToScreen(charbb.x, charbb.y);
    const endPt = this.isVertical
      ? this.ptToScreen(charbb.x + charbb.width * cosAngle, charbb.y + charbb.width * sinAngle)
      : this.ptToScreen(charbb.x - charbb.height * sinAngle, charbb.y + charbb.height * cosAngle);

    svgedit.utilities.assignAttributes(this.cursor, {
      display: 'inline',
      visibility: 'visible',
      x1: startPt.x,
      x2: endPt.x,
      y1: startPt.y,
      y2: endPt.y,
    });

    if (this.selblock) {
      this.selblock.setAttribute('d', '');
    }
  }

  hideCursor() {
    if (this.blinker) clearInterval(this.blinker);

    this.blinker = null;
    document.getElementById('text_cursor')?.remove();
    document.getElementById('text_selectblock')?.remove();
  }

  private atRightToLeftLine() {
    if (!this.hasRtlGlyphs) return false;

    const input = this.textinput;
    const focus = input.selectionDirection === 'backward' ? input.selectionStart! : input.selectionEnd!;
    const { rowIndex } = this.indexToRowAndIndex(focus);

    return isRightToLeft(this.chardata[rowIndex].bboxes);
  }

  onArrowKey = (key: string, extend: boolean, command = false, byWord = false) => {
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const acrossRows = horizontal === this.isVertical;
    let forward = horizontal ? key === (this.isVertical ? 'ArrowLeft' : 'ArrowRight') : key === 'ArrowDown';

    if (horizontal && this.atRightToLeftLine()) forward = !forward;

    if (!acrossRows || command) this.preferredColumn = null;

    if (byWord && !acrossRows && !command) {
      this.wrappedEnd = null;
      moveCaret(this.textinput, forward, extend, (focus) => wordBoundary(this.textinput.value, focus, forward));

      return;
    }

    if (command) {
      moveCaret(this.textinput, forward, extend, (focus) => {
        if (acrossRows) {
          this.wrappedEnd = null;

          return forward ? this.textinput.value.length : 0;
        }

        const { index, rowIndex } = this.indexToRowAndIndex(focus);
        const start = focus - index;
        const { bboxes, isWrapped } = this.chardata[rowIndex];

        const end = start + bboxes.length - 1;

        this.wrappedEnd = forward && isWrapped ? end : null;

        return forward ? end : start;
      });

      return;
    }

    moveCaret(
      this.textinput,
      forward,
      extend,
      acrossRows ? (focus) => this.adjacentRowIndex(focus, forward ? 1 : -1) : undefined,
    );

    if (!acrossRows) this.wrappedEnd = null;
  };

  deleteToLineStart = () => {
    const input = this.textinput;

    if (input.selectionStart === input.selectionEnd) {
      this.onArrowKey(this.isVertical ? 'ArrowUp' : this.atRightToLeftLine() ? 'ArrowRight' : 'ArrowLeft', true, true);
    }

    if (input.selectionStart !== input.selectionEnd) replaceTextSelection(input, '');
  };

  newLine = () => {
    if (this.getCurtextType() !== TextType.TEXT_PATH) replaceTextSelection(this.textinput, '\u0085');
  };

  copyText = async () => {
    const { textinput } = this;

    if (textinput.selectionStart === textinput.selectionEnd) {
      console.log('No selection');

      return;
    }

    const selectedText = textinput.value.substring(textinput.selectionStart!, textinput.selectionEnd!);

    try {
      await navigator.clipboard.writeText(toClipboardText(selectedText));
      console.log('Copying to clipboard was successful!', selectedText);
    } catch (err) {
      console.error('Async: Could not copy text: ', err);
    }
  };

  cutText = async () => {
    const { textinput } = this;

    if (textinput.selectionStart === textinput.selectionEnd) {
      console.log('No selection');

      return;
    }

    const { selectionEnd, selectionStart, value } = textinput;
    const target = this.curtext;

    try {
      await navigator.clipboard.writeText(toClipboardText(value.substring(selectionStart!, selectionEnd!)));
    } catch (err) {
      console.error('Async: Could not cut text: ', err);

      return;
    }

    if (!this.isEditing || this.curtext !== target || textinput.value !== value) return;

    if (textinput.selectionStart === selectionStart && textinput.selectionEnd === selectionEnd) {
      replaceTextSelection(textinput, '');
    }
  };

  pasteText = async () => {
    const { textinput } = this;
    const target = this.curtext;
    const clipboardText = fromClipboardText(await navigator.clipboard.readText());

    if (!this.isEditing || this.curtext !== target || document.activeElement !== textinput) return;

    if (clipboardText) {
      const value =
        this.getCurtextType() === TextType.TEXT_PATH ? clipboardText.replaceAll('\u0085', ' ') : clipboardText;

      replaceTextSelection(textinput, value);
    }
  };

  selectAll = () => {
    const { textinput } = this;

    textinput.selectionStart = 0;
    textinput.selectionEnd = textinput.value.length;
  };

  toEditMode = (setCursor = false) => {
    const currentMode = getMouseMode();
    const curtext = this.curtext!;

    this.textinput.disabled = false;
    this.isEditing = true;
    this.allowDbl = false;

    const isContinuousDrawing = useGlobalPreferenceStore.getState()['continuous_drawing'];

    this.previousMode = isContinuousDrawing ? currentMode : 'select';
    setMouseMode('textedit');

    const selectorManager = selector.getSelectorManager();

    selectorManager.requestSelector(curtext)?.show(true, false);
    // Make selector group accept clicks
    // selectorManager.requestSelector(curtext).selectorRect;
    this.init();
    this.valueBeforeEdit = this.textinput.value;

    curtext.style.cursor = 'text';

    if (setCursor) {
      this.setCursor();
    }

    setTimeout(() => {
      this.allowDbl = true;
    }, 300);
  };

  toSelectMode({ newValue = this.textinput.value, shouldClearSelection = false }: ToSelectModeOptions = {}) {
    const curtext = this.curtext!;

    this.textinput.disabled = true;
    this.isEditing = false;
    setMouseMode(this.previousMode);
    this.hideCursor();
    curtext.style.cursor = '';

    if (shouldClearSelection) {
      selectionManager.clearSelection();
    }

    const isTextPath = curtext.getAttribute('data-textpath') === '1';

    if (isTextPath) {
      const selectorManager = selector.getSelectorManager();

      selectorManager.releaseSelector(curtext);
      selectionManager.addToSelection([curtext.parentElement as unknown as SVGElement], true);
    } else {
      selectionManager.addToSelection([curtext], true);
    }

    recalculateDimensions(curtext);

    const batchCmd = new history.BatchCommand('Edit Text');

    if (curtext) {
      if (this.valueBeforeEdit && this.valueBeforeEdit !== newValue) {
        const cmd = new history.ChangeTextCommand(curtext, this.valueBeforeEdit, newValue);

        batchCmd.addSubCommand(cmd);
        currentFileManager.setHasUnsavedChanges(true);
      }

      if (!curtext.textContent?.length) {
        // No content, so delete text
        let deleteCmd: IBatchCommand;

        if (curtext.getAttribute('data-textpath')) {
          const detachCmd = textPathEdit.detachText(curtext.parentNode as SVGGElement, true).cmd;

          if (detachCmd && !detachCmd.isEmpty()) batchCmd.addSubCommand(detachCmd);

          deleteCmd = deleteElements([curtext], true);
        } else {
          deleteCmd = deleteSelectedElements(true);
        }

        if (this.valueBeforeEdit && !deleteCmd.isEmpty()) batchCmd.addSubCommand(deleteCmd);
      } else if (!this.valueBeforeEdit) {
        // New text, so add to history
        batchCmd.addSubCommand(new history.InsertElementCommand(curtext));
      }
    }

    if (!batchCmd.isEmpty()) undoManager.addCommandToHistory(batchCmd);

    this.textinput.blur();
    this.textinput.value = '';
    this.preferredColumn = null;
    this.wrappedEnd = null;
    this.curtext = null;
  }

  setInputElem(elem: HTMLInputElement) {
    this.textinput = elem;
  }

  setFontSize = (val: number) => {
    this.fontSize = val;
  };

  setIsVertical = (val: boolean) => {
    this.isVertical = val;
  };

  clear() {
    const { curtext, isEditing } = this;
    const currentMode = getMouseMode();

    if (currentMode === 'textedit') {
      this.toSelectMode();
    } else if (isEditing && curtext) {
      this.isEditing = false;

      const selectorManager = selector.getSelectorManager();

      selectorManager.releaseSelector(curtext);
      this.hideCursor();
    }
  }

  init() {
    if (!this.curtext) {
      return;
    }

    if (!this.curtext.parentNode) {
      this.curtext = selectionManager.getSelectedElements()[0] as SVGTextElement;

      const selectorManager = selector.getSelectorManager();

      selectorManager.requestSelector(this.curtext)?.show(true, false);
    }

    this.chardata = [];

    const xform = this.curtext.getAttribute('transform');

    this.textbb = getBBox(this.curtext, { ignoreTransform: true });

    if (this.curtext.hasAttribute('data-textpath')) {
      this.matrix = matrixToCanvas(this.curtext);
    } else {
      this.matrix = xform ? svgedit.math.getMatrix(this.curtext) : null;
    }

    this.calculateChardata();
    this.textinput.focus();
    this.curtext.removeEventListener('dblclick', this.selectWord as any);
    this.curtext.addEventListener('dblclick', this.selectWord as any);

    this.setSelection(this.textinput.selectionStart!, this.textinput.selectionEnd!, true);
  }
}

// TextActions Singleton
const textActions = new TextActions();

export default textActions;
