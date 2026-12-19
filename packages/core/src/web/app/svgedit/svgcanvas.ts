/* eslint-disable no-case-declarations */
/* eslint-disable unicorn/no-new-array */
/* eslint-disable ts/no-unused-vars */
/* jslint vars: true, eqeq: true, todo: true, bitwise: true, continue: true, forin: true  */
/*
 * svgcanvas.js
 *
 * Licensed under the MIT License
 *
 * Copyright(c) 2010 Alexis Deveria
 * Copyright(c) 2010 Pavol Rusnak
 * Copyright(c) 2010 Jeff Schiller
 *
 */

// Dependencies:
// 1) jQuery
// 2) pathseg.js
// 3) browser.js
// 4) svgtransformlist.js
// 5) math.js
// 6) units.js
// 7) svgutils.js
// 8) sanitize.js
// 9) history.js
// 10) select.js
// 11) draw.js
// 12) path.js
// 13) coords.js
// 14) recalculate.js
// svgedit libs

import Alert from '@core/app/actions/alert-caller';
import PreviewModeController from '@core/app/actions/beambox/preview-mode-controller';
import grid from '@core/app/actions/canvas/grid';
import { guideLineDrawer } from '@core/app/actions/canvas/guideLines';
import presprayArea from '@core/app/actions/canvas/prespray-area';
import rotaryAxis from '@core/app/actions/canvas/rotary-axis';
import {
  clearAssemblies,
  detachAssemblies,
  writeAssemblies,
} from '@core/app/components/beambox/PathPreview/AssemblyLab/fileScene';
import * as TutorialController from '@core/app/components/tutorials/tutorialController';
import { getAddOnInfo } from '@core/app/constants/addOn';
import { CanvasElements } from '@core/app/constants/canvasElements';
import { SELECTION_COLOR } from '@core/app/constants/canvasOverlay';
import { DEFAULT_VECTOR_COLOR } from '@core/app/constants/color-constants';
import TutorialConstants from '@core/app/constants/tutorial-constants';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getMouseMode, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useStlStore } from '@core/app/stores/stlStore';
import { bitmapScene, referencedBitmapImages } from '@core/app/svgedit/bitmapInstances/scene';
import { CANVAS_ID_ATTR } from '@core/app/svgedit/canvases/constants';
import { isEditableRootChild, isOutsideCanvasScene } from '@core/app/svgedit/canvases/scope';
import { isCommonLineJobPath } from '@core/app/svgedit/commonLine/jobScene';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { isSegmentedJobPath } from '@core/app/svgedit/dashes/jobScene';
import { detachFileNotes, emptyNotes, serializeFileScene, setFileNotes } from '@core/app/svgedit/fileNotes/storage';
import { isKerfJobPath } from '@core/app/svgedit/kerf/jobScene';
import { prepareCutScene } from '@core/app/svgedit/prepareCutScene';
import { ROTARY_ATTRIBUTE, serializeRotary } from '@core/app/svgedit/rotary/document';
import elementIntersectsRect from '@core/app/svgedit/utils/elementIntersectsRect';
import rectsIntersect from '@core/app/svgedit/utils/rectsIntersect';
import { cancelWarp, finishWarp } from '@core/app/svgedit/warp/draft';
import { getAutoFeeder, getPassThrough } from '@core/helpers/addOn';
import { MATERIAL_ATTRIBUTE, serializeMaterial } from '@core/helpers/addOn/innerEngravingMaterial';
import { isTransparentPaint } from '@core/helpers/color/isTransparentPaint';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { getAttributes } from '@core/helpers/element/attribute';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import i18n from '@core/helpers/i18n';
import { getImagesWithSource } from '@core/helpers/image/getImagesWithSource';
import { CopiedReferences } from '@core/helpers/layer/copiedReferences';
import { initLayerConfig } from '@core/helpers/layer/layer-config-helper';
import * as LayerHelper from '@core/helpers/layer/layer-helper';
import logMemory from '@core/helpers/log-memory';
import viewMenu from '@core/helpers/menubar/view';
import randomColor from '@core/helpers/randomColor';
import sanitizeXmlString from '@core/helpers/sanitize-xml-string';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { Units } from '@core/helpers/units';
import units from '@core/helpers/units';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';
import type { IPoint, IRect, PrepareJobScene, SvgStringOptions } from '@core/interfaces/ISVGCanvas';
import type ISVGConfig from '@core/interfaces/ISVGConfig';

import autoAlign from './autoAlign';
import canvasBackground from './canvasBackground';
import currentFileManager from './currentFileManager';
import {
  copyGroupIds,
  GROUP_ANGLES_ATTR,
  GROUP_IDS_ATTR,
  rotateWholeGroups,
  splitIntoUnits,
} from './group/crossLayerGroup';
import changeAttribute from './history/changeAttribute';
import history from './history/history';
import undoManager from './history/undoManager';
import { MouseInteraction } from './interaction/mouse';
import { getEventPageXY } from './interaction/mouse/utils/getEventPoint';
import layerManager from './layer/layerManager';
import { LAYER_VERBAL_NAME_ATTR, ORIGINAL_LAYER_ATTR, toDisplayLayerName } from './layer/layerNames';
import { drawingSubpaths, placeSubpath, subpathAttributes } from './operations/decomposePath';
import {
  copyPathMetadata,
  declaredOpacity,
  declaredPaint,
  groupLeaves,
  simplifyForHistory,
} from './operations/elementUtils';
import setSvgContent from './operations/import/setSvgContent';
import { prepareDividedPaths } from './operations/import/vectorImport/preparePaths';
import { canFillShape, changeInfill, getPaint } from './operations/infill';
import { makeSameSize } from './operations/makeSameSize';
import { moveElements, moveSelectedElements } from './operations/move';
import PathActions from './operations/pathActions';
import { scaleFromPoint } from './operations/scaleFromPoint';
import { stackSelection } from './operations/stackSelection';
import { hasClosedContours } from './path/closedContours';
import selectionManager from './selection';
import { copyForBackgroundSave } from './selection/tempGroupFreeScene';
import selector from './selector';
import { symbolTextAttrs } from './symbolDef/constants';
import { isSymbolDef, isSymbolInstance } from './symbolDef/getters';
import textActions from './text/textactions';
import textEdit from './text/textedit';
import { getStartTransform, recalculateDimensions, setStartTransform } from './transform/recalculate';
import { getRotationAngle, setRotationAngle } from './transform/rotation';
import { hasSizeTransform } from './transform/transformlist';
import { definitionReferences } from './utils/definitionReferences';
import findDefs from './utils/findDef';
import { getBBox, getBBoxFromElements } from './utils/getBBox';
import getMouseTargetSearchRegion from './utils/getMouseTargetSearchRegion';
import { copyPreparedPath } from './utils/preparedPath';
import {
  hasInlineGeometry,
  hasRenderedTransform,
  placementAttributes,
  renderedLocalMatrix,
} from './utils/renderedLocalMatrix';
import { serializedClass, serializedStyle } from './utils/serializedStyle';
import { attributesFor, cornerAttribute, readCorners } from './vertexCorners/model';
import { fitCornerBounds } from './vertexCorners/resize';
import workareaManager from './workarea';

let svgCanvas: ISVGCanvas;
let svgEditor: any;

const { $, svgedit } = window;

getSVGAsync(({ Canvas, Editor }) => {
  svgCanvas = Canvas;
  svgEditor = Editor;
});

const canvasEventEmitter = eventEmitterFactory.createEventEmitter('canvas');

// These fields are identifiers and labels, even when their text looks like a measurement.
// Rounding "0007" to "7" leaves href="#0007" and the original-image table pointing nowhere.
const literalAttributes = new Set([
  ...symbolTextAttrs,
  'id',
  'class',
  'name',
  'href',
  'data-object-name',
  'data-original-path',
  'data-origin-symbol',
  'data-image-symbol',
  'data-ref',
  'data-stl-source',
  'data-params-label',
  CANVAS_ID_ATTR,
  GROUP_IDS_ATTR,
  ORIGINAL_LAYER_ATTR,
  LAYER_VERBAL_NAME_ATTR,
]);

