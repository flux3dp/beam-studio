/*globals $, svgedit*/
/*jslint vars: true, eqeq: true*/
/**
 * Package: svgedit.sanitize
 *
 * Licensed under the MIT License
 *
 * Copyright(c) 2010 Alexis Deveria
 * Copyright(c) 2010 Jeff Schiller
 */

// Dependencies:
// 1) jQuery
// 2) pathseg.js
// 3) browser.js
// 4) svgutils.js

(function () {
  'use strict';

  if (!svgedit.sanitize) {
    svgedit.sanitize = {};
  }

  var NS = svgedit.NS,
    REVERSE_NS = svgedit.getReverseNS();

  // this defines which elements and attributes that we support
  var svgWhiteList_ = {
    // SVG Elements
    a: [
      'data-original-layer',
      'data-group-angles',
      'data-group-ids',
      'data-np',
      'class',
      'clip-path',
      'clip-rule',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'id',
      'mask',
      'opacity',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'transform',
      'xlink:href',
      'xlink:title',
    ],
    circle: [
      'data-original-layer',
      'data-object-name',
      'data-group-angles',
      'data-group-ids',
      'data-np',
      'vector-effect',
      'class',
      'clip-path',
      'clip-rule',
      'cx',
      'cy',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'id',
      'mask',
      'opacity',
      'r',
      'requiredFeatures',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'transform',
    ],
    clipPath: ['class', 'clip-path', 'clip-rule', 'clipPathUnits', 'id', 'style', 'transform'],
    defs: [],
    style: ['type'],
    desc: [],
    ellipse: [
      'data-ratiofixed',
      'data-original-layer',
      'data-object-name',
      'data-group-angles',
      'data-group-ids',
      'data-np',
      'vector-effect',
      'class',
      'clip-path',
      'clip-rule',
      'cx',
      'cy',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'id',
      'mask',
      'opacity',
      'requiredFeatures',
      'rx',
      'ry',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'transform',
    ],
    feGaussianBlur: ['class', 'edgeMode', 'requiredFeatures', 'stdDeviation'],
    feDropShadow: ['dx', 'dy', 'flood-color', 'flood-opacity', 'stdDeviation', 'style'],
    filter: [
      'class',
      'color-interpolation-filters',
      'filterRes',
      'filterUnits',
      'height',
      'id',
      'primitiveUnits',
      'requiredFeatures',
      'width',
      'x',
      'xlink:href',
      'y',
    ],
    feColorMatrix: ['id', 'color-interpolation-filters', 'values', 'type'],
    feOffset: ['dx', 'dy'],
    feMorphology: ['operator', 'radius'],
    feComposite: ['in2', 'operator', 'k1', 'k2', 'k3', 'k4'],
    feMerge: [],
    feMergeNode: ['in'],
    feBlend: ['in2', 'mode'],
    feComponentTransfer: [],
    feDisplacementMap: ['in2', 'scale', 'xChannelSelector', 'yChannelSelector'],
    feFlood: ['flood-color', 'flood-opacity', 'style'],
    foreignObject: [
      'class',
      'font-size',
      'height',
      'id',
      'opacity',
      'requiredFeatures',
      'style',
      'transform',
      'width',
      'x',
      'y',
    ],
    g: [
      'data-ratiofixed',
      'data-original-layer',
      'data-object-name',
      'data-group-angles',
      'data-group-ids',
      'data-np',
      'data-textpath-g',
      'data-text-guide-frame',
      'data-text-guide-layer',
      'data-shape-mask-layer',
      'class',
      'clip-path',
      'clip-rule',
      'id',
      'display',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'mask',
      'opacity',
      'requiredFeatures',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'transform',
      'font-family',
      'font-size',
      'font-style',
      'font-weight',
      'letter-spacing',
      'text-anchor',
      'data-color',
      'data-fullcolor',
      'data-speed',
      'data-lock',
      'data-strength',
      'data-minPower',
      'data-ink',
      'data-repeat',
      'data-diode',
      'data-height',
      'data-zstep',
      'inkscape:label',
      'data-configName',
      'data-materialId',
      'data-presetId',
      'data-tempgroup',
      'data-module',
      // symbol (docs/prd/symbol.md §6.1)
      'data-symbol-layer',
      'data-symbol-slot',
      'data-symbol-instance',
      'data-symbol-ref',
      'data-symbol-vt-offset',
      'data-backlash',
      'data-backlashOverride',
      'data-multipass',
      'data-halftone',
      'data-printingSpeed',
      'data-wSpeed',
      'data-wInk',
      'data-wMultipass',
      'data-wRepeat',
      'data-cRatio',
      'data-mRatio',
      'data-yRatio',
      'data-kRatio',
      'data-printingStrength',
      'data-clipRect',
      'data-ref',
      'data-pass-through',
      'data-focus',
      'data-focusRev',
      'data-focusStep',
      'data-focusStepRev',
      'data-fillInterval',
      'data-fillInterleave',
      'data-fillDwellTime',
      'data-fillDwellAdaptive',
      'data-frequency',
      'data-pulseWidth',
      'data-qPulseWidth',
      'data-fillAngle',
      'data-biDirectional',
      'data-blendKWithCmy',
      'data-crossHatch',
      'data-dottingTime',
      // multiple canvases: the canvas a layer belongs to, and its display name off the first canvas
      // (docs/prd/multi-canvas.md)
      'data-canvas-id',
      'data-layer-verbal-name',
      'data-box-kit',
      'data-recipe-kit',
      'data-recipe-marks',
      'data-template-score',
      'data-common-line',
      'data-kerf',
      // inner engraving
      'data-stl-cap-interval',
      'data-stl-fill-caps',
      'data-stl-layer-spacing',
      'data-stl-min-layer-spacing',
      'data-stl-mode',
      'data-stl-point-spacing',
      'data-stl-solid',
      'data-wobbleDiameter',
      'data-wobbleStep',
      'data-ceZHighSpeed',
      'data-split',
      'data-amDensity',
      'data-airAssist',
      'data-amAngleMap',
      'data-colorCurvesMap',
      'data-refreshInterval',
      'data-refreshThreshold',
      'data-nozzleMode',
      'data-nozzleOffsetX',
      'data-nozzleOffsetY',
      'data-interpolation',
      'data-dpi',
      'data-rightPadding',
      'data-uvCuringAfter',
      'data-uvCuringRepeat',
      'data-uvPrintingRepeat',
      'data-uvStrength',
      'data-uvXStep',
      'data-highQuality',
      'data-owe',
      'data-oweRev',
      'data-accX',
      'data-accY',
      'data-travelSpeed',
      'data-scA0',
      'data-scAMax',
      'data-scEnable',
      'data-scJerk',
      'data-minPadding',
      'data-minPaddingOverride',
      'data-printingTopPadding',
      'data-printingBotPadding',
      'data-texture',
      'data-textureMode',
      'data-textureRandomIntensity',
      'data-textureStripeAngle',
      'data-textureStripeIntensity',
      'data-textureStripeInterval',
      'data-laserFrequency',
      'data-pnc-cut',
      'data-pnc-hidden',
    ],
    image: [
      'data-original-path',
      'data-no-bg',
      'data-ratiofixed',
      'data-shading',
      'data-threshold',
      'data-original-layer',
      'data-object-name',
      'data-group-angles',
      'data-group-ids',
      'data-fullcolor',
      'display-fullcolor',
      'class',
      'clip-path',
      'clip-rule',
      'filter',
      'height',
      'id',
      'mask',
      'opacity',
      'requiredFeatures',
      'style',
      'systemLanguage',
      'transform',
      'width',
      'x',
      'xlink:href',
      'xlink:title',
      'y',
      'preserveAspectRatio',
      'data-pwm',
      'data-gradient-calibration',
      'data-color',
      'data-pass',
      'data-zstep',
      'data-stl-depth',
      'data-stl-depth-grid',
      'data-stl-depth-radius',
      'data-stl-depth-round-percent',
      'data-stl-depth-sharpen',
      'data-stl-depth-thickness',
      'data-stl-matrix',
      'data-stl-photo',
      'data-stl-photo-height',
      'data-stl-photo-width',
      'data-stl-point-cloud',
      'data-stl-transform',
    ],
    line: [
      'data-ratiofixed',
      'data-original-layer',
      'data-object-name',
      'data-group-angles',
      'data-group-ids',
      'vector-effect',
      'data-np',
      'class',
      'clip-path',
      'clip-rule',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'id',
      'marker-end',
      'marker-mid',
      'marker-start',
      'mask',
      'opacity',
      'requiredFeatures',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'transform',
      'x1',
      'x2',
      'y1',
      'y2',
    ],
    linearGradient: [
      'class',
      'id',
      'gradientTransform',
      'gradientUnits',
      'requiredFeatures',
      'spreadMethod',
      'systemLanguage',
      'x1',
      'x2',
      'xlink:href',
      'y1',
      'y2',
    ],
    marker: [
      'id',
      'class',
      'markerHeight',
      'markerUnits',
      'markerWidth',
      'orient',
      'overflow',
      'preserveAspectRatio',
      'refX',
      'refY',
      'systemLanguage',
      'viewBox',
    ],
    mask: [
      'class',
      'fill',
      'fill-opacity',
      'fill-rule',
      'height',
      'id',
      'mask-type',
      'maskContentUnits',
      'maskUnits',
      'stroke',
      'stroke-opacity',
      'stroke-width',
      'style',
      'width',
      'x',
      'y',
    ],
    metadata: ['class', 'id'],
    path: [
      'data-text-guide',
      'data-text-guide-wrap',
      'display',
      'data-recipe-cut',
      'data-vertex-corners',
      'data-ratiofixed',
      'data-nodeTypes',
      'data-segInfo',
      'data-original-layer',
      'data-object-name',
      'data-group-angles',
      'data-group-ids',
      'data-np',
      'vector-effect',
      'class',
      'clip-path',
      'clip-rule',
      'd',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'id',
      'marker-end',
      'marker-mid',
      'marker-start',
      'mask',
      'opacity',
      'requiredFeatures',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'transform',
    ],
    pattern: [
      'class',
      'height',
      'id',
      'patternContentUnits',
      'patternTransform',
      'patternUnits',
      'preserveAspectRatio',
      'requiredFeatures',
      'style',
      'systemLanguage',
      'viewBox',
      'width',
      'x',
      'xlink:href',
      'y',
    ],
    polygon: [
      'shape',
      'sides',
      'cx',
      'cy',
      'edge',
      'orient',
      'angle_offset',
      'data-ratiofixed',
      'data-original-layer',
      'data-object-name',
      'data-group-angles',
      'data-group-ids',
      'data-np',
      'vector-effect',
      'class',
      'clip-path',
      'clip-rule',
      'id',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'id',
      'class',
      'marker-end',
      'marker-mid',
      'marker-start',
      'mask',
      'opacity',
      'points',
      'requiredFeatures',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'transform',
    ],
    polyline: [
      'data-original-layer',
      'data-object-name',
      'data-group-angles',
      'data-group-ids',
      'data-np',
      'vector-effect',
      'class',
      'clip-path',
      'clip-rule',
      'id',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'marker-end',
      'marker-mid',
      'marker-start',
      'mask',
      'opacity',
      'points',
      'requiredFeatures',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'transform',
    ],
    radialGradient: [
      'fr',
      'class',
      'cx',
      'cy',
      'fx',
      'fy',
      'gradientTransform',
      'gradientUnits',
      'id',
      'r',
      'requiredFeatures',
      'spreadMethod',
      'systemLanguage',
      'xlink:href',
    ],
    rect: [
      'data-ratiofixed',
      'data-original-layer',
      'data-object-name',
      'data-group-angles',
      'data-group-ids',
      'data-np',
      'vector-effect',
      'class',
      'clip-path',
      'clip-rule',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'height',
      'id',
      'mask',
      'opacity',
      'requiredFeatures',
      'rx',
      'ry',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'transform',
      'width',
      'x',
      'y',
      'data-stl',
      'data-stl-kind',
      'data-stl-matrix',
      'data-stl-transform',
      'data-stl-point-cloud',
      'data-stl-source',
    ],
    stop: ['class', 'id', 'offset', 'requiredFeatures', 'stop-color', 'stop-opacity', 'style', 'systemLanguage'],
    svg: [
      'data-rotary-object',
      'data-original-layer',
      'data-group-angles',
      'data-group-ids',
      'data-np',
      'class',
      'clip-path',
      'clip-rule',
      'filter',
      'id',
      'height',
      'mask',
      'opacity',
      'overflow',
      'preserveAspectRatio',
      'requiredFeatures',
      'style',
      'systemLanguage',
      'transform',
      'viewBox',
      'width',
      'x',
      'xmlns',
      'xmlns:se',
      'xmlns:xlink',
      'y',
    ],
    switch: ['class', 'id', 'requiredFeatures', 'systemLanguage', 'transform'],
    symbol: [
      'data-bitmap',
      'class',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'font-family',
      'font-size',
      'font-style',
      'font-weight',
      'id',
      'opacity',
      'preserveAspectRatio',
      'requiredFeatures',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'transform',
      'viewBox',
      'data-origin-symbol',
      'data-image-symbol',
      'overflow',
      'data-bbox',
      'data-fullcolor',
      // symbol (docs/prd/symbol.md §6.1)
      'data-symbol-def',
      'data-symbol-name',
      'data-symbol-origin',
      'data-symbol-version',
    ],
    text: [
      'data-ratiofixed',
      'data-single-line',
      'data-np',
      'data-textpath',
      'data-orig-anchor',
      'data-origx',
      'data-origy',
      'class',
      'clip-path',
      'clip-rule',
      'dx',
      'dy',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'font-family',
      'font-size',
      'font-style',
      'font-weight',
      'id',
      'mask',
      'opacity',
      'requiredFeatures',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'text-anchor',
      'text-decoration',
      'transform',
      'x',
      'xml:space',
      'y',
      'letter-spacing',
      'data-verti',
      'data-line-spacing',
      'data-original-layer',
      'data-object-name',
      'data-group-angles',
      'data-group-ids',
      'font-postscript',
      'data-vt-type',
      'data-vt-offset',
      'data-fit-text',
      'data-fit-text-align',
      'data-fit-text-size',
      'data-column-count',
      'data-params-label',
      'data-params-label-keys',
    ],
    textPath: [
      'alignment-baseline',
      'class',
      'dominant-baseline',
      'href',
      'id',
      'method',
      'requiredFeatures',
      'spacing',
      'startOffset',
      'style',
      'systemLanguage',
      'transform',
      'vector-effect',
    ],
    title: [],
    tspan: [
      'data-original-layer',
      'data-group-angles',
      'data-group-ids',
      'baseline-shift',
      'class',
      'clip-path',
      'clip-rule',
      'dx',
      'dy',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'font-family',
      'font-size',
      'font-style',
      'font-weight',
      'id',
      'mask',
      'opacity',
      'requiredFeatures',
      'rotate',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'systemLanguage',
      'text-anchor',
      'text-decoration',
      'textLength',
      'transform',
      'vector-effect',
      'x',
      'xml:space',
      'y',
      'data-wrapped',
      'lengthAdjust',
    ],
    use: [
      'data-original-path',
      'data-bitmap',
      'data-shading',
      'data-threshold',
      'data-fullcolor',
      'display-fullcolor',
      'data-pwm',
      'data-gradient-calibration',
      'data-color',
      'data-pass',
      'data-zstep',
      'data-no-bg',
      'preserveAspectRatio',
      'opacity',
      'data-ratiofixed',
      'data-xform',
      'data-original-layer',
      'data-object-name',
      'data-group-angles',
      'data-group-ids',
      'data-np',
      'class',
      'clip-path',
      'clip-rule',
      'fill',
      'fill-opacity',
      'fill-rule',
      'filter',
      'height',
      'id',
      'mask',
      'stroke',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-opacity',
      'stroke-width',
      'style',
      'transform',
      'width',
      'x',
      'xlink:href',
      'y',
      'data-svg',
      'data-dxf',
      'data-vt-type',
      'data-vt-offset',
      'data-invert',
      'data-props',
      'data-code',
    ],

    // MathML Elements
    annotation: ['encoding'],
    'annotation-xml': ['encoding'],
    maction: ['actiontype', 'other', 'selection'],
    math: ['class', 'id', 'display', 'xmlns'],
    menclose: ['notation'],
    merror: [],
    mfrac: ['linethickness'],
    mi: ['mathvariant'],
    mmultiscripts: [],
    mn: [],
    mo: ['fence', 'lspace', 'maxsize', 'minsize', 'rspace', 'stretchy'],
    mover: [],
    mpadded: ['lspace', 'width', 'height', 'depth', 'voffset'],
    mphantom: [],
    mprescripts: [],
    mroot: [],
    mrow: ['xlink:href', 'xlink:type', 'xmlns:xlink'],
    mspace: ['depth', 'height', 'width'],
    msqrt: [],
    mstyle: ['displaystyle', 'mathbackground', 'mathcolor', 'mathvariant', 'scriptlevel'],
    msub: [],
    msubsup: [],
    msup: [],
    mtable: [
      'align',
      'columnalign',
      'columnlines',
      'columnspacing',
      'displaystyle',
      'equalcolumns',
      'equalrows',
      'frame',
      'rowalign',
      'rowlines',
      'rowspacing',
      'width',
    ],
    mtd: ['columnalign', 'columnspan', 'rowalign', 'rowspan'],
    mtext: [],
    mtr: ['columnalign', 'rowalign'],
    munder: [],
    munderover: [],
    none: [],
    semantics: [],
  };

  // Preserve SVG geometry and text calibration on editable project objects.
  $.each(['circle', 'ellipse', 'line', 'path', 'polygon', 'polyline', 'rect'], function (_, tag) {
    svgWhiteList_[tag].push('display', 'pathLength');
  });
  $.each(['text', 'tspan'], function (_, tag) {
    svgWhiteList_[tag].push('display', 'textLength', 'lengthAdjust', 'rotate');
  });

  $.each(['svg', 'switch', 'marker', 'textPath'], function (_, tag) {
    svgWhiteList_[tag].push(
      'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-dasharray', 'stroke-dashoffset',
      'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-opacity', 'stroke-width',
      'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor'
    );
  });
  svgWhiteList_.textPath.push('textLength', 'lengthAdjust');
  svgWhiteList_.marker.push('style');
  $.each(['g','svg','symbol'], function (_,tag) {
    svgWhiteList_[tag].push('word-spacing','marker-start','marker-mid','marker-end');
  });
  svgWhiteList_.switch.push('style');
  $.each(['text', 'textPath', 'tspan'], function (_, tag) {
    svgWhiteList_[tag].push(
      'font-variant', 'direction', 'unicode-bidi', 'writing-mode', 'word-spacing',
      'alignment-baseline', 'dominant-baseline', 'white-space'
    );
  });

  // Filters route intermediate results by name, without external hrefs.
  $.each(['feFuncR', 'feFuncG', 'feFuncB', 'feFuncA'], function (_, tag) {
    svgWhiteList_[tag] = ['id', 'type', 'tableValues', 'slope', 'intercept', 'amplitude', 'exponent', 'offset'];
  });
  var filterPrimitives = [
    'feComponentTransfer', 'feDisplacementMap',
    'feOffset', 'feGaussianBlur', 'feDropShadow', 'feColorMatrix', 'feMorphology',
    'feComposite', 'feMerge', 'feBlend', 'feFlood'
  ];
  $.each(filterPrimitives, function (_, tag) {
    svgWhiteList_[tag].push('id', 'in', 'result', 'x', 'y', 'width', 'height', 'color-interpolation-filters');
  });

  // Produce a Namespace-aware version of svgWhitelist
  var svgWhiteListNS_ = {};
  $.each(svgWhiteList_, function (elt, atts) {
    // Retain conditional rendering when a switch chooses its first
    // supported child. Dropping the condition can activate a hidden branch.
    if (atts.indexOf('requiredFeatures') >= 0) atts.push('requiredExtensions');

    if (atts.indexOf('transform') >= 0) atts.push('transform-origin', 'visibility', 'color');

    var attNS = {};
    $.each(atts, function (i, att) {
      if (att.indexOf(':') >= 0) {
        var v = att.split(':');
        attNS[v[1]] = NS[v[0].toUpperCase()];
      } else {
        attNS[att] = att == 'xmlns' ? NS.XMLNS : null;
      }
    });
    svgWhiteListNS_[elt] = attNS;
  });

  // CSS angles and lengths cannot be copied verbatim to SVG transform
  // lists. Resolve absolute transforms without mounting an untrusted node.
  function inlineTransform(style) {
    if (!style || !style.transform || (style.transformBox && style.transformBox !== 'view-box')) return null;
    var origin = (style.transformOrigin || '0px 0px').split(/\s+/);
    if (
      origin.length !== 2 ||
      !origin.every(function (v) {
        return /^[-+]?(?:\d+\.?\d*|\.\d+)px$/.test(v);
      })
    )
      return null;

    try {
      var matrix = new DOMMatrix(style.transform);
      if (!matrix.is2D) return null;
      var x = parseFloat(origin[0]);
      var y = parseFloat(origin[1]);
      var values = [
        matrix.a,
        matrix.b,
        matrix.c,
        matrix.d,
        matrix.e + x - matrix.a * x - matrix.c * y,
        matrix.f + y - matrix.b * x - matrix.d * y,
      ];
      return values.every(Number.isFinite) ? 'matrix(' + values.join(' ') + ')' : null;
    } catch (error) {
      return null;
    }
  }

  // Check every reference, including quoted or chained filter URLs. Escapes,
  // comment tokens and unresolved variables could hide a non-local target.
  function localPaint(value) {
    if (/\\|\/\*|(?:var|image(?:-set)?|src|attr|paint|expression)\(/i.test(value)) return false;
    if (!/url\(/i.test(value)) return true;
    var remainder = value.replace(/url\(\s*(?:"#[^"]+"|'#[^']+'|#[^\s"'()]+)\s*\)/gi, '');
    return !/url\(/i.test(remainder);
  }

  // Use the browser's winning declarations, including priority and duplicate
  // declarations. Never copy the style text or arbitrary custom properties.
  function rewriteStyle(node, allowed, inherited) {
    var style = node.style;
    var variables = inherited;
    var canTransform = Object.hasOwn(allowed, 'transform') && style.transform;
    // Individual CSS transforms compose with (rather than replace) an SVG transform.
    // When they share an origin, the browser needs the origin until layout.
    var translate = style.translate;
    var rotate = style.rotate;
    var scale = style.scale;
    var motion = style.getPropertyValue('offset-path');
    var matrix = canTransform && !motion && !translate && !rotate && !scale && !node.hasAttribute('transform-origin') && inlineTransform(style);
    var names = [];
    for (var i = 0; i < style.length; i++) {
      var name = style.item(i);
      if (name.startsWith('--')) {
        if (variables === inherited) variables = Object.create(inherited || null);
        variables[name] = style.getPropertyValue(name).trim();
      } else if (name !== 'transform' && Object.hasOwn(allowed, name) && allowed[name] === null) {
        names.push(name);
      }
    }

    names.forEach(function (name) {
      var value = style.getPropertyValue(name);
      // Resolve a direct numeric variable or fallback without evaluating
      // arbitrary CSS tokens, nested substitutions, or URL-bearing values.
      var ref = /^var\(\s*(--[\w-]+)\s*(?:,([^()]+))?\)$/.exec(value);
      if (ref) {
        value = ((variables && variables[ref[1]]) || ref[2] || '').trim();
        if (!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?(?:%|px)?$/i.test(value)) return;
      }
      // CSS d is a path() function. The SVG attribute accepts only the path data.
      if (name === 'd') {
        if (value === 'none') value = '';
        else {
          var path = /^path\(\s*(["'])([Mm][MmZzLlHhVvCcSsQqTtAa0-9eE.+,\s-]+)\1\s*\)$/.exec(value);
          if (!path) return;
          value = path[2];
        }
      }
      if (name === 'transform-origin' && matrix) return;
      node.setAttribute(name, value);
    });

    // A detached project has no layout box. Keep only parsed 2D transform
    // declarations when their percentages need the eventual rendered box.
    var transform = canTransform && !matrix && style.transform;
    var box = style.transformBox;
    var origin = style.transformOrigin;
    // Keep CSS-only declarations through their parsed properties. A motion
    // path must be literal geometry, never a URL or an unresolved expression.
    var distance = style.getPropertyValue('offset-distance');
    var direction = style.getPropertyValue('offset-rotate');
    var canText = Object.hasOwn(allowed, 'font-family');
    var textCase = canText && style.getPropertyValue('text-transform');
    var features = canText && style.getPropertyValue('font-feature-settings');
    var adjust = canText && style.getPropertyValue('font-size-adjust');
    var shadow = canText && style.getPropertyValue('text-shadow');
    var spaces = canText && style.getPropertyValue('white-space');
    node.removeAttribute('style');
    if (canText) {
      if (/^(?:none|[+]?(?:\d+\.?\d*|\.\d+))$/.test(adjust)) node.style.setProperty('font-size-adjust', adjust);
      if (shadow && localPaint(shadow) && !/url\(/i.test(shadow)) node.style.setProperty('text-shadow', shadow);
      if (/^(?:pre|pre-wrap|break-spaces|pre-line|normal|nowrap)$/.test(spaces)) node.style.whiteSpace = spaces;
      if (/^(?:uppercase|lowercase|capitalize|none)$/.test(textCase)) node.style.setProperty('text-transform', textCase);
      if (/^(?:normal|["'][\w ]{4}["'](?:\s+(?:on|off|\d+))?(?:,\s*["'][\w ]{4}["'](?:\s+(?:on|off|\d+))?)*)$/.test(features)) {
        node.style.setProperty('font-feature-settings', features);
      }
    }
    if (Object.hasOwn(allowed, 'transform')) {
      if (/^path\(\s*(["'])[Mm][MmZzLlHhVvCcSsQqTtAa0-9eE.+,\s-]+\1\s*\)$/.test(motion)) {
        node.style.setProperty('offset-path', motion);
        if (/^[-+.\de]+(?:%|px)?$/i.test(distance)) node.style.setProperty('offset-distance', distance);
        if (/^(?:auto|reverse|(?:(?:auto|reverse) )?[-+.\de]+(?:deg|grad|rad|turn))$/i.test(direction)) {
          node.style.setProperty('offset-rotate', direction);
        }
      }
      if (translate && /^[-+.\de% px]+$/i.test(translate)) node.style.translate = translate;
      if (rotate && /^[-+.\de]+(?:deg|grad|rad|turn)$/i.test(rotate)) node.style.rotate = rotate;
      if (scale && /^[-+.\de% ]+$/i.test(scale)) node.style.scale = scale;
      if (box && /^(?:fill|stroke|view)-box$/.test(box)) node.style.transformBox = box;
    }
    if (matrix) {
      node.setAttribute('transform', matrix);
    } else if (
      transform &&
      /^(?:(?:matrix|rotate|scale[xy]?|skew[xy]?|translate[xy]?)\([-+.\de%, pxradgturn]*\)\s*)+$/i.test(transform) &&
      (!box || /^(?:fill|stroke|view)-box$/.test(box)) &&
      (!origin || /^[-+.\d% px]+$/.test(origin))
    ) {
      node.style.transform = transform;
      if (origin) node.style.transformOrigin = origin;
    }
    return variables;
  }

  // Function: svgedit.sanitize.sanitizeSvg
  // Sanitizes the input node and its children
  // It only keeps what is allowed from our whitelist defined above
  //
  // Parameters:
  // node - The DOM element to be checked (we'll also check its children)
  svgedit.sanitize.sanitizeSvg = function (node, variables) {
    // Cleanup text nodes
    // Spaces between text runs separate words. Older projects used line breaks
    // to pretty-print the children of text elements, not as editable content.
    if (node.nodeType === 3 && node.parentNode) {
      var tag = node.parentNode.tagName;
      if (tag === 'tspan') return;
      if ((tag === 'text' || tag === 'textPath') && !/^[ \t]*[\r\n]\s*$/.test(node.nodeValue)) return;
      // 3 == TEXT_NODE
      // Trim whitespace
      node.nodeValue = node.nodeValue.replace(/^\s+|\s+$/g, '');
      // Remove if empty
      if (node.nodeValue.length === 0) {
        node.parentNode.removeChild(node);
      }
    }

    // We only care about element nodes.
    // Automatically return for all non-element nodes, such as comments, etc.
    if (node.nodeType != 1) {
      // 1 == ELEMENT_NODE
      return;
    }

    var doc = node.ownerDocument;
    var parent = node.parentNode;
    // can parent ever be null here?  I think the root node's parent is the document...
    if (!doc || !parent) {
      return;
    }

    var allowedAttrs = svgWhiteList_[node.nodeName];
    var allowedAttrsNS = svgWhiteListNS_[node.nodeName];
    var i;
    // if this element is supported, sanitize it
    if (typeof allowedAttrs !== 'undefined') {
      // SVG 2 gives plain href precedence. The editor stores local use
      // targets in the xlink namespace, which also passes the checks below.
      if (node.nodeName === 'use' && node.hasAttribute('href')) {
        var localUse = node.getAttribute('href').trim();
        if (/^#[^\s#]+$/.test(localUse)) node.setAttributeNS(NS.XLINK, 'xlink:href', localUse);
      }
      var seAttrs = [];
      i = node.attributes.length;
      while (i--) {
        // if the attribute is not in our whitelist, then remove it
        // could use jQuery's inArray(), but I don't know if that's any better
        var attr = node.attributes.item(i);
        var attrName = attr.nodeName;
        var attrLocalName = attr.localName;
        var attrNsURI = attr.namespaceURI;
        // Check that an attribute with the correct localName in the correct namespace is on
        // our whitelist or is a namespace declaration for one of our allowed namespaces
        if (
          !(
            allowedAttrsNS.hasOwnProperty(attrLocalName) &&
            attrNsURI == allowedAttrsNS[attrLocalName] &&
            attrNsURI != NS.XMLNS
          ) &&
          !(attrNsURI == NS.XMLNS && REVERSE_NS[attr.value])
        ) {
          // TODO(codedread): Programmatically add the se: attributes to the NS-aware whitelist.
          // Bypassing the whitelist to allow se: prefixes.
          // Is there a more appropriate way to do this?
          if (attrName.indexOf('se:') === 0) {
            seAttrs.push([attrName, attr.value]);
          }
          node.removeAttributeNS(attrNsURI, attrLocalName);
        }

        // Add spaces before negative signs where necessary
        if (svgedit.browser.isGecko()) {
          switch (attrName) {
            case 'transform':
            case 'gradientTransform':
            case 'patternTransform':
              var val = attr.value.replace(/(\d)-/g, '$1 -');
              node.setAttribute(attrName, val);
              break;
          }
        }

        if (attrName === 'style' && node.hasAttribute('style')) {
          if (attr.value === 'pointer-events:inherit' || !node.style) node.removeAttribute('style');
          else variables = rewriteStyle(node, allowedAttrsNS, variables);
        }
      }

      $.each(seAttrs, function (i, attr) {
        node.setAttributeNS(NS.SE, attr[0], attr[1]);
      });

      // for some elements that have a xlink:href, ensure the URI refers to a local element
      // (but not for links)
      var href = svgedit.utilities.getHref(node);
      if (
        href &&
        ['filter', 'linearGradient', 'pattern', 'radialGradient', 'textPath', 'use'].indexOf(node.nodeName) >= 0
      ) {
        // TODO: we simply check if the first character is a #, is this bullet-proof?
        if (href[0] != '#') {
          // remove the attribute (but keep the element)
          svgedit.utilities.setHref(node, '');
          node.removeAttributeNS(NS.XLINK, 'href');
        }
      }

      // Safari crashes on a <use> without a xlink:href, so we just remove the node here
      if (node.nodeName == 'use' && !svgedit.utilities.getHref(node)) {
        parent.removeChild(node);
        return;
      }
      // if the element has attributes pointing to a non-local reference,
      // need to remove the attribute
      $.each(
        ['clip-path', 'fill', 'filter', 'marker-end', 'marker-mid', 'marker-start', 'mask', 'stroke'],
        function (i, attr) {
          var val = node.getAttribute(attr);
          if (val && !localPaint(val)) node.removeAttribute(attr);
        },
      );

      // File notes contain JSON text. Drop any embedded markup before the scene is adopted.
      if (node.nodeName === 'metadata' && (node.classList.contains('beam-notes') || node.classList.contains('beam-assemblies'))) {
        node.replaceChildren(doc.createTextNode(node.textContent));
      }

      // recurse to children
      i = node.childNodes.length;
      while (i--) {
        svgedit.sanitize.sanitizeSvg(node.childNodes.item(i), variables);
      }
    }
    // else (element not supported), remove it
    else {
      // remove all children from this node and insert them before this node
      // FIXME: in the case of animation elements this will hardly ever be correct
      var children = [];
      while (node.hasChildNodes()) {
        //Only insert not text elements
        if (node.firstChild.nodeType !== 3) {
          children.push(parent.insertBefore(node.firstChild, node));
        } else {
          node.removeChild(node.firstChild);
        }
      }

      // remove this node from the document altogether
      parent.removeChild(node);

      // call sanitizeSvg on each of those children
      i = children.length;
      while (i--) {
        svgedit.sanitize.sanitizeSvg(children[i], variables);
      }
    }
  };
})();