// Class: SvgCanvas
// The main SvgCanvas class that manages all SVG-related functions
//
// Parameters:
// container - The container HTML element that should hold the SVG root element
// config - An object that contains configuration data
export default $.SvgCanvas = function (container: SVGElement, config: ISVGConfig) {
  // Alias Namespace constants
  const NS = svgedit.NS;

  // Default configuration options
  const curConfig: { [key: string]: any } = { ...config };
  var canvas = this;
  const pathActions = PathActions(this);

  // "document" element associated with the container (same as window.document using default svg-editor.js)
  // NOTE: This is not actually a SVG document, but a HTML document.
  var svgdoc = container.ownerDocument;

  this.svgdoc = svgdoc;

  // This is a container for the document being edited, not the document itself.
  var svgroot = svgdoc.importNode(
    svgedit.utilities.text2xml(
      '<svg id="svgroot" xmlns="' +
        NS.SVG +
        '" xlinkns="' +
        NS.XLINK +
        '" xmlns:xlink="' +
        NS.XLINK +
        '" overflow="visible">' +
        '<defs>' +
        '<filter id="canvashadow" filterUnits="objectBoundingBox">' +
        '<feGaussianBlur in="SourceAlpha" stdDeviation="4" result="blur"/>' +
        '<feOffset in="blur" dx="5" dy="5" result="offsetBlur"/>' +
        '<feMerge>' +
        '<feMergeNode in="offsetBlur"/>' +
        '<feMergeNode in="SourceGraphic"/>' +
        '</feMerge>' +
        '</filter>' +
        '</defs>' +
        '</svg>',
    ).documentElement,
    true,
  );

  container.appendChild(svgroot);

  // The actual element that represents the final output SVG element
  var svgcontent = svgdoc.createElementNS(NS.SVG, 'svg') as unknown as SVGSVGElement;

  // This function resets the svgcontent element while keeping it in the DOM.
  var clearSvgContentElement = (canvas.clearSvgContentElement = function () {
    setFileNotes(svgcontent, emptyNotes());
    clearAssemblies(svgcontent);
    while (svgcontent.firstChild) {
      svgcontent.removeChild(svgcontent.firstChild);
    }
    // TODO: Clear out all other attributes first?
    $(svgcontent)
      .attr({
        height: workareaManager.height,
        id: 'svgcontent',
        overflow: 'visible',
        style: 'will-change: scroll-position, contents, transform;',
        width: workareaManager.width,
        x: workareaManager.width,
        xmlns: NS.SVG,
        'xmlns:se': NS.SE,
        'xmlns:xlink': NS.XLINK,
        y: workareaManager.height,
      })
      .appendTo(svgroot);

    viewMenu.initAntiAliasing();
  });

  clearSvgContentElement();

  // Prefix string for element IDs
  var idprefix = 'svg_';

  // Function: setIdPrefix
  // Changes the ID prefix to the given value
  //
  // Parameters:
  // p - String with the new prefix
  canvas.setIdPrefix = function (p: string) {
    idprefix = p;
  };

  // Current svgedit.draw.Drawing object
  // @type {svgedit.draw.Drawing}
  const resetCurrentDrawing = (canvas.resetCurrentDrawing = (content = svgcontent): void => {
    canvas.currentDrawing = new svgedit.draw.Drawing(content, idprefix);
  });

  layerManager.reset(svgcontent as unknown as SVGSVGElement);
  resetCurrentDrawing();

  // Function: getCurrentDrawing
  // Returns the current Drawing.
  // @return {svgedit.draw.Drawing}
  var getCurrentDrawing = (canvas.getCurrentDrawing = function () {
    return canvas.currentDrawing;
  });

  // Object containing data for the currently selected styles
  var all_properties: { [key: string]: any } = {
    shape: {
      fill: (curConfig.initFill.color === 'none' ? '' : '#') + curConfig.initFill.color,
      fill_opacity: curConfig.initFill.opacity,
      fill_paint: null,
      opacity: curConfig.initOpacity,
      stroke: '#' + curConfig.initStroke.color,
      stroke_dasharray: 'none',
      stroke_linecap: 'butt',
      stroke_linejoin: 'miter',
      stroke_opacity: curConfig.initStroke.opacity,
      stroke_paint: null,
      stroke_width: curConfig.initStroke.width,
    },
  };

  // Current shape style properties
  var cur_shape = all_properties.shape;

  // Selection and temp group state managed by selectionManager

  // Function: addSvgElementFromJson
  // Create a new SVG element based on the given object keys/values and add it to the current layer
  // The element will be ran through cleanupElement before being returned
  //
  // Parameters:
  // data - Object with the following keys/values:
  // * element - tag name of the SVG element to create
  // * attr - Object with attributes key-values to assign to the new element
  // * curStyles - Boolean indicating that current style attributes should be applied first
  // * children - Optional array with data objects to be added recursively as children
  //
  // Returns: The new element
  var addSvgElementFromJson = (this.addSvgElementFromJson = function (data) {
    if (typeof data === 'string') {
      return svgdoc.createTextNode(data);
    }

    var shape = svgedit.utilities.getElem(data.attr.id);
    // if shape is a path but we need to create a rect/ellipse, then remove the path
    const currentLayer = layerManager.getCurrentLayerElement()!;

    if (shape && data.element !== shape.tagName) {
      currentLayer.removeChild(shape);
      shape = null;
    }

    if (!shape) {
      shape = svgdoc.createElementNS(NS.SVG, data.element);

      if (currentLayer) {
        currentLayer.appendChild(shape);
      }
    }

    if (data.curStyles) {
      svgedit.utilities.assignAttributes(
        shape,
        {
          fill: cur_shape.fill,
          'fill-opacity': cur_shape.fill_opacity,
          opacity: cur_shape.opacity / 2,
          stroke: cur_shape.stroke,
          'stroke-dasharray': cur_shape.stroke_dasharray,
          'stroke-linecap': cur_shape.stroke_linecap,
          'stroke-linejoin': cur_shape.stroke_linejoin,
          'stroke-opacity': cur_shape.stroke_opacity,
          'stroke-width': cur_shape.stroke_width,
          style: 'pointer-events:inherit',
        },
        100,
      );
    }

    svgedit.utilities.assignAttributes(shape, data.attr, 100);
    svgedit.utilities.cleanupElement(shape);

    // Children
    if (data.children) {
      data.children.forEach(function (child) {
        shape.appendChild(addSvgElementFromJson(child));
      });
    }

    $(shape).mouseover(canvas.handleGenerateSensorArea).mouseleave(canvas.handleGenerateSensorArea);

    if (shape.tagName === 'image') {
      layerManager.checkGradient();
    } else {
      layerManager.checkVector();
    }

    return shape;
  });

  // import svgtransformlist.js
  var getTransformList = (canvas.getTransformList = svgedit.transformlist.getTransformList);

  // import from math.js.
  var transformPoint = svgedit.math.transformPoint;
  var matrixMultiply = (canvas.matrixMultiply = svgedit.math.matrixMultiply);

  canvas.hasMatrixTransform = svgedit.math.hasMatrixTransform;

  var transformListToTransform = (canvas.transformListToTransform = svgedit.math.transformListToTransform);
  const SENSOR_AREA_RADIUS = 10;

  // initialize from units.js
  // send in an object implementing the ElementContainer interface (see units.js)
  svgedit.units.init({
    getElement: svgedit.utilities.getElem,
    getHeight: () => workareaManager.height,
    getRoundDigits: function () {
      return save_options.round_digits;
    },
    getWidth: () => workareaManager.width,
  });
  // import from units.js
  canvas.convertToNum = svgedit.units.convertToNum;

  // import from svgutils.js
  svgedit.utilities.init({
    copyPreparedPath,
    createCopiedReferences: () => new CopiedReferences(),
    getDOMContainer: function () {
      return container;
    },
    getDOMDocument: function () {
      return svgdoc;
    },
    // TODO: replace this mostly with a way to get the current drawing.
    getSelectedElements: function () {
      return selectionManager.getSelectedElements();
    },
    getSVGContent: function () {
      return svgcontent;
    },
    getSVGRoot: function () {
      return svgroot;
    },
  });
  canvas.findDefs = findDefs;
  canvas.getUrlFromAttr = svgedit.utilities.getUrlFromAttr;

  var getHref = (canvas.getHref = svgedit.utilities.getHref);
  var setHref = (canvas.setHref = svgedit.utilities.setHref);

  // Export for .js files
  canvas.getBBox = (elem: SVGGraphicsElement) => getBBox(elem);
  svgedit.utilities.getBBox = (elem: SVGGraphicsElement) => getBBox(elem, { ignoreTransform: true });
  canvas.getRotationAngle = svgedit.utilities.getRotationAngle;

  var getElem = (canvas.getElem = svgedit.utilities.getElem);

  canvas.getRefElem = svgedit.utilities.getRefElem;
  canvas.assignAttributes = svgedit.utilities.assignAttributes;

  this.cleanupElement = svgedit.utilities.cleanupElement;

  // Map of deleted reference elements
  const removedElements: Partial<Record<string, Element>> = {};

  // import from sanitize.js
  var nsMap = svgedit.getReverseNS();

  canvas.sanitizeSvg = svgedit.sanitize.sanitizeSvg;

  // import from history.js
  var MoveElementCommand = history.MoveElementCommand;
  var InsertElementCommand = history.InsertElementCommand;
  var RemoveElementCommand = history.RemoveElementCommand;
  var ChangeElementCommand = history.ChangeElementCommand;
  var BatchCommand = history.BatchCommand;
  var call: any;

  const cmdElements = new Set<Element>();
  let cmdDepth = 0;
  const onBefore = () => {
    if (cmdDepth === 0) {
      cmdElements.clear();
    }

    cmdDepth += 1;
  };

  const onAfter = () => {
    cmdDepth -= 1;

    if (cmdDepth === 0) {
      const elems = Array.from(cmdElements);

      call('changed', elems);
      cmdElements.clear();
    }
  };

  undoManager.setHandler({
    handleHistoryEvent: (eventType, cmd) => {
      const EventTypes = history.HistoryEventTypes;

      if (eventType === EventTypes.BEFORE_UNAPPLY || eventType === EventTypes.BEFORE_APPLY) {
        onBefore();
        // not finished: that would add a command while another one is being applied
        cancelWarp();
        selectionManager.clearSelection();
      } else if (eventType === EventTypes.AFTER_APPLY || eventType === EventTypes.AFTER_UNAPPLY) {
        try {
          var elems = cmd.elements();

          canvas.pathActions.handleHistoryEvent(eventType, cmd);
          elems.forEach((elem) => cmdElements.add(elem));

          var cmdType = cmd.type();
          var isApply = eventType === EventTypes.AFTER_APPLY;

          if (cmdType === MoveElementCommand.type()) {
            // Layer state rebuild is handled by the central layerManager.resync() after undo/redo
            // Conversion only reparents the original artwork inside its existing layer.
            // Retinting it here would overwrite stroke widths and fill opacity on undo.
            const sameLayer =
              cmd.newParent instanceof Element &&
              isSymbolInstance(cmd.newParent) &&
              cmd.newParent.parentNode === cmd.oldParent;

            if (!sameLayer) {
              elems.forEach((elem) => {
                if (!elem.classList.contains('layer')) {
                  updateElementColor(elem, { preserveFillOpacity: true, preserveStrokeWidth: true });
                }
              });
            }
          } else if (cmdType === InsertElementCommand.type() || cmdType === RemoveElementCommand.type()) {
            if (cmdType === InsertElementCommand.type()) {
              if (isApply) {
                restoreRefElems(cmd.elem);

                if (cmd.elem.id === 'svgcontent') {
                  svgcontent = cmd.elem;
                }
              }
            } else if (!isApply) {
              restoreRefElems(cmd.elem);

              if (cmd.elem.id === 'svgcontent') {
                svgcontent = cmd.elem;
              }
            }
          } else if (cmdType === ChangeElementCommand.type()) {
            var values = isApply ? cmd.newValues : cmd.oldValues;
            const changedValues = Object.keys(values);

            if (changedValues.includes('transform')) {
              svgedit.transformlist.removeElementFromListMap(cmd.elem);
            }
            // This is resolved in later versions of webkit, perhaps we should
            // have a featured detection for correct 'use' behavior?
            // ——————————
            // Remove & Re-add hack for Webkit (issue 775)
            // if (cmd.elem.tagName === 'use' && svgedit.browser.isWebkit()) {
            //	var elem = cmd.elem;
            //	if (!elem.getAttribute('x') && !elem.getAttribute('y')) {
            //		var parent = elem.parentNode;
            //		var sib = elem.nextSibling;
            //		parent.removeChild(elem);
            //		parent.insertBefore(elem, sib);
            //	}
            // }
          } else if (cmdType === BatchCommand.type()) {
            // Actions may create or remove layers
            if (
              [
                'Clone Layer(s)',
                'Create Layer',
                'Delete Layer(s)',
                'Import DXF',
                'Import SVG',
                'Merge Layer',
                'Merge Layer(s)',
                'Split Full Color Layer',
              ].includes(cmd.text)
            ) {
              presprayArea.togglePresprayArea();
            }

            const textElems = elems.filter((elem) => elem.tagName === 'text') as SVGTextElement[];

            for (let i = 0; i < textElems.length; i++) {
              const textElem = textElems[i];
              // Reflow history already restores the exact pivot. Re-centering a
              // rotated label here would shift the first glyph on undo.
              const angle = cmd.text === 'Change text metrics' ? 0 : getRotationAngle(textElem);

              if (angle !== 0) setRotationAngle(textElem, 0, { addToHistory: false });

              textEdit.renderText(textElem);

              if (angle !== 0) setRotationAngle(textElem, angle, { addToHistory: false });
            }
          }
        } finally {
          onAfter();
        }
      }
    },
    renderText: textEdit.renderText,
  });
  canvas.undoMgr = undoManager;

  const addCommandToHistory = function (cmd) {
    canvas.undoMgr.addCommandToHistory(cmd);
  };

  this.addCommandToHistory = addCommandToHistory;

  canvasBackground.setupBackground(
    [3000, 2100], // Will be update after workareaManager init
    () => svgroot,
    () => svgcontent,
  );

  workareaManager.init(useDocumentStore.getState()['workarea']);
  grid.init(workareaManager.zoomRatio);
  guideLineDrawer.init();
  autoAlign.init();
  presprayArea.generatePresprayArea();
  rotaryAxis.init();

  // import from select.js
  selector.init({
    createSVGElement: function (jsonMap) {
      return canvas.addSvgElementFromJson(jsonMap);
    },
    currentZoom: () => workareaManager.zoomRatio,
    svgContent: () => svgcontent,
    svgRoot: () => svgroot,
  });

  // this object manages selectors for us
  var selectorManager = (this.selectorManager = selector.getSelectorManager());

  // Import from path.js
  svgedit.path.init({
    getCurrentZoom: () => workareaManager.zoomRatio,
    getSVGRoot: () => svgroot,
    selectionColor: SELECTION_COLOR,
  });

  const refAttrs = ['clip-path', 'fill', 'filter', 'marker-end', 'marker-mid', 'marker-start', 'mask', 'stroke'];

  var elData = $.data;

  // Animation element to change the opacity of any newly created element
  this.opacityAnimation = document.createElementNS(NS.SVG, 'animate') as unknown as SVGAnimateElement;
  $(this.opacityAnimation)
    .attr({
      attributeName: 'opacity',
      begin: 'indefinite',
      dur: 1,
      fill: 'freeze',
    })
    .appendTo(svgroot);

  var restoreRefElems = (canvas.restoreRefElems = function (elem) {
    // Look for missing reference elements, restore any found
    if (!elem || elem.tagName === 'STYLE' || elem.classList.contains('layer')) {
      return;
    }

    for (let i = 0; i < refAttrs.length; i += 1) {
      const attrName = refAttrs[i];

      if (attrName === 'filter' && ['image', 'use'].includes(elem.tagName)) {
        continue;
      }

      const attrVal = elem.getAttribute(attrName);

      if (attrVal && attrVal.indexOf('url(') === 0) {
        const id = svgedit.utilities.getUrlFromAttr(attrVal).substr(1);
        const ref = getElem(id);

        if (!ref && removedElements[id]) {
          findDefs()?.appendChild(removedElements[id]);
          delete removedElements[id];
        }
      }
    }

    const childs = elem.getElementsByTagName('*');

    if (childs.length) {
      for (let i = 0; i < childs.length; i++) {
        restoreRefElems(childs[i]);
      }
    }
  });

  // Object to contain image data for raster images that were found encodable
  const encodableImages: Partial<Record<string, false | string>> = {};

  // Object with save options
  const save_options: { [key: string]: any } = {
    round_digits: 5,
  };

  let started = false;

  // String with an element's initial transform attribute value

  // String indicating the current editor mode

  // String with the current direction in which an element is being resized
  let current_resize_mode = 'none';

  // Object with IDs for imported files, to see if one was already added
  const import_ids = {};

  // Current general properties
  let cur_properties = cur_shape;

  // Array with selected elements' Bounding box object
  //	selectedBBoxes = new Array(1),

  // The DOM element that was just selected

  // DOM element for selection rectangle drawn by the user
  let rubberBox: null | SVGRectElement = null;

  let curBBoxes = [];

  // Canvas point for the most recent right click
  let lastClickPoint: IPoint | null = null;

  let root_sctm: null | SVGMatrix = null;

  this.clearBoundingBox = () => {
    curBBoxes = [];
  };
  this.getContainer = () => container;
  this.getContentElem = () => svgcontent;
  this.setContentElem = (content) => {
    svgcontent = content;
  };
  this.getCurrentConfig = () => curConfig;
  this.getCurrentResizeMode = () => current_resize_mode;
  this.getCurrentShape = () => cur_shape;
  this.getCurrentZoom = () => workareaManager.zoomRatio;
  this.getLastClickPoint = () => lastClickPoint;
  this.getMode = function () {
    return getMouseMode();
  };
  this.getRoot = () => svgroot;
  this.getRootElem = () => svgroot;
  this.getRootScreenMatrix = () => root_sctm;
  this.getRubberBox = () => rubberBox;
  this.getStarted = () => started;
  this.setRootScreenMatrix = (matrix: SVGMatrix) => {
    root_sctm = matrix;
  };
  this.setCurrentResizeMode = (mode: string) => {
    current_resize_mode = mode;
  };
  this.setCurrentStyleProperties = (key: string, value: number | string) => {
    cur_properties[key] = value;
  };
  this.setLastClickPoint = (point: IPoint) => {
    lastClickPoint = point;
  };

  this.unsafeAccess = {
    setRubberBox: (v: SVGRectElement) => {
      rubberBox = v;
    },
    setStarted: (v: boolean) => {
      started = v;
    },
  };

  this.importIds = function () {
    return import_ids;
  };

  // This method rounds the incoming value to the nearest value based on the zoom value
  this.round = function (val) {
    return Math.round(val * workareaManager.zoomRatio) / workareaManager.zoomRatio;
  };

  // This method sends back an array or a NodeList full of elements that
  // intersect the multi-select rubber-band-box on the current_layer only.
  //
  // We brute-force getIntersectionList for browsers that do not support it (Firefox).
  //
  // Reference:
  // Firefox does not implement getIntersectionList(), see https://bugzilla.mozilla.org/show_bug.cgi?id=501421
  var getIntersectionList = (this.getIntersectionList = function (rect?: IRect) {
    if (rubberBox == null) {
      return null;
    }

    var rubberBBox;

    if (!rect) {
      rubberBBox = rubberBox.getBBox();

      var o;
      var bb = svgcontent.createSVGRect();

      for (o in rubberBBox) {
        bb[o] = rubberBBox[o] / workareaManager.zoomRatio;
      }
      rubberBBox = bb;
    } else {
      rubberBBox = svgcontent.createSVGRect();
      rubberBBox.x = rect.x;
      rubberBBox.y = rect.y;
      rubberBBox.width = rect.width;
      rubberBBox.height = rect.height;
    }

    var resultList = null;

    if (resultList == null) {
      resultList = [];

      if (!curBBoxes.length) {
        // Cache all bboxes
        curBBoxes = getVisibleElementsAndBBoxes();
      }

      var i = curBBoxes.length;
      // precise check only for rubber-band selection; getMouseTarget's sensor
      // region relies on plain bbox candidates
      const contentCtmInverse = rect ? null : svgcontent.getScreenCTM()?.inverse();

      while (i--) {
        if (!rubberBBox.width) {
          continue;
        }

        if (rectsIntersect(rubberBBox, curBBoxes[i].bbox)) {
          if (contentCtmInverse && !elementIntersectsRect(curBBoxes[i].elem, rubberBBox, contentCtmInverse)) {
            continue;
          }

          resultList.push(curBBoxes[i].elem);
        }
      }
    }

    // because using square-bracket notation is allowed:
    // http://www.w3.org/TR/DOM-Level-2-Core/ecma-script-binding.html
    return resultList;
  });

  // Function: getVisibleElements
  // Get all elements that have a BBox (excludes <defs>, <title>, etc).
  // Note that 0-opacity, off-screen etc elements are still considered "visible"
  // for this function
  //
  // Parameters:
  // parent - The parent DOM element to search within
  //
  // Returns:
  // An array with all "visible" elements.
  var getVisibleElements = (this.getVisibleElements = function (parent?) {
    if (!parent) {
      // Prevent layers from being included; another canvas of the document takes no part in editing
      parent = $(svgcontent)
        .children()
        .filter((_: number, child: Element) => isEditableRootChild(child));
    }

    var contentElems: SVGGraphicsElement[] = [];

    $(parent)
      .children()
      .each(function (i, elem) {
        if (elem.getBBox) {
          contentElems.push(elem);
        }
      });

    return contentElems.reverse();
  });

  // Function: getVisibleElementsAndBBoxes
  // Get all elements that have a BBox (excludes <defs>, <title>, etc).
  // Note that 0-opacity, off-screen etc elements are still considered "visible"
  // for this function
  //
  // Parameters:
  // parent - The parent DOM element to search within
  //
  // Returns:
  // An array with objects that include:
  // * elem - The element
  // * bbox - The element's BBox as retrieved from getBBox
  var getVisibleElementsAndBBoxes = (this.getVisibleElementsAndBBoxes = function (parent?) {
    if (!parent) {
      // Prevent layers from being included; another canvas of the document takes no part in editing
      parent = $(svgcontent)
        .children()
        .filter((_: number, child: Element) => isEditableRootChild(child));
    }

    const contentElems = [];

    for (let i = 0; i < parent.length; i++) {
      const childNodes = parent[i].childNodes;

      if (childNodes) {
        for (let j = 0; j < childNodes.length; j++) {
          const elem = childNodes[j];

          if (
            [
              'clipPath',
              'defs',
              'feGaussianBlur',
              'linearGradient',
              'marker',
              'mask',
              'pattern',
              'radialGradient',
              'stop',
              'switch',
              'symbol',
            ].includes(elem.tagName)
          ) {
            continue;
          }

          if (elem.getBBox) {
            const bbox = getBBox(elem, { ignoreRotation: false });

            contentElems.push({
              bbox,
              elem,
            });
          }
        }
      }
    }

    return contentElems.reverse();
  });

  // Function: groupSvgElem
  // Wrap an SVG element into a group element, mark the group as 'gsvg'
  //
  // Parameters:
  // elem - SVG element to wrap
  var groupSvgElem = (this.groupSvgElem = function (elem: any) {
    var g = document.createElementNS(NS.SVG, 'g');

    elem.parentNode.replaceChild(g, elem);
    $(g).append(elem).data('gsvg', elem)[0].id = getNextId();
  });

  // Set scope for these functions
  var getId: any;
  var getNextId: any;

  (function (c) {
    type Handler = (canvas: ISVGCanvas, arg?: unknown) => unknown;

    // Object to contain editor event names and callback functions
    var events: Partial<Record<string, false | Handler>> = {};

    getId = c.getId = function () {
      return getCurrentDrawing().getId();
    };
    getNextId = c.getNextId = function () {
      return getCurrentDrawing().getNextId();
    };

    // Function: call
    // Run the callback function associated with the given event
    //
    // Parameters:
    // event - String with the event name
    // arg - Argument to pass through to the callback function
    call = c.call = function (event: string, arg?: unknown) {
      if (events[event]) {
        return events[event](this, arg);
      }
    };

    // Function: bind
    // Attaches a callback function to an event
    //
    // Parameters:
    // event - String indicating the name of the event
    // f - The callback function to bind to the event
    //
    // Return:
    // The previous event
    c.bind = function (event: string, f: false | Handler) {
      var old = events[event];

      events[event] = f;

      return old;
    };
  })(canvas);

  const sanitizeDocument = (newDoc: Document) => {
    this.sanitizeSvg(newDoc.documentElement);
    detachFileNotes(newDoc.documentElement);
    detachAssemblies(newDoc.documentElement);

    return newDoc.getElementsByTagNameNS(NS.SVG as string, 'path') as HTMLCollectionOf<SVGPathElement>;
  };

  const preparePath = (path: SVGPathElement) => {
    if (!readCorners(path)) {
      path.removeAttribute(cornerAttribute);
      path.setAttribute('d', pathActions.convertPath(path));
      pathActions.fixEnd(path);
    }

    // Reducing a mixed list around a detached path's bounding box can move it
    // outside the bed. The SVG already records the exact pivot and transform order.
    const transform = path.getAttribute('transform');

    if (transform?.includes('rotate(') && path.transform.baseVal.numberOfItems > 1) return;

    if (transform || path.hasAttribute('data-textpath')) recalculateDimensions(path);
  };

  this.prepareSvg = function (newDoc) {
    for (const path of sanitizeDocument(newDoc)) preparePath(path);
  };

  this.prepareDividedSvg = (newDoc: Document, isCurrent: () => boolean) =>
    prepareDividedPaths(sanitizeDocument(newDoc), preparePath, isCurrent, svgedit.math.transformPoint);

  // Function: ffClone
  // Hack for Firefox bugs where text element features aren't updated or get
  // messed up. See issue 136 and issue 137.
  // This function clones the element and re-selects it
  // TODO: Test for this bug on load and add it to "support" object instead of
  // browser sniffing
  //
  // Parameters:
  // elem - The (text) DOM element to clone
  var ffClone = function (elem: SVGElement) {
    if (!svgedit.browser.isGecko()) {
      return elem;
    }

    var clone = elem.cloneNode(true) as SVGElement;

    elem.parentNode?.insertBefore(clone, elem);
    elem.parentNode?.removeChild(elem);
    selectorManager.releaseSelector(elem);

    const selectedElements = selectionManager.getSelectedElements();

    selectedElements[0] = clone;
    selectionManager.setSelectedElements([...selectedElements]);
    selectorManager.requestSelector(clone)?.show(true);

    return clone;
  };

  // exported for use in js svgnest, can remove after refactoring it
  this.setRotationAngle = setRotationAngle;

  // Function: recalculateAllSelectedDimensions
  // Runs recalculateDimensions on the selected elements,
  // adding the changes to a single batch command
  var recalculateAllSelectedDimensions = (this.recalculateAllSelectedDimensions = function (isSubCommand = false) {
    const batchCmd = new history.BatchCommand(current_resize_mode === 'none' ? 'position' : 'size');
    const selectedElements = selectionManager.getSelectedElements();

    var i = selectedElements.length;

    while (i--) {
      var elem = selectedElements[i];
      //			if (svgedit.utilities.getRotationAngle(elem) && !svgedit.math.hasMatrixTransform(getTransformList(elem))) {continue;}
      const cmd = recalculateDimensions(elem);

      if (cmd && !cmd.isEmpty()) {
        batchCmd.addSubCommand(cmd);
      }
    }

    if (!batchCmd.isEmpty()) {
      if (!isSubCommand) {
        addCommandToHistory(batchCmd);
      }

      call('changed', selectedElements);
    }

    return batchCmd;
  });

  // Debug tool to easily see the current matrix in the browser's console
  const logMatrix = function (m: SVGMatrix) {
    console.log([m.a, m.b, m.c, m.d, m.e, m.f]);
  };

  // TODO: could use slice here to make this faster?
  // TODO: should the 'selected' handler

  // Function: selectAllInCurrentLayer
  // Clears the selection, then adds all elements in the current layer to the selection.
  this.selectAllInCurrentLayer = function () {
    const currentLayer = layerManager.getCurrentLayerElement();

    if (currentLayer && currentLayer.getAttribute('data-lock') !== 'true') {
      setMouseMode('select');

      const elemsToAdd = (Array.from(currentLayer.childNodes) as SVGElement[]).filter(
        (c: SVGElement) => !CanvasElements.defElems.includes(c.tagName),
      );

      if (elemsToAdd.length < 1) {
        console.warn('Selecting empty layer in "selectAllInCurrentLayer"');
      } else {
        selectionManager.multiSelect(elemsToAdd);
        svgEditor.updateContextPanel();
      }
    }
  };

  /**
   * Select All element in canvas except locked layer
   * @returns {null}
   */
  this.selectAll = () => {
    selectionManager.clearSelection();
    setMouseMode('select');

    const allLayers = layerManager.getAllLayers();
    const elemsToSelect: SVGElement[] = [];

    for (let i = allLayers.length - 1; i >= 0; i--) {
      const layerElement = allLayers[i].getGroup();

      if (
        layerElement &&
        layerElement.parentNode &&
        layerElement.getAttribute('data-lock') !== 'true' &&
        layerElement.getAttribute('display') !== 'none'
      ) {
        const elemsToAdd = (Array.from(layerElement.childNodes) as SVGElement[]).filter(
          (node: SVGElement) => !CanvasElements.defElems.includes(node.tagName),
        );

        elemsToSelect.push(...elemsToAdd);
      }
    }

    if (elemsToSelect.length > 0) {
      selectionManager.multiSelect(elemsToSelect);
      svgEditor.updateContextPanel();
    }
  };

  /**
   * Gets the desired element from a mouse event
   * @param {MouseEvent} evt Event object from the mouse event
   * @param {boolean} allowTempGroup (deafult true) allow to return temp group, else return child of temp group
   * @returns {Element} mouse target element
   */
  const getMouseTarget = function (evt, allowTempGroup = true) {
    if (evt == null) {
      return null;
    }

    var mouseTarget = evt.target;

    var $target = $(mouseTarget);

    // If it's a selection grip, return the grip parent
    if ($target.closest('#selectorParentGroup').length) {
      // While we could instead have just returned mouseTarget,
      // this makes it easier to indentify as being a selector grip
      return selectorManager.selectorParentGroup;
    }

    const rootScreenCTM = svgcontent.getScreenCTM()?.inverse() ?? new DOMMatrix();
    const { x, y } = getEventPageXY(evt);
    const pt = svgedit.math.transformPoint(x, y, rootScreenCTM);

    const zoom = workareaManager.zoomRatio;
    const sensorRadius = svgedit.browser.isTouch() ? 25 : 20;
    // region around the pointer that covers the stroke sensor below at every zoom level
    const selectionRegion = getMouseTargetSearchRegion(pt, zoom, sensorRadius);
    // A linked baseline sits underneath its glyphs. Its enlarged stroke sensor
    // must not steal a direct click or drag on the rendered label.
    const intersectList = $target.closest('text[data-textpath]').length
      ? []
      : (getIntersectionList(selectionRegion) ?? []).reverse();

    curBBoxes = [];

    const clickPoint = svgcontent.createSVGPoint();

    for (let i = 0; i < intersectList.length; i++) {
      let pointInStroke = false;
      const elem = intersectList[i];

      if (elem === mouseTarget) {
        break;
      }

      if (!elem.isPointInStroke || typeof elem.isPointInStroke !== 'function') {
        continue;
      }

      const layer = LayerHelper.getObjectLayer(elem);

      if (layer && layer.elem) {
        const layerElement = layer.elem;

        if (layerElement.getAttribute('display') === 'none' || layerElement.getAttribute('data-lock') === 'true') {
          continue;
        }
      }

      const tlist = svgedit.transformlist.getTransformList(elem);
      const tm = svgedit.math.transformListToTransform(tlist).matrix.inverse();
      const x = tm.a * pt.x + tm.c * pt.y + tm.e;
      const y = tm.b * pt.x + tm.d * pt.y + tm.f;

      clickPoint.x = x;
      clickPoint.y = y;

      const originalStrokeWidth = elem.getAttribute('stroke-width');
      const originalVectorEffect = elem.getAttribute('vector-effect');

      elem.setAttribute('stroke-width', sensorRadius / zoom);
      elem.removeAttribute('vector-effect');

      if (elem.isPointInStroke(clickPoint)) {
        mouseTarget = elem;
        pointInStroke = true;
      }

      if (originalStrokeWidth) {
        elem.setAttribute('stroke-width', originalStrokeWidth);
      } else {
        elem.removeAttribute('stroke-width');
      }

      if (originalVectorEffect) elem.setAttribute('vector-effect', originalVectorEffect);

      if (pointInStroke) {
        break;
      }
    }

    if (mouseTarget === svgroot) {
      const mouseX = pt.x * zoom;
      const mouseY = pt.y * zoom;

      if (canvas.sensorAreaInfo && !PreviewModeController.isPreviewMode) {
        if (document.body.contains(canvas.sensorAreaInfo.elem)) {
          const dist = Math.hypot(canvas.sensorAreaInfo.x - mouseX, canvas.sensorAreaInfo.y - mouseY);

          if (dist < SENSOR_AREA_RADIUS) {
            mouseTarget = canvas.sensorAreaInfo.elem;
          }
        } else {
          canvas.sensorAreaInfo = null;
        }
      }
    }

    // if it was a <use>, Opera and WebKit return the SVGElementInstance
    if (mouseTarget.correspondingUseElement) {
      mouseTarget = mouseTarget.correspondingUseElement;
    }

    // for foreign content, go up until we find the foreignObject
    // WebKit browsers set the mouse target to the svgcanvas div
    if ([NS.HTML, NS.MATH].includes(mouseTarget.namespaceURI) && mouseTarget.id !== 'svgcanvas') {
      while (mouseTarget.nodeName !== 'foreignObject') {
        mouseTarget = mouseTarget.parentNode;

        if (!mouseTarget) {
          return svgroot;
        }
      }
    }

    // Get the desired mouseTarget with jQuery selector-fu
    // If it's root-like, select the root
    const currentLayer = layerManager.getCurrentLayerElement();

    if ([container, currentLayer, svgcontent, svgroot].includes(mouseTarget)) {
      return svgroot;
    }

    if (!mouseTarget) {
      return svgroot;
    }

    // // go up until we hit a child of a layer
    while (mouseTarget.parentNode.parentNode.tagName === 'g') {
      mouseTarget = mouseTarget.parentNode;
    }

    if (allowTempGroup && mouseTarget.parentNode.getAttribute('data-tempgroup') === 'true') {
      mouseTarget = mouseTarget.parentNode;
    }
    // Webkit bubbles the mouse event all the way up to the div, so we
    // set the mouseTarget to the svgroot like the other browsers
    // if (mouseTarget.nodeName.toLowerCase() === 'div') {
    //     mouseTarget = svgroot;
    // }

    return mouseTarget;
  };

  this.getMouseTarget = getMouseTarget;

  // Function: handleGenerateSensorArea
  // handle for pure contour elements, enlarge sensor area;
  this.handleGenerateSensorArea = (evt) => {
    // if dx or dy !== 0, then we are moving elements. Don't update sensor area info.
    if (
      getMouseMode() === 'select' &&
      (!this.sensorAreaInfo || (this.sensorAreaInfo.dx === 0 && this.sensorAreaInfo.dy === 0))
    ) {
      if (evt.target.id.match(/grip/i) || evt.target.id.includes('stretch')) {
        return;
      }

      const zoom = workareaManager.zoomRatio;
      const rootSctm = ($('#svgcontent')[0] as any).getScreenCTM()?.inverse() ?? new DOMMatrix();
      const { x, y } = getEventPageXY(evt);
      const pt = svgedit.math.transformPoint(x, y, rootSctm);
      const mouseX = pt.x * zoom;
      const mouseY = pt.y * zoom;

      this.sensorAreaInfo = { dx: 0, dy: 0, elem: evt.target, x: mouseX, y: mouseY };
    }
  };

  MouseInteraction.register(this);

  canvas.textActions = textActions;

  // TODO: Migrate all of this code into path.js
  // Group: Path edit functions
  canvas.pathActions = pathActions;
  // end pathActions

  // Group: Serialization

  // Function: removeUnusedDefElems
  // Looks at DOM elements inside the <defs> to see if they are referred to,
  // removes them from the DOM if they are not.
  //
  // Returns:
  // The amount of elements that were removed
  var removeUnusedDefElems = (this.removeUnusedDefElems = function () {
    var defs = svgcontent.getElementsByTagNameNS(NS.SVG, 'defs');

    if (!defs || !defs.length) {
      return 0;
    }

    const references = definitionReferences(svgcontent);
    var numRemoved = 0;

    const isDefUsed = (node) => {
      const id = node.id;

      if (id && references.has(id)) {
        return true;
      }

      if (node.nodeType === 3 || !node.getAttribute) {
        return false;
      }

      // a symbol definition stays without instances until it is deleted (docs/prd/symbol.md S12)
      if (isSymbolDef(node)) {
        return true;
      }

      const originSymbol = node.getAttribute('data-origin-symbol');

      if (originSymbol && references.has(originSymbol)) {
        return true;
      }

      const imageSymbol = node.getAttribute('data-image-symbol');

      if (imageSymbol && references.has(imageSymbol)) {
        return true;
      }

      return false;
    };

    // A reference can target any descendant of a definition. Test the
    // subtree before removing anything, stopping at the first live target.
    const usedInTree = (node: Element): boolean => {
      if (isDefUsed(node)) return true;

      for (let child = node.firstElementChild; child; child = child.nextElementSibling) {
        if (usedInTree(child)) return true;
      }

      return false;
    };
    const removeUnusedDef = (node) => {
      if (usedInTree(node)) return true;

      // Good bye node
      removedElements[node.id] = node;

      if (node.parentNode) {
        node.parentNode.removeChild(node);
      } else {
        node.remove();
      }

      numRemoved++;

      return false;
    };

    $(defs)
      .children('linearGradient, radialGradient, filter, marker, svg, symbol')
      .toArray()
      .map((def) => removeUnusedDef(def));

    return numRemoved;
  });

  // Function: svgCanvasToString
  // Main function to set up the SVG content for output
  //
  // Returns:
  // String containing the SVG image for output
  this.svgCanvasToString = function (opts: SvgStringOptions & { prepareJobScene?: PrepareJobScene } = {}) {
    // keep calling it until there are none to remove
    const { canvasId, fixTopExpansion, keepEditing, unit } = opts;

    const source = keepEditing
      ? copyForBackgroundSave(
          svgcontent,
          layerManager.getCurrentLayerName(),
          document.querySelector('#svg_defs defs') ?? undefined,
        )
      : svgcontent;

    // clearing throws away a path the pen is still drawing and ends node editing
    if (!keepEditing) {
      svgedit.utilities.moveDefsIntoSvgContent();
      cancelWarp();
      pathActions.clear();
    }

    // Keep SVG-Edit comment on top
    $.each(source.childNodes, function (i, node) {
      if (i && node.nodeType === 8 && node.data.includes('Created with')) {
        source.insertBefore(node, source.firstChild);
      }
    });

    const documentState = useDocumentStore.getState();
    const workarea: WorkAreaModel = documentState.workarea;
    const addOnInfo = getAddOnInfo(workarea);
    const isUsingDiode = !!(documentState['enable-diode'] && addOnInfo.hybridLaser);
    const isUsingAF = !!documentState['enable-autofocus'];

    source.setAttribute('data-rotary_mode', documentState.rotary_mode ? 'true' : 'false');

    if (!opts.expandDashes && (documentState.rotary_mode || documentState['rotary-object'])) {
      source.setAttribute(ROTARY_ATTRIBUTE, serializeRotary(documentState));
    } else {
      source.removeAttribute(ROTARY_ATTRIBUTE);
    }

    source.setAttribute('data-en_diode', String(isUsingDiode));
    source.setAttribute('data-en_af', String(isUsingAF));

    if (getAutoFeeder({ addOnInfo })) {
      source.setAttribute('data-auto-feeder-height', documentState['auto-feeder-height']!.toFixed(2));
    }

    if (getPassThrough({ addOnInfo })) {
      source.setAttribute('data-pass_through', documentState['pass-through-height']!.toFixed(2));
    }

    source.setAttribute('data-workarea', workarea);

    // inner engraving mode travels with the file the same way rotary does, so reopening a .beam
    // brings back the 3D canvas rather than showing the projection rects as flat rectangles
    if (documentState['inner-engraving']) {
      source.setAttribute('data-inner-engraving', 'true');
      // the material decides the refraction compensation and the Z range of every export, so it
      // travels with the file too; svgToString escapes the JSON quotes
      source.setAttribute(MATERIAL_ATTRIBUTE, serializeMaterial(documentState));
    } else {
      source.removeAttribute('data-inner-engraving');
      source.removeAttribute(MATERIAL_ATTRIBUTE);
    }

    const serialize = (scene: Element): string => {
      const output = this.svgToString(scene, 0, unit, fixTopExpansion, canvasId, opts.includeFileNotes);

      logMemory('svgCanvasToString: serialized', output.length);

      const sanitized = sanitizeXmlString(output);

      console.log('Sanitized Result', output.length, sanitized.length);

      return sanitized;
    };

    const finish = (prepared: Element) => {
      let scene = bitmapScene(prepared, canvasId, opts.expandDashes || Boolean(opts.prepareJobScene));

      if (!opts.prepareJobScene) return serialize(scene);

      if (scene === svgcontent) scene = scene.cloneNode(true) as Element;

      // Release live defs before clipping or rotary work can inspect the document.
      return Promise.resolve(scene)
        .then(opts.prepareJobScene)
        .then(() => serialize(scene));
    };

    try {
      const prepared = opts.expandDashes
        ? prepareCutScene(source, canvasId, workarea, workareaManager.taskMinY, opts.signal)
        : source;

      // Only detached scenes can await the worker. Finish solid jobs synchronously
      // while their definitions are still present, before restoring the editor.
      return prepared instanceof Promise ? prepared.then(finish) : finish(prepared);
    } finally {
      if (!keepEditing) svgedit.utilities.moveDefsOutfromSvgContent();
    }
  };

  // Function: svgToString
  // Sub function ran on each SVG element to convert it to a string as desired
  //
  // Parameters:
  // elem - The SVG element to convert
  // indent - Integer with the amount of spaces to indent this tag
  //
  // Returns:
  // String with the given element as an SVG tag
  this.svgToString = function (
    elem,
    indent,
    unit: Units = 'pt',
    fixTopExpansion = false,
    canvasId?: string,
    includeFileMetadata = false,
  ) {
    const out: string[] = [];
    const toXml = svgedit.utilities.toXml;
    const unitRe = new RegExp('^-?[\\d\\.]+' + unit + '$');
    const minY = fixTopExpansion ? workareaManager.taskMinY : workareaManager.minY;

    if (elem) {
      // Serialization also runs on the live document. Even default paint
      // values can override inherited styles, and rx=0 can cancel ry.
      const attrs = elem.attributes;
      let attr;
      const childs = elem.childNodes;

      for (let i = 0; i < indent; i++) {
        out.push(' ');
      }
      out.push('<');

      let { nodeName } = elem;

      if (nodeName === 'STYLE' && elem.parentNode?.nodeName === 'defs') nodeName = 'style';

      out.push(nodeName);

      if (elem.id === 'svgcontent') {
        // Process root element separately
        const { width } = workareaManager;
        const height = fixTopExpansion ? workareaManager.taskHeight : workareaManager.height;
        const vb = `viewBox="0 ${fixTopExpansion ? 0 : minY} ${width} ${height}"`;
        let w = units.convertUnit(width, unit).toString();
        let h = units.convertUnit(height, unit).toString();

        if (unit !== 'pt') {
          w += unit;
          h += unit;
        }

        out.push(` id="svgcontent" width="${w}" height="${h}" ${vb} xmlns="${NS.SVG}"`);

        var nsuris: Record<string, boolean> = {};

        // Check elements for namespaces, add if found
        const allElems = [elem, ...elem.querySelectorAll('*')];

        allElems.forEach((el: Element) => {
          // for some elements have no attribute
          const uri = el.namespaceURI;

          if (uri && !nsuris[uri] && nsMap[uri] && nsMap[uri] !== 'xmlns' && nsMap[uri] !== 'xml') {
            nsuris[uri] = true;
            out.push(` xmlns:${nsMap[uri]}="${uri}"`);
          }

          Object.values(el.attributes).forEach((att) => {
            const attrUri = att.namespaceURI;

            if (attrUri && !nsuris[attrUri] && nsMap[attrUri] !== 'xmlns' && nsMap[attrUri] !== 'xml') {
              nsuris[attrUri] = true;
              out.push(` xmlns:${nsMap[attrUri]}="${attrUri}"`);
            }
          });
        });

        let i = attrs.length;
        const attrNames = ['width', 'height', 'xmlns', 'x', 'y', 'viewBox', 'id', 'overflow'];

        while (i--) {
          attr = attrs.item(i);

          const attrVal = toXml(attr.value);

          // Namespaces have already been dealt with, so skip
          if (attr.nodeName.indexOf('xmlns:') === 0) {
            continue;
          }

          // only serialize attributes we don't use internally
          if (attrVal && !attrNames.includes(attr.localName)) {
            if (!attr.namespaceURI || nsMap[attr.namespaceURI]) {
              out.push(' ');
              out.push(attr.nodeName);
              out.push('="');
              out.push(attrVal);
              out.push('"');
            }
          }
        }
      } else {
        // Skip empty defs
        if (elem.nodeName === 'defs' && !elem.firstChild) {
          return '';
        }

        const mozAttrs = ['-moz-math-font-style', '_moz-math-font-style'];

        for (let i = attrs.length - 1; i >= 0; i--) {
          attr = attrs.item(i);

          // Native paths travel with editable projects, never the exported artwork or job.
          if (attr.localName === 'data-original-path' && !includeFileMetadata) continue;

          let attrVal = toXml(attr.localName === 'style' ? serializedStyle(attr.value) : attr.value);

          // remove bogus attributes added by Gecko
          if (mozAttrs.includes(attr.localName)) {
            continue;
          }

          if (attr.localName === 'class') attrVal = serializedClass(attrVal);

          // Attribute selectors distinguish a present empty attribute from
          // a missing one. Keep these values literal, including empty strings.
          if (attrVal || attr.localName.startsWith('data-')) {
            // a job's or an export's scene is one plain scene: no canvas tags
            if (canvasId !== undefined && attr.localName === CANVAS_ID_ATTR) {
              continue;
            }

            if (attr.localName === cornerAttribute && (canvasId !== undefined || !readCorners(elem))) continue;

            out.push(' ');

            if (
              elem.tagName === 'path' &&
              attr.localName === 'd' &&
              !elem.hasAttribute(cornerAttribute) &&
              !isCommonLineJobPath(elem) &&
              !isSegmentedJobPath(elem) &&
              !isKerfJobPath(elem)
            ) {
              attrVal = pathActions.convertPath(elem, true);
            }

            if (attrVal && !literalAttributes.has(attr.localName)) {
              if (!Number.isNaN(Number(attrVal))) {
                attrVal = svgedit.units.shortFloat(attrVal);
              } else if (unitRe.test(attrVal)) {
                attrVal = svgedit.units.shortFloat(attrVal) + unit;
              }
            }

            // Embed images when saving
            if (
              save_options.apply &&
              elem.nodeName === 'image' &&
              attr.localName === 'href' &&
              save_options.images &&
              save_options.images === 'embed'
            ) {
              var img = encodableImages[attrVal];

              if (img) {
                attrVal = img;
              }
            }

            // map various namespaces to our fixed namespace prefixes
            // (the default xmlns attribute itself does not get a prefix)
            if (!attr.namespaceURI || attr.namespaceURI === NS.SVG || nsMap[attr.namespaceURI]) {
              out.push(attr.nodeName);
              out.push('="');
              out.push(attrVal);
              out.push('"');
            }
          }
        }
      }

      if (elem.hasChildNodes()) {
        out.push('>');
        indent++;

        const needFix = fixTopExpansion && minY < 0 && elem.nodeName === 'g' && elem.classList.contains('layer');
        let fixed = !needFix;
        // SVG spaces between text runs are rendered. Do not indent inline children.
        const isTextRun = nodeName === 'text' || nodeName === 'textPath' || nodeName === 'tspan';
        let bOneLine = isTextRun;

        for (let i = 0; i < childs.length; i++) {
          const child = childs.item(i);

          // a job's scene holds one canvas of a multi-canvas document
          if (canvasId !== undefined && elem.id === 'svgcontent' && isOutsideCanvasScene(child, canvasId)) continue;

          switch (child.nodeType) {
            case 1: // element node
              if (!fixed) {
                if (!CanvasElements.defElems.includes(child.nodeName.toLowerCase())) {
                  out.push('\n');
                  for (let i = 0; i < indent; i++) {
                    out.push(' ');
                  }
                  out.push(`<g transform="translate(0, ${-minY})">`);
                  fixed = true;
                  indent++;
                }
              }

              if (!isTextRun) out.push('\n');

              out.push(
                this.svgToString(
                  child,
                  isTextRun ? 0 : indent,
                  undefined,
                  fixTopExpansion,
                  canvasId,
                  includeFileMetadata,
                ),
              );
              break;
            case 3: // text node
              const str = isTextRun ? child.nodeValue : child.nodeValue.replace(/^\s+|\s+$/g, '');

              if (str) {
                // a job's or an export's scene is one canvas: its layers carry the names people see, not
                // the document's keys ("Cut", not "Cut@@c-…"), and are unique there
                const isLayerTitle =
                  canvasId !== undefined &&
                  elem.tagName === 'title' &&
                  elem.parentNode?.parentNode?.id === 'svgcontent';

                bOneLine = true;
                out.push(String(toXml(isLayerTitle ? toDisplayLayerName(str) : str)));
              }

              break;
            case 4: // cdata node
              if (!isTextRun) {
                out.push('\n');
                out.push(new Array(indent + 1).join(' '));
              }

              out.push('<![CDATA[');
              out.push(child.nodeValue);
              out.push(']]>');
              break;
            case 8: // comment
              if (!isTextRun) {
                out.push('\n');
                out.push(new Array(indent + 1).join(' '));
              }

              out.push('<!--');
              out.push(child.data);
              out.push('-->');
              break;
            default:
              break;
          }
        }
        indent--;

        if (!bOneLine) {
          out.push('\n');
          for (let i = 0; i < indent; i++) {
            out.push(' ');
          }
        }

        if (needFix && fixed) {
          out.push('</g>\n');
          indent--;
        }

        out.push('</');
        out.push(nodeName);
        out.push('>');
      } else {
        out.push('/>');
      }
    }

    return out.join('');
  }; // end svgToString()

  // Function: getImageSource
  // When saving svg string, we need to get image source data such that we can edits image again after loading
  //
  // Parameters:
  // Do it for all svgcanvas so no parameters needed
  // Returns:
  // String or Binary containing image ids and image sources
  this.getImageSource = async () => {
    // Freeze the source references before the first fetch yields to another edit.
    const images = Array.from(new Set([...getImagesWithSource(), ...referencedBitmapImages(svgcontent)])).map(
      (image) => ({
        blobUrl: image.getAttribute('origImage'),
        id: image.id,
      }),
    );
    const ret: Record<string, ArrayBuffer> = {};

    for (const { blobUrl, id } of images) {
      if (blobUrl) {
        const res = await fetch(blobUrl);
        const blob = await res.blob();
        const arrayBuffer = await new Response(blob).arrayBuffer();

        ret[id] = arrayBuffer;
      }
    }

    return ret;
  };

  // Function: embedImage
  // Converts a given image file to a data URL when possible, then runs a given callback
  //
  // Parameters:
  // val - String with the path/URL of the image
  // callback - Optional function to run when image data is found, supplies the
  // result (data URL or false) as first parameter.
  this.embedImage = function (val: string, callback?: (result: false | string) => void) {
    // load in the image and once it's loaded, get the dimensions
    ($(new Image()) as any)
      .load(function (this: HTMLImageElement) {
        // create a canvas the same size as the raster image
        var canvas = document.createElement('canvas');

        canvas.width = this.width;
        canvas.height = this.height;
        // load the raster image into the canvas
        canvas.getContext('2d').drawImage(this, 0, 0);
        // retrieve the data: URL
        try {
          var urldata = ';svgedit_url=' + encodeURIComponent(val);

          urldata = canvas.toDataURL().replace(';base64', urldata + ';base64');
          encodableImages[val] = urldata;
        } catch (e) {
          encodableImages[val] = false;
        }

        if (callback) {
          callback(encodableImages[val]);
        }
      })
      .attr('src', val);
  };

  this.removeUnusedDefs = () => {
    while (removeUnusedDefElems() > 0) {
      null;
    }
  };

  // Function: getSvgString
  // Returns the current drawing as raw SVG XML text.
  //
  // Returns:
  // The current drawing as raw SVG XML text.
  this.getSvgString = function (opts: SvgStringOptions & { prepareJobScene?: PrepareJobScene } = {}) {
    if (!opts.keepEditing) {
      finishWarp();

      if (selectionManager.isMultiSelecting) {
        selectionManager.ungroupTempGroup();
      }

      selectionManager.ungroupAllTempGroup();
      save_options.apply = false;
    }

    // A job scene prepared asynchronously is never a file, so it never carries the notes.
    if (opts.prepareJobScene || opts.expandDashes) return Promise.resolve(this.svgCanvasToString(opts));

    const scene = this.svgCanvasToString(opts);

    return serializeFileScene(writeAssemblies(scene, svgcontent, opts), svgcontent, opts);
  };

  // Function: randomizeIds
  // This function determines whether to use a nonce in the prefix, when
  // generating IDs for future documents in SVG-Edit.
  //
  // Parameters:
  // an optional boolean, which, if true, adds a nonce to the prefix. Thus
  // svgCanvas.randomizeIds() <==> svgCanvas.randomizeIds(true)
  //
  // if you're controlling SVG-Edit externally, and want randomized IDs, call
  // this BEFORE calling svgCanvas.setSvgString
  //
  this.randomizeIds = function (enableRandomization) {
    if (arguments.length > 0 && !enableRandomization) {
      svgedit.draw.randomizeIds(false, getCurrentDrawing());
    } else {
      svgedit.draw.randomizeIds(true, getCurrentDrawing());
    }
  };

  // Function: uniquifyElems
  // Ensure each element has a unique ID
  //
  // Parameters:
  // g - The parent element of the tree to give unique IDs
  var uniquifyElems = (this.uniquifyElems = function (g) {
    var ids: Record<string, { attrs: Attr[]; elem: Element | null; hrefs: Element[] }> = {};
    // TODO: Handle markers and connectors. These are not yet re-identified properly
    // as their referring elements do not get remapped.
    //
    // <marker id='se_marker_end_svg_7'/>
    // <polyline id='svg_7' se:connector='svg_1 svg_6' marker-end='url(#se_marker_end_svg_7)'/>
    //
    // Problem #1: if svg_1 gets renamed, we do not update the polyline's se:connector attribute
    // Problem #2: if the polyline svg_7 gets renamed, we do not update the marker id nor the polyline's marker-end attribute
    var ref_elems = ['filter', 'linearGradient', 'pattern', 'radialGradient', 'symbol', 'textPath', 'use'];

    svgedit.utilities.walkTree(g, function (n) {
      // if it's an element node
      if (n.nodeType == 1) {
        // and the element has an ID
        if (n.id) {
          // and we haven't tracked this ID yet
          if (!(n.id in ids)) {
            // add this id to our map
            ids[n.id] = {
              attrs: [],
              elem: null,
              hrefs: [],
            };
          }

          ids[n.id].elem = n;
        }

        // now search for all attributes on this element that might refer
        // to other elements
        $.each(refAttrs, function (i: number, attr: string) {
          var attrnode = n.getAttributeNode(attr);

          if (attrnode) {
            // the incoming file has been sanitized, so we should be able to safely just strip off the leading #
            var url = svgedit.utilities.getUrlFromAttr(attrnode.value);
            var refid = url ? url.substr(1) : null;

            if (refid) {
              if (!(refid in ids)) {
                // add this id to our map
                ids[refid] = {
                  attrs: [],
                  elem: null,
                  hrefs: [],
                };
              }

              ids[refid].attrs.push(attrnode);
            }
          }
        });

        // check xlink:href now
        var href = svgedit.utilities.getHref(n);

        // TODO: what if an <image> or <a> element refers to an element internally?
        if (href && ref_elems.includes(n.nodeName)) {
          var refid = href.substr(1);

          if (refid) {
            if (!(refid in ids)) {
              // add this id to our map
              ids[refid] = {
                attrs: [],
                elem: null,
                hrefs: [],
              };
            }

            ids[refid].hrefs.push(n);
          }
        }
      }
    });
  });

  // Function convertGradients
  // Converts gradients from userSpaceOnUse to objectBoundingBox
  var convertGradients = (this.convertGradients = function (elem: Element) {
    var elems = $(elem).find('linearGradient, radialGradient');

    if (!elems.length && svgedit.browser.isWebkit()) {
      // Bug in webkit prevents regular *Gradient selector search
      elems = $(elem)
        .find('*')
        .filter(function (this: Element) {
          return this.tagName.includes('Gradient');
        });
    }

    elems.each(function (this: SVGGradientElement) {
      var grad = this as any;

      if ($(grad).attr('gradientUnits') === 'userSpaceOnUse') {
        // TODO: Support more than one element with this ref by duplicating parent grad
        var elems = $(svgcontent).find('[fill="url(#' + grad.id + ')"],[stroke="url(#' + grad.id + ')"]');

        if (!elems.length) {
          return;
        }

        // get object's bounding box
        var bb = getBBox(elems[0], { ignoreTransform: true });

        // This will occur if the element is inside a <defs> or a <symbol>,
        // in which we shouldn't need to convert anyway.
        if (!bb) {
          return;
        }

        if (grad.tagName === 'linearGradient') {
          var g_coords = $(grad).attr(['x1', 'y1', 'x2', 'y2']) as any;

          // If has transform, convert
          var tlist = grad.gradientTransform.baseVal;

          if (tlist && tlist.numberOfItems > 0) {
            var m = svgedit.math.transformListToTransform(tlist).matrix;
            var pt1 = svgedit.math.transformPoint(g_coords.x1, g_coords.y1, m);
            var pt2 = svgedit.math.transformPoint(g_coords.x2, g_coords.y2, m);

            g_coords.x1 = pt1.x;
            g_coords.y1 = pt1.y;
            g_coords.x2 = pt2.x;
            g_coords.y2 = pt2.y;
            grad.removeAttribute('gradientTransform');
          }

          $(grad).attr({
            x1: (g_coords.x1 - bb.x) / bb.width,
            x2: (g_coords.x2 - bb.x) / bb.width,
            y1: (g_coords.y1 - bb.y) / bb.height,
            y2: (g_coords.y2 - bb.y) / bb.height,
          });
          grad.removeAttribute('gradientUnits');
        }
        // else {
        // Note: radialGradient elements cannot be easily converted
        // because userSpaceOnUse will keep circular gradients, while
        // objectBoundingBox will x/y scale the gradient according to
        // its bbox.

        // For now we'll do nothing, though we should probably have
        // the gradient be updated as the element is moved, as
        // inkscape/illustrator do.

        //						var g_coords = $(grad).attr(['cx', 'cy', 'r']);
        //
        //						$(grad).attr({
        //							cx: (g_coords.cx - bb.x) / bb.width,
        //							cy: (g_coords.cy - bb.y) / bb.height,
        //							r: g_coords.r
        //						});
        //
        //						grad.removeAttribute('gradientUnits');
        // }
      }
    });
  });

  //
  // Function: setSvgString
  // This function sets the current drawing as the input SVG XML.
  //
  // Parameters:
  // xmlString - The SVG as XML text.
  //
  // Returns:
  // This function returns false if the set was unsuccessful, true otherwise.
  this.setSvgString = setSvgContent;

  // TODO(codedread): Move all layer/context functions in draw.js
  // Layer API Functions

  // Group: Layers

  // Function: renameCurrentLayer
  // Renames the current layer. If the layer name is not valid (i.e. unique), then this function
  // does nothing and returns false, otherwise it returns true. This is an undo-able action.
  //
  // Parameters:
  // newname - the new name you want to give the current layer. This name must be unique
  // among all layer names.
  //
  // Returns:
  // true if the rename succeeded, false otherwise.
  this.renameCurrentLayer = function (name) {
    const layer = layerManager.getCurrentLayer();

    if (!layer) return;

    const result = layerManager.setCurrentLayerName(name);

    if (result) {
      call('changed', [layer.getGroup()]);

      return true;
    }

    return false;
  };

  this.updateElementColor = updateElementColor;
  // Group: Document functions

  // Function: clear
  // Clears the current document. This is not an undoable action.
  this.clear = function () {
    pathActions.clear();

    // the artwork goes away with the document
    cancelWarp();
    selectionManager.clearSelection();

    svgedit.utilities.clearDefs();

    // clear the svgcontent node
    canvas.clearSvgContentElement();
    useDocumentStore.getState().set('rotary-object', undefined);

    // the meshes of any STL objects go with it: their projection rects have just been thrown away,
    // and the rect is what the rest of the app treats as the object's existence. Left behind they
    // would keep holding GPU buffers and still be drawn on the 3D canvas
    useStlStore.getState().clear();

    // create new document
    canvas.resetCurrentDrawing();
    layerManager.reset(svgcontent as unknown as SVGSVGElement);

    // Reset Used Layer colors
    randomColor.reset();

    // create empty first layer
    const defaultLayerName = i18n.lang.beambox.right_panel.layer_panel.layer1;

    const { layer: defaultLayer, name: defaultLayerKey } = LayerHelper.createLayer(defaultLayerName);

    initLayerConfig(defaultLayer);

    // force update selected layers
    layerManager.setSelectedLayers([defaultLayerKey]);
    presprayArea.togglePresprayArea();

    // clear the undo stack
    canvas.undoMgr.resetUndoStack();

    // clear current file
    currentFileManager.clear();

    // reset the selector manager
    selectorManager.initGroup();

    // reset the rubber band box
    rubberBox = selectorManager.getRubberBandBox();

    call('cleared');
  };

  // Function: linkControlPoints
  // Alias function
  this.linkControlPoints = pathActions.linkControlPoints;

  // Function: getZoom
  // keep for ext-xxxx.js
  this.getZoom = () => workareaManager.zoomRatio;

  // Function: setMode
  // Sets the editor's mode to the given string
  //
  // Parameters:
  // name - String with the new mode to change to
  this.setMode = function (name) {
    setMouseMode(name);
  };

  // Group: Element Styling

  this.reorientGrads = function reorientGrads(elem: SVGElement, m: SVGMatrix) {
    var i;
    var bb = getBBox(elem, { ignoreTransform: true });

    for (i = 0; i < 2; i++) {
      var type = i === 0 ? 'fill' : 'stroke';
      var attrVal = elem.getAttribute(type);

      if (attrVal && attrVal.indexOf('url(') === 0) {
        var grad = svgedit.utilities.getRefElem(attrVal);

        if (grad.tagName === 'linearGradient') {
          var x1 = grad.getAttribute('x1') || 0;
          var y1 = grad.getAttribute('y1') || 0;
          var x2 = grad.getAttribute('x2') || 1;
          var y2 = grad.getAttribute('y2') || 0;

          // Convert to USOU points
          x1 = bb.width * x1 + bb.x;
          y1 = bb.height * y1 + bb.y;
          x2 = bb.width * x2 + bb.x;
          y2 = bb.height * y2 + bb.y;

          // Transform those points
          var pt1 = svgedit.math.transformPoint(x1, y1, m);
          var pt2 = svgedit.math.transformPoint(x2, y2, m);

          // Convert back to BB points
          var g_coords: { [key: string]: number | string } = {};

          g_coords.x1 = (pt1.x - bb.x) / bb.width;
          g_coords.y1 = (pt1.y - bb.y) / bb.height;
          g_coords.x2 = (pt2.x - bb.x) / bb.width;
          g_coords.y2 = (pt2.y - bb.y) / bb.height;

          var newgrad = grad.cloneNode(true);

          $(newgrad).attr(g_coords);

          newgrad.id = getNextId();
          findDefs().appendChild(newgrad);
          elem.setAttribute(type, 'url(#' + newgrad.id + ')');
        }
      }
    }
  };

  const isDescription = (tag: string) => tag === 'title' || tag === 'desc' || tag === 'metadata';

  this.isElemFillable = (elem: Element) => {
    if (elem.tagName === 'g') {
      const children = elem.children;

      let hasArtwork = false;

      for (let i = 0; i < children.length; i++) {
        if (isDescription(children[i].tagName)) continue;

        if (!this.isElemFillable(children[i])) return false;

        hasArtwork = true;
      }

      return hasArtwork;
    }

    if (!canFillShape(elem)) {
      return false;
    }

    return elem.tagName === 'path' ? this.calcPathClosed(elem) : true;
  };

  this.calcPathClosed = (pathElem: SVGPathElement) => hasClosedContours(pathElem.getAttribute('d') ?? '');

  this.calcElemFilledInfo = (elem: Element) => {
    if (elem.tagName === 'g') {
      const children = elem.children;
      let isAnyFilled = false;
      let isAllFilled = children.length > 0;

      for (let i = 0; i < children.length; i++) {
        if (isDescription(children[i].tagName)) continue;

        const childFilledInfo = this.calcElemFilledInfo(children[i]);

        if (childFilledInfo.isAnyFilled) {
          isAnyFilled = true;
        }

        if (!childFilledInfo.isAllFilled) {
          isAllFilled = false;
        }

        if (isAnyFilled && isAllFilled === false) {
          break;
        }
      }

      return { isAllFilled: isAnyFilled && isAllFilled, isAnyFilled };
    }

    if (!canFillShape(elem)) {
      return {
        isAllFilled: false,
        isAnyFilled: false,
      };
    }

    const fill = getPaint(elem, 'fill') || '#000000';
    const isFilled =
      Number.parseFloat(getPaint(elem, 'fill-opacity') ?? '1') !== 0 &&
      !isTransparentPaint(fill) &&
      !['#fff', '#ffffff'].includes(fill.toLowerCase());

    return {
      isAllFilled: isFilled,
      isAnyFilled: isFilled,
    };
  };

  this.setElemsFill = function (elems: Element[]) {
    const batchCmd = new history.BatchCommand('set elems fill');

    for (const elem of groupLeaves(elems)) {
      if (canFillShape(elem)) {
        if (this.calcElemFilledInfo(elem).isAllFilled) {
          continue;
        }

        const color = getPaint(elem, 'stroke') || DEFAULT_VECTOR_COLOR;
        const cmd = this.setElementFill(elem, color);

        if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);
      } else {
        console.log(`Not support type: ${elem.tagName}`);
      }
    }

    if (TutorialController.getNextStepRequirement() === TutorialConstants.INFILL) {
      TutorialController.handleNextStep();
    }

    if (!batchCmd.isEmpty()) addCommandToHistory(batchCmd);
  };

  this.setElementFill = function (elem: SVGElement, color: string) {
    const batchCmd = new history.BatchCommand('set elem fill');
    const cmd = changeInfill(elem, color, true);

    if (cmd) batchCmd.addSubCommand(cmd);

    return batchCmd;
  };

  this.setElemsUnfill = function (elems: Element[]) {
    const batchCmd = new history.BatchCommand('set elems unfill');

    for (const elem of groupLeaves(elems)) {
      if (canFillShape(elem)) {
        if (!this.calcElemFilledInfo(elem).isAnyFilled) {
          continue;
        }

        const color = getPaint(elem, 'fill') || DEFAULT_VECTOR_COLOR;
        const cmd = this.setElementUnfill(elem, color);

        if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);
      } else {
        console.log(`Not support type: ${elem.tagName}`);
      }
    }

    if (!batchCmd.isEmpty()) addCommandToHistory(batchCmd);
  };

  this.setElementUnfill = function (elem: SVGElement, color: string) {
    const batchCmd = new history.BatchCommand('set elem unfill');
    const cmd = changeInfill(elem, color, false);

    if (cmd) batchCmd.addSubCommand(cmd);

    return batchCmd;
  };

  /**
   * Function: convertToPath
   * Convert selected element to a path.
   *
   * Parameters:
   * elem - The DOM element to be converted
   * isSubCmd - Boolean indicating whether the call is part of a further operation
   *
   * Returns:
   * path - path element
   * cmd - history command
   */
  this.convertToPath = (elem: Element, isSubCmd = false) => {
    const attrs = {
      ...getAttributes(elem, ['vector-effect']),
      ...declaredPaint(elem as SVGElement),
      opacity: declaredOpacity(elem as SVGElement),
    };
    const { cmd, path } = svgedit.utilities.convertToPath(
      elem,
      attrs,
      addSvgElementFromJson,
      pathActions,
      svgedit.history,
    );

    if (path) {
      copyPathMetadata(elem, path);

      copyGroupIds(elem, path);

      if (selectionManager.getSelectedElements().includes(elem)) selectionManager.selectOnly([path]);

      if (cmd && !cmd.isEmpty() && !isSubCmd) {
        addCommandToHistory(cmd);

        return { cmd, path };
      }
    }

    return { cmd, path };
  };

  // Function: changeSelectedAttributeNoUndo
  // This function makes the changes to the elements. It does not add the change
  // to the history stack.
  //
  // Parameters:
  // attr - String with the attribute name
  // newValue - String or number with the new attribute value
  // elems - The DOM elements to apply the change to
  var changeSelectedAttributeNoUndo = (this.changeSelectedAttributeNoUndo = function (attr, newValue, elems?) {
    if (getMouseMode() === 'pathedit') {
      // Editing node
      pathActions.moveNode(attr, newValue);
    }

    elems = elems || selectionManager.getSelectedElements();

    var i = elems.length;
    var no_xy_elems = ['g', 'polyline', 'path', 'polygon'];

    while (i--) {
      var elem = elems[i];

      if (elem == null) {
        continue;
      }

      // Set x,y vals on elements that don't have them
      if ((attr === 'x' || attr === 'y') && no_xy_elems.includes(elem.tagName)) {
        const bbox = getBBox(elem, {
          ignoreRotation: false,
          useShapeBounds: elem.tagName === 'polygon' || elem.getAttribute('data-tempgroup') === 'true',
        });
        const diffX = attr === 'x' ? newValue - bbox.x : 0;
        const diffY = attr === 'y' ? newValue - bbox.y : 0;
        const zoom = workareaManager.zoomRatio;

        moveSelectedElements(diffX * zoom, diffY * zoom, true);
        continue;
      }

      var oldval = attr === '#text' ? elem.textContent : elem.getAttribute(attr);

      if (oldval == null) {
        oldval = '';
      }

      if (oldval !== String(newValue)) {
        if (attr === '#text') {
          var old_w = svgedit.utilities.getBBox(elem).width;

          elem.textContent = newValue;

          // FF bug occurs on on rotated elements
          if (/rotate/.test(elem.getAttribute('transform'))) {
            elem = ffClone(elem);
          }

          // Hoped to solve the issue of moving text with text-anchor="start",
          // but this doesn't actually fix it. Hopefully on the right track, though. -Fyrd

          //					var box=getBBox(elem), left=box.x, top=box.y, width=box.width,
          //						height=box.height, dx = width - old_w, dy=0;
          //					var angle = svgedit.utilities.getRotationAngle(elem, true);
          //					if (angle) {
          //						var r = Math.sqrt( dx*dx + dy*dy );
          //						var theta = Math.atan2(dy,dx) - angle;
          //						dx = r * Math.cos(theta);
          //						dy = r * Math.sin(theta);
          //
          //						elem.setAttribute('x', elem.getAttribute('x')-dx);
          //						elem.setAttribute('y', elem.getAttribute('y')-dy);
          //					}
        } else if (attr === '#href') {
          setHref(elem, newValue);
        } else {
          elem.setAttribute(attr, newValue);
        }

        // Go into "select" mode for text changes
        // NOTE: Important that this happens AFTER elem.setAttribute() or else attributes like
        // font-size can get reset to their old value, ultimately by svgEditor.updateContextPanel(),
        // after calling textActions.toSelectMode() below
        if (getMouseMode() === 'textedit' && attr !== '#text' && elem.textContent.length) {
          textActions.toSelectMode({ shouldClearSelection: true });
        }

        //			if (i==0)
        //				selectedBBoxes[0] = svgedit.utilities.getBBox(elem);
        // Use the Firefox ffClone hack for text elements with gradients or
        // where other text attributes are changed.
        if (svgedit.browser.isGecko() && elem.nodeName === 'text' && /rotate/.test(elem.getAttribute('transform'))) {
          if (
            String(newValue).indexOf('url') === 0 ||
            (['font-family', 'font-size', 'x', 'y'].includes(attr) && elem.textContent)
          ) {
            elem = ffClone(elem);
          }
        }

        // Timeout needed for Opera & Firefox
        // codedread: it is now possible for this function to be called with elements
        // that are not in the selectedElements array, we need to only request a
        // selector if the element is in that array
        if (selectionManager.getSelectedElements().includes(elem)) {
          setTimeout(() => {
            // Due to element replacement, this element may no longer
            // be part of the DOM
            if (!elem.parentNode) {
              return;
            }

            if (selectionManager.getSelectedElements().includes(elem)) {
              selectorManager.requestSelector(elem).resize();
            } else {
              selectorManager.releaseSelector(elem);
            }
          }, 0);
        }

        // if this element was rotated, and we changed the position of this element
        // we need to update the rotational transform attribute
        var angle = svgedit.utilities.getRotationAngle(elem);

        if (angle != 0 && attr !== 'transform') {
          var tlist = svgedit.transformlist.getTransformList(elem);
          var n = tlist.numberOfItems;

          while (n--) {
            var xform = tlist.getItem(n);

            if (String(xform.type) === '4') {
              // remove old rotate
              tlist.removeItem(n);

              const box = getBBox(elem, { ignoreTransform: true });
              const center = svgedit.math.transformPoint(
                box.x + box.width / 2,
                box.y + box.height / 2,
                svgedit.math.transformListToTransform(tlist).matrix,
              );
              const cx = center.x;
              const cy = center.y;
              const newrot = svgroot.createSVGTransform();

              newrot.setRotate(angle, cx, cy);
              tlist.insertItemBefore(newrot, n);
              break;
            }
          }
        }
      } // if oldValue != newValue
    } // for each elem
  });

  // Function: changeSelectedAttribute
  // Change the given/selected element and add the original value to the history stack
  // If you want to change all selectedElements, ignore the elems argument.
  // If you want to change only a subset of selectedElements, then send the
  // subset to this function in the elems argument.
  //
  // Parameters:
  // attr - String with the attribute name
  // newValue - String or number with the new attribute value
  // elems - The DOM elements to apply the change to
  var changeSelectedAttribute = (this.changeSelectedAttribute = function (
    attr: string,
    val: number | string,
    elems?: Element[],
  ) {
    elems = elems || selectionManager.getSelectedElements();
    canvas.undoMgr.beginUndoableChange(attr, elems);

    var i = elems.length;

    changeSelectedAttributeNoUndo(attr, val, elems);

    var batchCmd = canvas.undoMgr.finishUndoableChange();

    if (!batchCmd.isEmpty()) {
      addCommandToHistory(batchCmd);
    }
  });

  this.simplifyPath = (elems?: SVGElement[]) => {
    const batchCmd = new history.BatchCommand('Simplify Path');

    elems = elems || selectionManager.getSelectedElements(true);
    elems.forEach((elem) => {
      if (elem?.tagName !== 'path') return;

      const originD = simplifyForHistory(elem, pathActions.simplifyPath);

      if (!originD) return;

      const corners = elem.getAttribute(cornerAttribute);

      if (corners) elem.removeAttribute(cornerAttribute);

      batchCmd.addSubCommand(new history.ChangeElementCommand(elem, { [cornerAttribute]: corners, d: originD }));
    });

    if (!batchCmd.isEmpty()) addCommandToHistory(batchCmd);

    selectionManager.multiSelect(elems);

    return batchCmd;
  };

  this.decomposePath = (elems: SVGElement[]) => {
    const allNewPaths: SVGElement[] = [];
    const batchCmd = new history.BatchCommand('Decompose Image');

    elems = elems || selectionManager.getSelectedElements(true);
    elems.forEach((elem) => {
      if (!elem || elem.tagName !== 'path') {
        return;
      }

      let geometry = elem;

      if (elem.style.getPropertyValue('d')) {
        const d = shapePath(elem);

        if (!d) return;

        geometry = elem.cloneNode(false) as SVGElement;
        geometry.style.removeProperty('d');
        geometry.setAttribute('d', d);
      }

      const dAbs: string = svgedit.utilities.convertPath(geometry);
      const subPaths = drawingSubpaths(dAbs);

      if (subPaths.length < 2 || !elem.parentNode) return;

      const attrs = subpathAttributes(elem);

      subPaths.forEach((d) => {
        const id = getNextId();
        const path = addSvgElementFromJson({
          attr: {
            ...attrs,
            d: `M${d}`,
            id,
          },
          element: 'path',
        });

        placeSubpath(elem, path);
        allNewPaths.push(path);
        batchCmd.addSubCommand(new history.InsertElementCommand(path));
      });

      const parent = elem.parentNode;
      const nextSibling = elem.nextSibling;

      parent?.removeChild(elem);
      batchCmd.addSubCommand(new history.RemoveElementCommand(elem, nextSibling, parent));
    });

    if (!batchCmd.isEmpty()) {
      addCommandToHistory(batchCmd);
    } else {
      Alert.popUpError({
        caption: 'Unable to decompose',
        message: 'The path contains only one sub-path.',
      });
    }

    if (allNewPaths.length > 0) {
      selectionManager.multiSelect(allNewPaths);
    }
  };

  // Function: pushGroupProperties
  // Pushes all appropriate parent group properties down to its children, then
  // removes them from the group
  var pushGroupProperties = (this.pushGroupProperties = function (g, undoable) {
    const origTransform = getStartTransform();
    var children = g.childNodes;
    var len = children.length;
    var xform = g.getAttribute('transform');

    const glist = svgedit.transformlist.getTransformList(g);
    const cssTransform = g.style?.transform || g.style?.transformOrigin || g.hasAttribute('transform-origin');
    // Resolve the group's own CSS mapping once, before changing any child.
    const m = cssTransform ? renderedLocalMatrix(g) : svgedit.math.transformListToTransform(glist).matrix;
    const batchCmd = new history.BatchCommand('Push group properties');

    const groupPaint = Object.entries(declaredPaint(g));
    const groupMatrix =
      cssTransform || glist.numberOfItems ? `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})` : null;
    let childFrames: Map<SVGElement, DOMMatrix> | undefined;

    // Resolve styled child frames before any writes. Alternating measurements
    // with transform changes would force layout for every affected child.
    if (groupMatrix) {
      for (const child of g.children as HTMLCollectionOf<SVGElement>) {
        if (!(child instanceof SVGGraphicsElement) || !hasRenderedTransform(child)) continue;

        childFrames ??= new Map();
        childFrames.set(child, renderedLocalMatrix(child));
      }
    }

    var i = 0;
    var gangle = svgedit.utilities.getRotationAngle(g);

    const groupOpacity = declaredOpacity(g);
    var gattrs: { [key: string]: any } = $(g).attr(['filter']);
    var gfilter;
    var changes: { transform?: string };

    // A cross-layer group has no element to keep its rotation on: it is turned as a temporary
    // group, so its members remember how far, for the angle field to show and count from. Also
    // when it is turned together with other objects.
    if (gangle && g.getAttribute('data-tempgroup') === 'true') {
      const selected = Array.from(g.children as HTMLCollectionOf<Element>).filter(
        (child) => !child.hasAttribute('data-imageborder'),
      );

      rotateWholeGroups(selected, gangle).forEach(({ elem: member, oldAngles, oldIds }) => {
        batchCmd.addSubCommand(
          new history.ChangeElementCommand(member, { [GROUP_ANGLES_ATTR]: oldAngles, [GROUP_IDS_ATTR]: oldIds }),
        );
      });
    }

    for (i = 0; i < len; i++) {
      var elem = children[i];

      if (elem.nodeType !== 1) {
        continue;
      }

      // Record presentation changes in the same batch as the reparenting.
      const presentation: Record<string, string> = {};

      if (groupOpacity !== 1) {
        const opacity = String(declaredOpacity(elem) * groupOpacity);

        if (elem.style?.opacity) {
          const style = elem.getAttribute('style');

          elem.style.opacity = opacity;
          batchCmd.addSubCommand(new history.ChangeElementCommand(elem, { style }));
        } else {
          presentation.opacity = opacity;
        }
      }

      for (const [key, inherited] of groupPaint) {
        const local = elem.getAttribute(key);

        if (!local || local === 'inherit') presentation[key] = inherited;
      }

      const presentationCmd = changeAttribute(elem, presentation);

      if (presentationCmd) batchCmd.addSubCommand(presentationCmd);

      if (gattrs.filter) {
        // If child has no current filter, get group's filter or clone it.
        gfilter = svgedit.utilities.getRefElem(elem.getAttribute('filter'));

        // Change this in future for different filters
        var suffix = gfilter.firstChild.tagName === 'feGaussianBlur' ? 'blur' : 'filter';

        gfilter.id = elem.id + '_' + suffix;
        changeSelectedAttribute('filter', 'url(#' + gfilter.id + ')', [elem]);
      }

      setStartTransform(elem.getAttribute('transform'));

      var chtlist = svgedit.transformlist.getTransformList(elem);

      // Don't process gradient transforms
      if (~elem.tagName.indexOf('Gradient')) {
        chtlist = null;
      }

      // Hopefully not a problem to add this. Necessary for elements like <desc/>
      if (!chtlist) {
        continue;
      }

      // Apparently <defs> can get get a transformlist, but we don't want it to have one!
      if (elem.tagName === 'defs') {
        continue;
      }

      const childFrame = childFrames?.get(elem);

      if (groupMatrix && (childFrame || cssTransform || hasInlineGeometry(elem))) {
        const attrs = childFrame
          ? placementAttributes(elem, groupMatrix, childFrame)
          : { transform: `${groupMatrix} ${elem.getAttribute('transform') ?? ''}`.trim() };
        const move = changeAttribute(elem, attrs);

        if (move) batchCmd.addSubCommand(move);
      } else if (glist.numberOfItems) {
        // TODO: if the group's transform is just a rotate, we can always transfer the
        // rotate() down to the children (collapsing consecutive rotates and factoring
        // out any translates)
        if (gangle && glist.numberOfItems === 1) {
          // [Rg] [Rc] [Mc]
          // we want [Tr] [Rc2] [Mc] where:
          //	- [Rc2] is at the child's current center but has the
          // sum of the group and child's rotation angles
          //	- [Tr] is the equivalent translation that this child
          // undergoes if the group wasn't there

          // [Tr] = [Rg] [Rc] [Rc2_inv]

          // get group's rotation matrix (Rg)
          var rgm = glist.getItem(0).matrix;

          // get child's rotation matrix (Rc)
          var rcm = svgroot.createSVGMatrix();
          var cangle = svgedit.utilities.getRotationAngle(elem);

          if (cangle) {
            rcm = chtlist.getItem(0).matrix;
          }

          // get child's old center of rotation
          var cbox = getBBox(elem, { ignoreTransform: true });
          var ceqm = svgedit.math.transformListToTransform(chtlist).matrix;
          var coldc = svgedit.math.transformPoint(cbox.x + cbox.width / 2, cbox.y + cbox.height / 2, ceqm);

          // sum group and child's angles
          var sangle = (gangle + cangle) % 360;

          if (sangle > 180) {
            sangle -= 360;
          } else if (sangle < -180) {
            sangle += 360;
          }

          // get child's rotation at the old center (Rc2_inv)
          var r2 = svgroot.createSVGTransform();

          r2.setRotate(sangle, coldc.x, coldc.y);

          // calculate equivalent translate
          var trm = svgedit.math.matrixMultiply(rgm, rcm, r2.matrix.inverse());

          // set up tlist
          if (cangle) {
            chtlist.removeItem(0);
          }

          if (sangle) {
            if (chtlist.numberOfItems) {
              chtlist.insertItemBefore(r2, 0);
            } else {
              chtlist.appendItem(r2);
            }
          }

          if (trm.e || trm.f) {
            var tr = svgroot.createSVGTransform();

            tr.setTranslate(trm.e, trm.f);

            if (chtlist.numberOfItems) {
              chtlist.insertItemBefore(tr, 0);
            } else {
              chtlist.appendItem(tr);
            }
          }
        } else {
          // more complicated than just a rotate

          // transfer the group's transform down to each child and then
          // call recalculateDimensions()
          var oldxform = elem.getAttribute('transform');

          changes = {};
          changes.transform = oldxform || '';

          var newxform = svgroot.createSVGTransform();

          // [ gm ] [ chm ] = [ chm ] [ gm' ]
          // [ gm' ] = [ chm_inv ] [ gm ] [ chm ]
          var chm = svgedit.math.transformListToTransform(chtlist).matrix;
          var chm_inv = chm.inverse();
          var gm = svgedit.math.matrixMultiply(chm_inv, m, chm);

          newxform.setMatrix(gm);
          chtlist.appendItem(newxform);
        }

        var cmd = recalculateDimensions(elem);

        if (cmd && !cmd.isEmpty()) {
          batchCmd.addSubCommand(cmd);
        }
      }
    }
    setStartTransform(origTransform);

    // remove transform and make it undo-able
    if (xform) {
      changes = {};
      changes.transform = xform;
      g.setAttribute('transform', '');
      g.removeAttribute('transform');
      svgedit.transformlist.removeElementFromListMap(g);
      batchCmd.addSubCommand(new history.ChangeElementCommand(g, changes));
    }

    if (undoable && !batchCmd.isEmpty()) {
      return batchCmd;
    }
  });

  // Function: moveUpSelectedElement
  // Move selected element up in layer
  this.moveUpSelectedElement = function () {
    const selected = selectionManager.getSelectedElements(true)[0];

    if (selected != null) {
      let t = selected;
      const oldParent = t.parentNode!;
      const oldNextSibling = t.nextSibling;
      let nextSibling = t.nextSibling;

      if (nextSibling) {
        nextSibling = nextSibling.nextSibling;
        t = t.parentNode!.insertBefore(t, nextSibling);

        // If the element actually moved position, add the command and fire the changed
        // event handler.
        if (oldNextSibling !== t.nextSibling) {
          addCommandToHistory(new history.MoveElementCommand(t, oldNextSibling, oldParent, 'up'));
          call('changed', [t]);
        }
      }
    }
  };

  // Function: moveDownSelectedElement
  // Move selected element back in layer
  this.moveDownSelectedElement = function () {
    const selected = selectionManager.getSelectedElements(true)[0];

    if (selected != null) {
      let t = selected;
      const oldParent = t.parentNode!;
      const oldNextSibling = t.nextSibling;
      const prevSibling = t.previousSibling;

      if (prevSibling && !CanvasElements.defElems.includes(prevSibling.tagName)) {
        t = t.parentNode!.insertBefore(t, prevSibling);

        // If the element actually moved position, add the command and fire the changed
        // event handler.
        if (oldNextSibling !== t.nextSibling) {
          addCommandToHistory(new history.MoveElementCommand(t, oldNextSibling, oldParent, 'down'));
          call('changed', [t]);
        }
      }
    }
  };

  // Function: moveTopBottomSelected
  // Moves the select element to the top or bottom in group
  //
  // Parameters:
  // dir - String that's either 'top' or 'bottom'
  this.moveTopBottomSelected = function (dir) {
    const selected = selectionManager.getSelectedElements(true);
    const command = new history.BatchCommand('Move ' + dir);

    stackSelection(selected, dir, (elem, next, parent) => {
      command.addSubCommand(new history.MoveElementCommand(elem, next, parent, 'Move ' + dir));
    });

    selectionManager.tempGroupSelectedElements();

    if (!command.isEmpty()) {
      addCommandToHistory(command);
      call('changed', selected);
    }
  };

  this.moveSelectedElements = moveSelectedElements;

  this.moveElements = moveElements;

  this.getCenter = function (elem) {
    const bbox = getBBox(elem);

    return {
      x: bbox.x + bbox.width / 2,
      y: bbox.y + bbox.height / 2,
    };
  };

  this.distEven = function () {
    const selectedElements = selectionManager.getSelectedElements(true);

    const centerXs: number[] = [];
    const centerYs: number[] = [];
    let minX = Number.MAX_VALUE;
    let minY = Number.MAX_VALUE;
    let maxX = Number.MIN_VALUE;
    let maxY = Number.MIN_VALUE;
    let indexMinX = -1;
    let indexMinY = -1;
    let indexMaxX = -1;
    let indexMaxY = -1;

    const len = selectedElements.length;

    if (len < 3) {
      return;
    }

    for (let i = 0; i < len; i += 1) {
      if (selectedElements[i] == null) {
        console.error('distributing null');
        break;
      }

      const elem = selectedElements[i];

      const center = this.getCenter(elem);

      centerXs[i] = center.x;
      centerYs[i] = center.y;

      if (center.x < minX) {
        minX = center.x;
        indexMinX = i;
      }

      if (center.x > maxX) {
        maxX = center.x;
        indexMaxX = i;
      }

      if (center.y < minY) {
        minY = center.y;
        indexMinY = i;
      }

      if (center.y > maxY) {
        maxY = center.y;
        indexMaxY = i;
      }
    }

    if (indexMinX === indexMaxX && indexMinY === indexMaxY) {
      return;
    }

    const diffX = maxX - minX;
    const diffY = maxY - minY;

    let start = -1;
    let end = -1;

    if (diffX >= diffY) {
      start = indexMinX;
      end = indexMaxX;
    } else {
      start = indexMinY;
      end = indexMaxY;
    }

    const startX = centerXs[start];
    const startY = centerYs[start];
    const dx = (centerXs[end] - startX) / (len - 1);
    const dy = (centerYs[end] - startY) / (len - 1);
    let j = 1;

    for (let i = start + 1; i < len + start; i += 1) {
      if (i === end || i - len === end) {
        continue;
      }

      if (i < len) {
        this.moveElemPosition(startX + dx * j - centerXs[i], startY + dy * j - centerYs[i], selectedElements[i]);
      } else {
        this.moveElemPosition(
          startX + dx * j - centerXs[i - len],
          startY + dy * j - centerYs[i - len],
          selectedElements[i - len],
        );
      }

      j += 1;
    }
  };

  // Function: alignSelectedElements
  // Aligns selected elements
  //
  // Parameters:
  // type - String with single character indicating the alignment type
  // relative_to - String that must be one of the following:
  // "selected", "largest", "smallest", "page"
  this.alignSelectedElements = function (
    type: 'b' | 'c' | 'l' | 'm' | 'r' | 't',
    relativeTo: 'largest' | 'page' | 'selected' | 'smallest',
  ) {
    const bboxes: Array<ReturnType<typeof getBBoxFromElements>> = [];
    let minx = Number.MAX_VALUE;
    let maxx = Number.NEGATIVE_INFINITY;
    let miny = Number.MAX_VALUE;
    let maxy = Number.NEGATIVE_INFINITY;
    let curwidth = Number.MIN_VALUE;
    let curheight = Number.MIN_VALUE;

    const selectedElements = selectionManager.getSelectedElements(true);
    // the members of one cross-layer group share the group's bbox, so they move as one object
    const units = splitIntoUnits(selectedElements);
    // Group members may be interleaved in the selection. Measure each unit
    // once and recover its frame by member when distributing the deltas.
    const grouped = units.length < selectedElements.length ? new Map<SVGElement, number>() : null;

    for (let i = 0; i < units.length; ++i) {
      const unit = units[i];

      if (grouped) for (const member of unit) grouped.set(member, i);

      bboxes[i] = getBBoxFromElements(unit as unknown as SVGGraphicsElement[], {
        ignoreRotation: false,
        useShapeBounds: true,
        withStroke: true,
      });

      // now bbox is axis-aligned and handles rotation
      switch (relativeTo) {
        case 'smallest':
          if (
            ((type === 'l' || type === 'c' || type === 'r') &&
              (curwidth === Number.MIN_VALUE || curwidth > bboxes[i].width)) ||
            ((type === 't' || type === 'm' || type === 'b') &&
              (curheight === Number.MIN_VALUE || curheight > bboxes[i].height))
          ) {
            minx = bboxes[i].x;
            miny = bboxes[i].y;
            maxx = bboxes[i].x + bboxes[i].width;
            maxy = bboxes[i].y + bboxes[i].height;
            curwidth = bboxes[i].width;
            curheight = bboxes[i].height;
          }

          break;
        case 'largest':
          if (
            ((type === 'l' || type === 'c' || type === 'r') &&
              (curwidth === Number.MIN_VALUE || curwidth < bboxes[i].width)) ||
            ((type === 't' || type === 'm' || type === 'b') &&
              (curheight === Number.MIN_VALUE || curheight < bboxes[i].height))
          ) {
            minx = bboxes[i].x;
            miny = bboxes[i].y;
            maxx = bboxes[i].x + bboxes[i].width;
            maxy = bboxes[i].y + bboxes[i].height;
            curwidth = bboxes[i].width;
            curheight = bboxes[i].height;
          }

          break;
        default: // 'selected'
          if (bboxes[i].x < minx) {
            minx = bboxes[i].x;
          }

          if (bboxes[i].y < miny) {
            miny = bboxes[i].y;
          }

          if (bboxes[i].x + bboxes[i].width > maxx) {
            maxx = bboxes[i].x + bboxes[i].width;
          }

          if (bboxes[i].y + bboxes[i].height > maxy) {
            maxy = bboxes[i].y + bboxes[i].height;
          }

          break;
      }
    } // loop for each element to find the bbox and adjust min/max

    if (relativeTo === 'page' || (relativeTo === 'selected' && units.length === 1)) {
      const {
        boundary: { maxX, maxY, minX, minY },
      } = workareaManager;

      minx = minX;
      miny = minY;
      maxx = maxX;
      maxy = maxY;
    }

    var dx = new Array(selectedElements.length);
    var dy = new Array(selectedElements.length);

    for (let i = 0; i < selectedElements.length; ++i) {
      const bbox = bboxes[grouped?.get(selectedElements[i]) ?? i];

      dx[i] = 0;
      dy[i] = 0;
      switch (type) {
        case 'l': // left (horizontal)
          dx[i] = minx - bbox.x;
          break;
        case 'c': // center (horizontal)
          dx[i] = (minx + maxx) / 2 - (bbox.x + bbox.width / 2);
          break;
        case 'r': // right (horizontal)
          dx[i] = maxx - (bbox.x + bbox.width);
          break;
        case 't': // top (vertical)
          dy[i] = miny - bbox.y;
          break;
        case 'm': // middle (vertical)
          dy[i] = (miny + maxy) / 2 - (bbox.y + bbox.height / 2);
          break;
        case 'b': // bottom (vertical)
          dy[i] = maxy - (bbox.y + bbox.height);
          break;
      }
    }
    moveSelectedElements(dx, dy);
  };

  // Group: Additional editor tools
  this.clear();

  this.moveElemPosition = function (dx: number, dy: number, elem) {
    if (elem === null) {
      return;
    }

    switch (elem.tagName) {
      case 'image':
      case 'rect':
        if (dx !== 0) {
          elem.setAttribute('x', elem.x.baseVal.value + dx);
        }

        if (dy !== 0) {
          elem.setAttribute('y', elem.y.baseVal.value + dy);
        }

        break;
      case 'line':
        if (dx !== 0) {
          elem.setAttribute('x1', elem.x1.baseVal.value + dx);
          elem.setAttribute('x2', elem.x2.baseVal.value + dx);
        }

        if (dy !== 0) {
          elem.setAttribute('y1', elem.y1.baseVal.value + dy);
          elem.setAttribute('y2', elem.y2.baseVal.value + dy);
        }

        break;
      case 'ellipse':
        if (dx !== 0) {
          elem.setAttribute('cx', elem.cx.baseVal.value + dx);
        }

        if (dy !== 0) {
          elem.setAttribute('cy', elem.cy.baseVal.value + dy);
        }

        break;
      case 'use':
        const xform = svgroot.createSVGTransform();
        const tlist = svgedit.transformlist.getTransformList(elem);

        xform.setTranslate(dx, dy);

        if (tlist.numberOfItems) {
          tlist.insertItemBefore(xform, 0);
        } else {
          tlist.appendItem(xform);
        }

        break;
      default:
        break;
    }

    selectorManager.requestSelector(elem)?.resize();
    recalculateAllSelectedDimensions();
  };

  this.setSvgElemPosition = function (para: 'x' | 'y', val: number, elem?: SVGElement, addToHistory = true) {
    const selected = elem || selectionManager.getSelectedElements()[0];
    const bbox = getBBox(selected, {
      useShapeBounds: selected.tagName === 'circle' || selected.tagName === 'polygon' || selected.tagName === 'g',
    });
    let dx = 0;
    let dy = 0;

    switch (para) {
      case 'x':
        dx = val - bbox.x;
        break;
      case 'y':
        dy = val - bbox.y;
        break;
    }

    const xform = svgroot.createSVGTransform();
    const tlist = svgedit.transformlist.getTransformList(selected);

    setStartTransform(selected.getAttribute('transform'));
    xform.setTranslate(dx, dy);

    if (tlist.numberOfItems) {
      tlist.insertItemBefore(xform, 0);
    } else {
      tlist.appendItem(xform);
    }

    selectorManager.requestSelector(selected)?.resize();

    const cmd = recalculateAllSelectedDimensions(!addToHistory);

    return cmd;
  };
  // refer to resize behavior in mouseup mousemove mousedown
  this.makeSameSize = makeSameSize;
  this.setSvgElemSize = function (para: string, val: number, addToHistory = false) {
    const batchCmd = new history.BatchCommand('set size');
    const selected = selectionManager.getSelectedElements()[0];

    if (!selected) return;

    const bbox = getBBox(selected, {
      useShapeBounds: selected.tagName === 'circle' || selected.tagName === 'polygon' || selected.tagName === 'g',
    });
    let sx = 1;
    let sy = 1;

    switch (para) {
      case 'width':
        sx = val / bbox.width;
        break;
      case 'height':
        sy = val / bbox.height;
        break;
    }

    if (selected.tagName === 'circle') {
      if (para === 'width') sy = sx;
      else sx = sy;
    }

    // Resize the displayed CSS path. Transfer it to editable SVG data first
    // so subsequent node edits and the size command share the same contour.
    if (selected.tagName === 'path' && selected.style.getPropertyValue('d')) {
      const d = shapePath(selected);

      if (!d) return;

      const style = document.createElement('span').style;

      style.cssText = selected.style.cssText;
      style.removeProperty('d');

      const materialize = changeAttribute(selected, { d, style: style.cssText || null });

      if (materialize) {
        const transform = selected.getAttribute('transform');

        if (transform) {
          materialize.oldValues.transform = transform;
          materialize.newValues.transform = transform;
        }

        batchCmd.addSubCommand(materialize);
      }
    }

    const corners = selected.tagName === 'path' && readCorners(selected);
    const fitted =
      corners && !hasSizeTransform(selected) && fitCornerBounds(corners, bbox, bbox.width * sx, bbox.height * sy);
    const cmd = fitted ? changeAttribute(selected, attributesFor(fitted)) : scaleFromPoint(selected, bbox, sx, sy);

    selectorManager.requestSelector(selected)?.resize();
    selectorManager.requestSelector(selected)?.show(true);

    svgEditor.updateContextPanel();

    if (cmd && (!('isEmpty' in cmd) || !cmd.isEmpty())) {
      batchCmd.addSubCommand(cmd);
    }

    if (!batchCmd.isEmpty()) {
      if (addToHistory) addCommandToHistory(batchCmd);

      return batchCmd;
    }
  };
};
