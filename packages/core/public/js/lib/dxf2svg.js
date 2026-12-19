(function(f){if(typeof exports==="object"&&typeof module!=="undefined"){module.exports=f()}else if(typeof define==="function"&&define.amd){define([],f)}else{var g;if(typeof window!=="undefined"){g=window}else if(typeof global!=="undefined"){g=global}else if(typeof self!=="undefined"){g=self}else{g=this}g.dxf = f()}})(function(){var define,module,exports;return (function(){function e(t,n,r){function s(o,u){if(!n[o]){if(!t[o]){var a=typeof require=="function"&&require;if(!u&&a)return a(o,!0);if(i)return i(o,!0);var f=new Error("Cannot find module '"+o+"'");throw f.code="MODULE_NOT_FOUND",f}var l=n[o]={exports:{}};t[o][0].call(l.exports,function(e){var n=t[o][1][e];return s(n?n:e)},l,l.exports,e,t,n,r)}return n[o].exports}var i=typeof require=="function"&&require;for(var o=0;o<r.length;o++)s(r[o]);return s}return e})()({1:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _createClass = function () { function defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } } return function (Constructor, protoProps, staticProps) { if (protoProps) defineProperties(Constructor.prototype, protoProps); if (staticProps) defineProperties(Constructor, staticProps); return Constructor; }; }();

  function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

  var BoundingBox = function () {
    function BoundingBox() {
      _classCallCheck(this, BoundingBox);

      var minX = Infinity;
      var maxX = -Infinity;
      var maxY = -Infinity;
      var minY = Infinity;

      Object.defineProperty(this, 'minX', {
        get: function get() {
          return minX;
        }
      });

      Object.defineProperty(this, 'maxX', {
        get: function get() {
          return maxX;
        }
      });

      Object.defineProperty(this, 'maxY', {
        get: function get() {
          return maxY;
        }
      });

      Object.defineProperty(this, 'minY', {
        get: function get() {
          return minY;
        }
      });

      Object.defineProperty(this, 'width', {
        get: function get() {
          return maxX - minX;
        }
      });

      Object.defineProperty(this, 'height', {
        get: function get() {
          return maxY - minY;
        }
      });

      this.expandByPoint = function (x, y) {
        if (x < minX) {
          minX = x;
        }
        if (x > maxX) {
          maxX = x;
        }
        if (y < minY) {
          minY = y;
        }
        if (y > maxY) {
          maxY = y;
        }
      };
    }

    _createClass(BoundingBox, [{
      key: 'toString',
      value: function toString() {
        return 'min: ' + this.minX + ',' + this.minY + ' max: ' + this.maxX + ',' + this.maxY;
      }
    }, {
      key: 'expandByTranslatedBox',
      value: function expandByTranslatedBox(box, x, y) {
        this.expandByPoint(box.minX + x, box.maxY + y);
        this.expandByPoint(box.maxX + x, box.minY + y);
      }
    }, {
      key: 'expandByBox',
      value: function expandByBox(box) {
        this.expandByPoint(box.minX, box.maxY);
        this.expandByPoint(box.maxX, box.minY);
      }
    }]);

    return BoundingBox;
  }();

  exports.default = BoundingBox;
  },{}],2:[function(require,module,exports){
  "use strict";

  module.exports = {
    verbose: false
  };
  },{}],3:[function(require,module,exports){
  'use strict';

  var cloneDeep = require('lodash.clonedeep');

  // Both the size preview and final paths must expand the same block instances.
  module.exports = function (parseResult, skip = () => {}, exclude = () => {}) {
    // DXF names are case-insensitive. Retain table spelling, or the first
    // encountered spelling for drawings without a layer table.
    const layers = new Map(Object.values(parseResult.tables?.layers ?? {})
      .map(layer => [layer.name.toUpperCase(), layer]));
    const blocks = new Map(parseResult.blocks.map(block => [block.name?.toUpperCase(), block]));
    const active = new Set();
    const result = [];
    let instances = 0;
    let expanded = 0;

    function gather(entities, transforms, parentLayer, overrides, blockPaint) {
      for (const entity of entities) {
        // Charge skipped records to the expansion limit too, including invisible block data.
        if (transforms.length && ++expanded > 100000) throw new Error('DXF block expansion too large');
        // Only layer 0 inherits the INSERT layer. Explicitly named block
        // members stay on their own layers, even through nested inserts.
        const name = entity.layer && entity.layer !== '0' ? entity.layer : parentLayer ?? '0';
        const key = name.toUpperCase();
        let table = layers.get(key);
        if (!table) {
          table = { name };
          layers.set(key, table);
        }
        const layer = table.name;
        // ATTDEF describes a field. Only constants without an instance value are artwork.
        const definition = entity.type === 'ATTDEF' &&
          (!(entity.flags & 2) || overrides?.has(entity.tag));
        if (definition || entity.hidden || table.colorNumber < 0 || (table.flags & 1)) {
          exclude(entity.type);
          for (const attribute of entity.attributes || []) exclude(attribute.type);
          continue;
        }
        if (entity.unsupported) {
          skip(entity.type);
          continue;
        }
        // True color overrides the indexed fallback. BYBLOCK inherits the
        // resolved INSERT color, which may itself have come from a layer.
        let paint = entity;
        if (entity.trueColor === undefined) {
          if (entity.colorNumber === 0) paint = blockPaint ?? table;
          else if (entity.colorNumber === undefined || entity.colorNumber === 256) paint = table;
        }
        if (entity.type !== 'INSERT') {
          const copy = cloneDeep(entity);
          copy.layer = layer;
          copy.colorNumber = paint.colorNumber;
          copy.trueColor = paint.trueColor;
          copy.transforms = transforms;
          result.push(copy);
          continue;
        }

        const block = blocks.get(entity.block?.toUpperCase());
        if (!block?.entities) {
          skip('INSERT');
          for (const attribute of entity.attributes || []) skip(attribute.type);
          continue;
        }
        if (active.has(block) || active.size >= 64) throw new Error('Invalid nested DXF block');
        const columns = entity.columnCount ?? 1;
        const rows = entity.rowCount ?? 1;
        instances += columns * rows;
        if (!Number.isSafeInteger(instances) || columns < 1 || rows < 1 || instances > 100000) {
          throw new Error('Invalid DXF array dimensions');
        }

        const xScale = entity.xscale ?? 1;
        const yScale = entity.yscale ?? 1;
        const rotation = entity.rotation ?? 0;
        const angle = rotation * Math.PI / 180;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        // OCS with a reversed normal reflects the X axis after rotation and translation.
        const sign = entity.zExtrusion === -1 ? -1 : 1;
        const tags = new Set(entity.attributes?.map(attribute => attribute.tag));
        active.add(block);
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < columns; col++) {
            // Grid spacing rotates with the block but is already in drawing units.
            const dx = col * (entity.columnSpacing ?? 0) - (block.x ?? 0) * xScale;
            const dy = row * (entity.rowSpacing ?? 0) - (block.y ?? 0) * yScale;
            const transform = {
              x: sign * ((entity.x ?? 0) + dx * cos - dy * sin),
              y: (entity.y ?? 0) + dx * sin + dy * cos,
              xScale: sign * xScale, yScale, rotation: sign * rotation
            };
            gather(block.entities, [transform, ...transforms], layer, tags, paint);
            // Attached ATTRIB coordinates already include their INSERT. Only array spacing
            // and any enclosing block transforms still apply.
            if (entity.attributes) {
              const offsetX = col * (entity.columnSpacing ?? 0);
              const offsetY = row * (entity.rowSpacing ?? 0);
              const offset = {
                x: sign * (offsetX * cos - offsetY * sin),
                y: offsetX * sin + offsetY * cos
              };
              gather(entity.attributes, [offset, ...transforms], layer, undefined, paint);
            }
          }
        }
        active.delete(block);
      }
    }
    gather(parseResult.entities, []);
    return result;
  };
  },{"./util/logger":27,"lodash.clonedeep":37}],4:[function(require,module,exports){
  'use strict';

  var bspline = require('b-spline');

  var logger = require('./util/logger');

  var createArcForLWPolyine = require('./util/createArcForLWPolyline');

  /**
   * Rotate a set of points
   * @param points the points
   * @param angle the rotation angle
   */
  var rotate = function rotate(points, angle) {
    return points.map(function (p) {
      return [p[0] * Math.cos(angle) - p[1] * Math.sin(angle), p[1] * Math.cos(angle) + p[0] * Math.sin(angle)];
    });
  };

  /**
   * @param cx center X
   * @param cy center Y
   * @param rx radius X
   * @param ry radius Y
   * @param start start angle in radians
   * @param start end angle in radians
   */
  var interpolateElliptic = function interpolateElliptic(cx, cy, rx, ry, start, end, rotationAngle) {
    if (end < start) {
      end += Math.PI * 2;
    }

    // ----- Relative points -----

    // Start point
    var points = [];
    // These points only measure bounds. Output uses cubic Béziers regardless of radius.
    const steps = Math.min(4096, 4 * Math.ceil(18 * Math.max(Math.sqrt(Math.abs(rx * ry)), 1)));
    const dTheta = Math.PI * 2 / steps;
    if (!Number.isFinite(start) || !Number.isFinite(end) || Math.abs(end - start) > Math.PI * 2 + 1e-6) {
      throw new Error('Invalid DXF arc');
    }
    for (let index = 0; index < steps && start + index * dTheta < end - 1e-6; index++) {
      const theta = start + index * dTheta;
      points.push([Math.cos(theta) * rx, Math.sin(theta) * ry]);
    }
    points.push([Math.cos(end) * rx, Math.sin(end) * ry]);

    // ----- Rotate -----
    if (rotationAngle) {
      points = rotate(points, rotationAngle);
    }

    // ----- Offset center -----
    points = points.map(function (p) {
      return [cx + p[0], cy + p[1]];
    });

    return points;
  };

  var applyTransforms = function applyTransforms(polyline, transforms) {
    transforms.forEach(function (transform) {
      polyline = polyline.map(function (p) {
        // Use a copy to avoid side effects
        var p2 = [p[0], p[1]];
        if (transform.xScale) {
          p2[0] = p2[0] * transform.xScale;
        }
        if (transform.yScale) {
          p2[1] = p2[1] * transform.yScale;
        }
        if (transform.rotation) {
          var angle = transform.rotation / 180 * Math.PI;
          p2 = [p2[0] * Math.cos(angle) - p2[1] * Math.sin(angle), p2[1] * Math.cos(angle) + p2[0] * Math.sin(angle)];
        }
        if (transform.x) {
          p2[0] = p2[0] + transform.x;
        }
        if (transform.y) {
          p2[1] = p2[1] + transform.y;
        }
        return p2;
      });
    });
    return polyline;
  };

  /**
   * Convert a parsed DXF entity to a polyline. These can be used to render the
   * the DXF in SVG, Canvas, WebGL etc., without depending on native support
   * of primitive objects (ellispe, spline etc.)
   */
  module.exports = function (entity) {
    var polyline = void 0;

    if (entity.type === 'LINE') {
      polyline = [[entity.start.x, entity.start.y], [entity.end.x, entity.end.y]];
    }

    if (entity.type === 'LWPOLYLINE' || entity.type === 'POLYLINE') {
      polyline = [];
      if (entity.vertices.length) {
        const vertices = entity.vertices;
        const count = vertices.length;
        for (var i = 0, il = count + Number(!!entity.closed); i < il - 1; ++i) {
          const next = vertices[(i + 1) % count];
          var from = [vertices[i].x, vertices[i].y];
          var to = [next.x, next.y];
          polyline.push(from);
          if (entity.vertices[i].bulge) {
            for (const point of createArcForLWPolyine(from, to, entity.vertices[i].bulge)) polyline.push(point);
          }
          // The last iteration of the for loop
          if (i === il - 2) {
            polyline.push(to);
          }
        }
        // Bulges are expressed in the object plane too. Reflect only
        // after interpolation, before applying enclosing block transforms.
        if (entity.extrusionZ === -1 && !entity.is3D) {
          for (const point of polyline) point[0] = -point[0];
        }
      } else {
        logger.warn('Polyline entity with no vertices');
      }
    }

    if (entity.type === 'CIRCLE') {
      polyline = interpolateElliptic(entity.x, entity.y, entity.r, entity.r, 0, Math.PI * 2);

      // Don't know why, but just like arcs and ellipses
      var _flipY = entity.extrusionZ === -1;
      if (_flipY) {
        polyline = polyline.map(function (p) {
          return [-p[0], p[1]];
        });
      }
    }

    if (entity.type === 'ELLIPSE') {
      var rx = Math.sqrt(entity.majorX * entity.majorX + entity.majorY * entity.majorY);
      // The major vector is in world coordinates. The minor direction
      // is the extrusion normal crossed with that vector.
      var ry = entity.axisRatio * rx * (entity.extrusionZ === -1 ? -1 : 1);
      var majorAxisRotation = -Math.atan2(-entity.majorY, entity.majorX);
      polyline = interpolateElliptic(entity.x, entity.y, rx, ry, entity.startAngle, entity.endAngle, majorAxisRotation);
    }

    if (entity.type === 'ARC') {
      // Why on earth DXF has degree start & end angles for arc,
      // and radian start & end angles for ellipses is a mystery
      polyline = interpolateElliptic(entity.x, entity.y, entity.r, entity.r, entity.startAngle, entity.endAngle, undefined, false);

      // I kid you not, ARCs and ELLIPSEs handle this differently,
      // as evidenced by how AutoCAD actually renders these entities
      var _flipY = entity.extrusionZ === -1;
      if (_flipY) {
        polyline = polyline.map(function (p) {
          return [-p[0], p[1]];
        });
      }
    }

    if (entity.type === 'SPLINE') {
      const { controlPoints, degree, knots, weights } = entity;
      if (degree === 1) {
        // Every nonempty knot span is a straight segment. Uniform sampling
        // can miss short spans entirely, even with only a few vertices.
        polyline = controlPoints.map(point => [point.x, point.y]);
      } else {
        polyline = [];
        for (let t = 0; t <= 500; t++) {
          polyline.push(bspline(t / 500, degree + 1, controlPoints, knots, weights));
        }
      }
    }

    if (!polyline) {
      logger.warn('unsupported entity for converting to polyline:', entity.type);
      return [];
    }
    return applyTransforms(polyline, entity.transforms);
  };
  },{"./util/createArcForLWPolyline":26,"./util/logger":27,"b-spline":28}],5:[function(require,module,exports){
  'use strict';

  module.exports = function (entities) {
    return entities.reduce(function (acc, entity) {
      var layer = entity.layer;
      if (!acc[layer]) {
        acc[layer] = [];
      }
      acc[layer].push(entity);
      return acc;
    }, {});
  };
  },{}],6:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _entities = require('./entities');

  var _entities2 = _interopRequireDefault(_entities);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  exports.default = function (tuples) {
    var state = void 0;
    var blocks = [];
    var block = void 0;
    var entitiesTuples = [];

    tuples.forEach(function (tuple) {
      var type = tuple[0];
      var value = tuple[1];

      if (type === 0 && value === 'BLOCK') {
        state = 'block';
        block = {};
        entitiesTuples = [];
        blocks.push(block);
      } else if (type === 0 && value === 'ENDBLK') {
        if (state === 'entities') {
          block.entities = (0, _entities2.default)(entitiesTuples);
        } else {
          block.entities = [];
        }
        entitiesTuples = undefined;
        state = undefined;
      } else if (state === 'block' && type !== 0) {
        switch (type) {
          case 1:
            block.xref = value;
            break;
          case 2:
            block.name = value;
            break;
          case 10:
            block.x = value;
            break;
          case 20:
            block.y = value;
            break;
          case 30:
            block.z = value;
            break;
          default:
            break;
        }
      } else if (state === 'block' && type === 0) {
        state = 'entities';
        entitiesTuples.push(tuple);
      } else if (state === 'entities') {
        entitiesTuples.push(tuple);
      }
    });

    return blocks;
  };
  },{"./entities":7}],7:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _logger = require('../util/logger');

  var _logger2 = _interopRequireDefault(_logger);

  var _point = require('./entity/point');

  var _point2 = _interopRequireDefault(_point);

  var _line = require('./entity/line');

  var _line2 = _interopRequireDefault(_line);

  var _lwpolyline = require('./entity/lwpolyline');

  var _lwpolyline2 = _interopRequireDefault(_lwpolyline);

  var _polyline = require('./entity/polyline');

  var _polyline2 = _interopRequireDefault(_polyline);

  var _vertex = require('./entity/vertex');

  var _vertex2 = _interopRequireDefault(_vertex);

  var _circle = require('./entity/circle');

  var _circle2 = _interopRequireDefault(_circle);

  var _arc = require('./entity/arc');

  var _arc2 = _interopRequireDefault(_arc);

  var _ellipse = require('./entity/ellipse');

  var _ellipse2 = _interopRequireDefault(_ellipse);

  var _spline = require('./entity/spline');

  var _spline2 = _interopRequireDefault(_spline);

  var _solid = require('./entity/solid');

  var _solid2 = _interopRequireDefault(_solid);

  var _mtext = require('./entity/mtext');

  var _mtext2 = _interopRequireDefault(_mtext);

  var _insert = require('./entity/insert');

  var _insert2 = _interopRequireDefault(_insert);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var handlers = [_point2.default, _line2.default, _lwpolyline2.default, _polyline2.default, _vertex2.default, _circle2.default, _arc2.default, _ellipse2.default, _spline2.default, _solid2.default, _mtext2.default, _insert2.default].reduce(function (acc, mod) {
    acc[mod.TYPE] = mod;
    return acc;
  }, {});

  exports.default = function (tuples) {
    var entities = [];
    var entityGroups = [];
    var currentEntityTuples = void 0;

    // First group them together for easy processing
    tuples.forEach(function (tuple) {
      var type = tuple[0];
      if (type === 0) {
        currentEntityTuples = [];
        entityGroups.push(currentEntityTuples);
      }
      currentEntityTuples.push(tuple);
    });

    let currentPolyline;
    let currentInsert;
    entityGroups.forEach(function (tuples) {
      const entityType = tuples[0][1];
      const content = tuples.slice(1);
      if (entityType !== 'ATTRIB') currentInsert = undefined;
      if (entityType !== 'VERTEX') currentPolyline = undefined;
      if (entityType === 'SEQEND') return;

      let entity;
      if (['TEXT', 'ATTRIB', 'ATTDEF'].includes(entityType)) {
        entity = _mtext2.default.process(content, entityType);
      } else if (['POINT', 'SOLID', 'VIEWPORT'].includes(entityType) || !Object.hasOwn(handlers, entityType)) {
        // Keep the record until block expansion so unused blocks contribute no warnings.
        entity = { type: entityType, unsupported: true, layer: content.find(([code]) => code === 8)?.[1] };
      } else {
        entity = handlers[entityType].process(content);
      }
      entity.hidden = content.some(([code, value]) =>
        (code === 67 && value === 1) || (code === 410 && value.trim().toUpperCase() !== 'MODEL') ||
        (code === 60 && value === 1) || (code === 62 && value < 0)
      ) || (['ATTRIB', 'ATTDEF'].includes(entityType) && !!(entity.flags & 1)) || entityType === 'VIEWPORT';
      if (entityType === 'POLYLINE') currentPolyline = entity;
      if (entityType === 'INSERT') currentInsert = entity;
      if (entityType === 'VERTEX' && currentPolyline) {
        currentPolyline.vertices.push(entity);
      } else if (entityType === 'ATTRIB' && currentInsert) {
        (currentInsert.attributes ??= []).push(entity);
      } else {
        if (entityType === 'VERTEX') entity.unsupported = true;
        entities.push(entity);
      }
    });

    return entities;
  };
  },{"../util/logger":27,"./entity/arc":8,"./entity/circle":9,"./entity/ellipse":11,"./entity/insert":12,"./entity/line":13,"./entity/lwpolyline":14,"./entity/mtext":15,"./entity/point":16,"./entity/polyline":17,"./entity/solid":18,"./entity/spline":19,"./entity/vertex":20}],8:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.process = exports.TYPE = undefined;

  var _common = require('./common');

  var _common2 = _interopRequireDefault(_common);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var TYPE = exports.TYPE = 'ARC';

  var process = exports.process = function process(tuples) {
    return tuples.reduce(function (entity, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 10:
          entity.x = value;
          break;
        case 20:
          entity.y = value;
          break;
        case 30:
          entity.z = value;
          break;
        case 39:
          entity.thickness = value;
          break;
        case 40:
          entity.r = value;
          break;
        case 50:
          // Some idiot decided that ELLIPSE angles are in radians but
          // ARC angles are in degrees
          entity.startAngle = value / 180 * Math.PI;
          break;
        case 51:
          entity.endAngle = value / 180 * Math.PI;
          break;
        default:
          Object.assign(entity, (0, _common2.default)(type, value));
          break;
      }
      return entity;
    }, {
      type: TYPE
    });
  };

  exports.default = { TYPE: TYPE, process: process };
  },{"./common":10}],9:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.process = exports.TYPE = undefined;

  var _common = require('./common');

  var _common2 = _interopRequireDefault(_common);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var TYPE = exports.TYPE = 'CIRCLE';

  var process = exports.process = function process(tuples) {
    return tuples.reduce(function (entity, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 10:
          entity.x = value;
          break;
        case 20:
          entity.y = value;
          break;
        case 30:
          entity.z = value;
          break;
        case 40:
          entity.r = value;
          break;
        default:
          Object.assign(entity, (0, _common2.default)(type, value));
          break;
      }
      return entity;
    }, {
      type: TYPE
    });
  };

  exports.default = { TYPE: TYPE, process: process };
  },{"./common":10}],10:[function(require,module,exports){
  "use strict";

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  exports.default = function (type, value) {
    switch (type) {
      case 6:
        // Linetype name (present if not BYLAYER).
        // The special name BYBLOCK indicates a
        // floating linetype. (optional)
        return {
          lineTypeName: value
        };
      case 8:
        return {
          layer: value
        };
      case 48:
        // Linetype scale (optional)
        return {
          lineTypeScale: value
        };
      case 60:
        // Object visibility (optional): 0 = visible, 1 = invisible.
        return {
          visible: value === 0
        };
      case 62:
        // Color number (present if not BYLAYER).
        // Zero indicates the BYBLOCK (floating) color.
        // 256 indicates BYLAYER.
        // A negative value indicates that the layer is turned off. (optional)
        return {
          colorNumber: value
        };
      case 420:
        return { trueColor: value };
      case 210:
        return {
          extrusionX: value
        };
      case 220:
        return {
          extrusionY: value
        };
      case 230:
        return {
          extrusionZ: value
        };
      default:
        return {};
    }
  };
  },{}],11:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.process = exports.TYPE = undefined;

  var _common = require('./common');

  var _common2 = _interopRequireDefault(_common);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var TYPE = exports.TYPE = 'ELLIPSE';

  var process = exports.process = function process(tuples) {
    return tuples.reduce(function (entity, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 10:
          entity.x = value;
          break;
        case 11:
          entity.majorX = value;
          break;
        case 20:
          entity.y = value;
          break;
        case 21:
          entity.majorY = value;
          break;
        case 30:
          entity.z = value;
          break;
        case 31:
          entity.majorZ = value;
          break;
        case 40:
          entity.axisRatio = value;
          break;
        case 41:
          entity.startAngle = value;
          break;
        case 42:
          entity.endAngle = value;
          break;
        default:
          Object.assign(entity, (0, _common2.default)(type, value));
          break;
      }
      return entity;
    }, {
      type: TYPE, startAngle: 0, endAngle: Math.PI * 2
    });
  };

  exports.default = { TYPE: TYPE, process: process };
  },{"./common":10}],12:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.process = exports.TYPE = undefined;

  var _common = require('./common');

  var _common2 = _interopRequireDefault(_common);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var TYPE = exports.TYPE = 'INSERT';

  var process = exports.process = function process(tuples) {
    return tuples.reduce(function (entity, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 2:
          entity.block = value;
          break;
        case 10:
          entity.x = value;
          break;
        case 20:
          entity.y = value;
          break;
        case 30:
          entity.z = value;
          break;
        case 41:
          entity.xscale = value;
          break;
        case 42:
          entity.yscale = value;
          break;
        case 43:
          entity.zscale = value;
          break;
        case 44:
          entity.columnSpacing = value;
          break;
        case 45:
          entity.rowSpacing = value;
          break;
        case 50:
          entity.rotation = value;
          break;
        case 70:
          entity.columnCount = value;
          break;
        case 71:
          entity.rowCount = value;
          break;
        case 210:
          entity.xExtrusion = value;
          break;
        case 220:
          entity.yExtrusion = value;
          break;
        case 230:
          entity.zExtrusion = value;
          break;
        default:
          Object.assign(entity, (0, _common2.default)(type, value));
          break;
      }
      return entity;
    }, {
      type: TYPE
    });
  };

  exports.default = { TYPE: TYPE, process: process };
  },{"./common":10}],13:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.process = exports.TYPE = undefined;

  var _common = require('./common');

  var _common2 = _interopRequireDefault(_common);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var TYPE = exports.TYPE = 'LINE';

  var process = exports.process = function process(tuples) {
    return tuples.reduce(function (entity, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 10:
          entity.start.x = value;
          break;
        case 20:
          entity.start.y = value;
          break;
        case 30:
          entity.start.z = value;
          break;
        case 39:
          entity.thickness = value;
          break;
        case 11:
          entity.end.x = value;
          break;
        case 21:
          entity.end.y = value;
          break;
        case 31:
          entity.end.z = value;
          break;
        default:
          Object.assign(entity, (0, _common2.default)(type, value));
          break;
      }
      return entity;
    }, {
      type: TYPE,
      start: {},
      end: {}
    });
  };

  exports.default = { TYPE: TYPE, process: process };
  },{"./common":10}],14:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.process = exports.TYPE = undefined;

  var _common = require('./common');

  var _common2 = _interopRequireDefault(_common);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var TYPE = exports.TYPE = 'LWPOLYLINE';

  var process = exports.process = function process(tuples) {
    var vertex = void 0;
    return tuples.reduce(function (entity, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 70:
          entity.closed = (value & 1) === 1;
          break;
        case 10:
          vertex = {
            x: value,
            y: 0
          };
          entity.vertices.push(vertex);
          break;
        case 20:
          vertex.y = value;
          break;
        case 39:
          entity.thickness = value;
          break;
        case 42:
          // Bulge (multiple entries; one entry for each vertex)  (optional; default = 0).
          vertex.bulge = value;
          break;
        default:
          Object.assign(entity, (0, _common2.default)(type, value));
          break;
      }
      return entity;
    }, {
      type: TYPE,
      vertices: []
    });
  };

  exports.default = { TYPE: TYPE, process: process };
  },{"./common":10}],15:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.process = exports.TYPE = undefined;

  var _common = require('./common');

  var _common2 = _interopRequireDefault(_common);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var TYPE = exports.TYPE = 'MTEXT';

  const commonCodes = { 10: 'x', 20: 'y', 40: 'height' };
  const singleLine = {
    ...commonCodes, 11: 'alignX', 21: 'alignY', 41: 'widthFactor',
    50: 'rotation', 71: 'generation', 72: 'horizontal'
  };
  const multiline = {
    ...commonCodes, 11: 'axisX', 21: 'axisY', 44: 'spacing',
    71: 'attachment', 72: 'direction', 75: 'columns'
  };
  var process = exports.process = function process(tuples, type = TYPE) {
    const codes = type === TYPE ? multiline : singleLine;
    const attribute = type === 'ATTRIB' || type === 'ATTDEF';
    const entity = { type, string: '' };
    for (const [code, value] of tuples) {
      // Embedded multiline attributes have a second coordinate and formatting record.
      if (code === 101 && attribute) {
        entity.unsupported = true;
        break;
      }
      if (code === 1 || (type === TYPE && code === 3)) entity.string += value;
      else if (attribute && code === 2) entity.tag = value.toUpperCase();
      else if (attribute && code === 70) entity.flags = value;
      else if (code === (attribute ? 74 : 73) && type !== TYPE) entity.vertical = value;
      else if (type === TYPE && code === 50) {
        entity.axisX = Math.cos(value);
        entity.axisY = Math.sin(value);
      } else if (codes[code]) entity[codes[code]] = value;
      else Object.assign(entity, (0, _common2.default)(code, value));
    }
    return entity;
  };

  exports.default = { TYPE: TYPE, process: process };
  },{"./common":10}],16:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.process = exports.TYPE = undefined;

  var _common = require('./common');

  var _common2 = _interopRequireDefault(_common);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var TYPE = exports.TYPE = 'POINT';

  var process = exports.process = function process(tuples) {
    return tuples.reduce(function (entity, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 10:
          entity.x = value;
          break;
        case 20:
          entity.y = value;
          break;
        case 30:
          entity.z = value;
          break;
        case 39:
          entity.thickness = value;
          break;
        default:
          Object.assign(entity, (0, _common2.default)(type, value));
          break;
      }
      return entity;
    }, {
      type: TYPE
    });
  };

  exports.default = { TYPE: TYPE, process: process };
  },{"./common":10}],17:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.process = exports.TYPE = undefined;

  var _common = require('./common');

  var _common2 = _interopRequireDefault(_common);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var TYPE = exports.TYPE = 'POLYLINE';

  var process = exports.process = function process(tuples) {
    return tuples.reduce(function (entity, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 70:
          entity.closed = (value & 1) === 1;
          entity.is3D = !!(value & (8 | 16 | 64));
          break;
        case 39:
          entity.thickness = value;
          break;
        default:
          Object.assign(entity, (0, _common2.default)(type, value));
          break;
      }
      return entity;
    }, {
      type: TYPE,
      vertices: []
    });
  };

  exports.default = { TYPE: TYPE, process: process };
  },{"./common":10}],18:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.process = exports.TYPE = undefined;

  var _common = require('./common');

  var _common2 = _interopRequireDefault(_common);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var TYPE = exports.TYPE = 'SOLID';

  var process = exports.process = function process(tuples) {
    return tuples.reduce(function (entity, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 10:
          entity.corners[0].x = value;
          break;
        case 20:
          entity.corners[0].y = value;
          break;
        case 30:
          entity.corners[0].z = value;
          break;
        case 11:
          entity.corners[1].x = value;
          break;
        case 21:
          entity.corners[1].y = value;
          break;
        case 31:
          entity.corners[1].z = value;
          break;
        case 12:
          entity.corners[2].x = value;
          break;
        case 22:
          entity.corners[2].y = value;
          break;
        case 32:
          entity.corners[2].z = value;
          break;
        case 13:
          entity.corners[3].x = value;
          break;
        case 23:
          entity.corners[3].y = value;
          break;
        case 33:
          entity.corners[3].z = value;
          break;
        case 39:
          entity.thickness = value;
          break;
        default:
          Object.assign(entity, (0, _common2.default)(type, value));
          break;
      }
      return entity;
    }, {
      type: TYPE,
      corners: [{}, {}, {}, {}]
    });
  };

  exports.default = { TYPE: TYPE, process: process };
  },{"./common":10}],19:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.process = exports.TYPE = undefined;

  var _common = require('./common');

  var _common2 = _interopRequireDefault(_common);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var TYPE = exports.TYPE = 'SPLINE';

  var process = exports.process = function process(tuples) {
    var controlPoint = void 0;
    const spline = tuples.reduce(function (entity, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 10:
          controlPoint = {
            x: value,
            y: 0
          };
          entity.controlPoints.push(controlPoint);
          break;
        case 20:
          if (controlPoint) controlPoint.y = value;
          break;
        case 30:
          if (controlPoint) controlPoint.z = value;
          break;
        case 40:
          entity.knots.push(value);
          break;
        case 41:
          (entity.weights ??= []).push(value);
          break;
        case 42:
          entity.knotTolerance = value;
          break;
        case 43:
          entity.controlPointTolerance = value;
          break;
        case 44:
          entity.fitTolerance = value;
          break;
        case 70:
          // Spline flag (bit coded):
          // 1 = Closed spline
          // 2 = Periodic spline
          // 4 = Rational spline
          // 8 = Planar
          // 16 = Linear (planar bit is also set)
          entity.flag = value;
          entity.closed = (value & 1) === 1;
          break;
        case 71:
          entity.degree = value;
          break;
        case 72:
          entity.numberOfKnots = value;
          break;
        case 73:
          entity.numberOfControlPoints = value;
          break;
        case 74:
          entity.numberOfFitPoints = value;
          break;
        default:
          Object.assign(entity, (0, _common2.default)(type, value));
          break;
      }
      return entity;
    }, {
      type: TYPE,
      controlPoints: [],
      knots: []
    });

    // Fit-only records lack the control frame needed by de Boor. Report
    // them through the import warning without discarding other entities.
    const { controlPoints, degree, knots, weights } = spline;
    const n = controlPoints.length;
    if (!Number.isInteger(degree) || degree < 1 || degree > 32 || degree >= n ||
        knots.length !== n + degree + 1 || knots[degree] >= knots[n] ||
        knots.some((k, i) => !Number.isFinite(k) || k < knots[i - 1]) ||
        controlPoints.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y)) ||
        (weights && (weights.length !== n || weights.some(w => !Number.isFinite(w) || w <= 0)))) {
      spline.unsupported = true;
    } else if (weights?.every(w => w === weights[0])) {
      // Constant weights cancel, preserving exact cubic Bézier output.
      delete spline.weights;
    }
    return spline;
  };

  exports.default = { TYPE: TYPE, process: process };
  },{"./common":10}],20:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  var TYPE = exports.TYPE = 'VERTEX';

  var process = exports.process = function process(tuples) {
    return tuples.reduce(function (entity, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 10:
          entity.x = value;
          break;
        case 20:
          entity.y = value;
          break;
        case 30:
          entity.z = value;
          break;
        case 42:
          entity.bulge = value;
          break;
        default:
          break;
      }
      return entity;
    }, {});
  };

  exports.default = { TYPE: TYPE, process: process };
  },{}],21:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  exports.default = function (tuples) {
    var state = void 0;
    var header = {};

    tuples.forEach(function (tuple) {
      var type = tuple[0];
      var value = tuple[1];

      switch (value) {
        case '$EXTMIN':
          header.extMin = {};
          state = 'extMin';
          return;
        case '$EXTMAX':
          header.extMax = {};
          state = 'extMax';
          return;
        case '$INSUNITS':
          state = 'insUnits';
          return;
        case '$LUNITS':
          state = 'LUnits';
          return;
        default:
          if (state === 'extMin') {
            switch (type) {
              case 10:
                header.extMin.x = value;
                break;
              case 20:
                header.extMin.y = value;
                break;
              case 30:
                header.extMin.z = value;
                state = undefined;
                break;
            }
          }
          if (state === 'extMax') {
            switch (type) {
              case 10:
                header.extMax.x = value;
                break;
              case 20:
                header.extMax.y = value;
                break;
              case 30:
                header.extMax.z = value;
                state = undefined;
                break;
            }
          }
          if (state === 'insUnits') {
            switch (type) {
              case 70:
                header.insunits = value;
                state = undefined;
                break;
            }
          }
          if (state === 'LUnits') {
            switch (type) {
              case 70:
                header.lunits = value;
                state = undefined;
                break;
            }
          }
      }
    });

    return header;
  };
  },{}],22:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _logger = require('../util/logger');

  var _logger2 = _interopRequireDefault(_logger);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var layerHandler = function layerHandler(tuples) {
    return tuples.reduce(function (layer, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      // https://www.autodesk.com/techpubs/autocad/acad2000/dxf/layer_dxf_04.htm
      switch (type) {
        case 2:
          layer.name = value;
          break;
        case 6:
          layer.lineTypeName = value;
          break;
        case 62:
          layer.colorNumber = value;
          break;
        case 420:
          layer.trueColor = value;
          break;
        case 70:
          layer.flags = value;
          break;
        case 290:
          layer.plot = parseInt(value) !== 0;
          break;
        case 370:
          layer.lineWeightEnum = value;
          break;
        default:
      }
      return layer;
    }, { type: 'LAYER' });
  };

  var styleHandler = function styleHandler(tuples) {
    return tuples.reduce(function (style, tuple) {
      var type = tuple[0];
      var value = tuple[1];
      switch (type) {
        case 2:
          style.name = value;
          break;
        case 6:
          style.lineTypeName = value;
          break;
        case 40:
          style.fixedTextHeight = value;
          break;
        case 41:
          style.widthFactor = value;
          break;
        case 50:
          style.obliqueAngle = value;
          break;
        case 71:
          style.flags = value;
          break;
        case 42:
          style.lastHeightUsed = value;
          break;
        case 3:
          style.primaryFontFileName = value;
          break;
        case 4:
          style.bigFontFileName = value;
          break;
        default:
      }
      return style;
    }, { type: 'STYLE' });
  };

  var tableHandler = function tableHandler(tuples, tableType, handler) {
    var tableRowsTuples = [];

    var tableRowTuples = void 0;
    tuples.forEach(function (tuple) {
      var type = tuple[0];
      var value = tuple[1];
      if ((type === 0 || type === 2) && value === tableType) {
        tableRowTuples = [];
        tableRowsTuples.push(tableRowTuples);
      } else {
        tableRowTuples.push(tuple);
      }
    });

    return tableRowsTuples.reduce(function (acc, rowTuples) {
      var tableRow = handler(rowTuples);
      if (tableRow.name) {
        acc[tableRow.name] = tableRow;
      } else {
        _logger2.default.warn('table row without name:', tableRow);
      }
      return acc;
    }, {});
  };

  exports.default = function (tuples) {
    var tableGroups = [];
    var tableTuples = void 0;
    tuples.forEach(function (tuple) {
      var value = tuple[1];
      if (tuple[0] === 0 && value === 'TABLE') {
        tableTuples = [];
        tableGroups.push(tableTuples);
      } else if (tuple[0] === 0 && value === 'ENDTAB') {
        tableGroups.push(tableTuples);
      } else {
        tableTuples.push(tuple);
      }
    });

    var stylesTuples = [];
    var layersTuples = [];
    tableGroups.forEach(function (group) {
      if (group[0][1] === 'STYLE') {
        stylesTuples = group;
      } else if (group[0][1] === 'LTYPE') {
        _logger2.default.warn('LTYPE in tables not supported');
      } else if (group[0][1] === 'LAYER') {
        layersTuples = group;
      }
    });

    return {
      layers: tableHandler(layersTuples, 'LAYER', layerHandler),
      styles: tableHandler(stylesTuples, 'STYLE', styleHandler)
    };
  };
  },{"../util/logger":27}],23:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.entityToPolyline = exports.toSVG = exports.groupEntitiesByLayer = exports.denormalise = exports.BoundingBox = exports.colors = exports.config = exports.parseString = undefined;

  var _header = require('./handlers/header');

  var _header2 = _interopRequireDefault(_header);

  var _tables = require('./handlers/tables');

  var _tables2 = _interopRequireDefault(_tables);

  var _blocks = require('./handlers/blocks');

  var _blocks2 = _interopRequireDefault(_blocks);

  var _entities = require('./handlers/entities');

  var _entities2 = _interopRequireDefault(_entities);

  var _config = require('./config');

  var _config2 = _interopRequireDefault(_config);

  var _BoundingBox = require('./BoundingBox');

  var _BoundingBox2 = _interopRequireDefault(_BoundingBox);

  var _denormalise = require('./denormalise');

  var _denormalise2 = _interopRequireDefault(_denormalise);

  var _groupEntitiesByLayer = require('./groupEntitiesByLayer');

  var _groupEntitiesByLayer2 = _interopRequireDefault(_groupEntitiesByLayer);

  var _toSVG = require('./toSVG');

  var _toSVG2 = _interopRequireDefault(_toSVG);

  var _colors = require('./util/colors');

  var _colors2 = _interopRequireDefault(_colors);

  var _entityToPolyline = require('./entityToPolyline');

  var _entityToPolyline2 = _interopRequireDefault(_entityToPolyline);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var toLines = function toLines(string) {
    var lines = string.split(/\r\n|\r|\n/g);
    var contentLines = lines.filter(function (l) {
      return l.trim !== 'EOF';
    });
    return contentLines;
  };

  // Parse the value into the native representation
  var parseValue = function parseValue(type, value) {
    if (type >= 10 && type < 60) {
      return parseFloat(value, 10);
    } else if (type >= 210 && type < 240) {
      return parseFloat(value, 10);
    } else if ((type >= 60 && type < 100) || type === 420) {
      return parseInt(value, 10);
    } else {
      return value;
    }
  };

  // Content lines are alternate lines of type and value
  var convertToTypesAndValues = function convertToTypesAndValues(contentLines) {
    var state = 'type';
    var type = void 0;
    var typesAndValues = [];
    var _iteratorNormalCompletion = true;
    var _didIteratorError = false;
    var _iteratorError = undefined;

    try {
      for (var _iterator = contentLines[Symbol.iterator](), _step; !(_iteratorNormalCompletion = (_step = _iterator.next()).done); _iteratorNormalCompletion = true) {
        var line = _step.value;

        if (state === 'type') {
          type = parseInt(line, 10);
          state = 'value';
        } else {
          typesAndValues.push([type, parseValue(type, line)]);
          state = 'type';
        }
      }
    } catch (err) {
      _didIteratorError = true;
      _iteratorError = err;
    } finally {
      try {
        if (!_iteratorNormalCompletion && _iterator.return) {
          _iterator.return();
        }
      } finally {
        if (_didIteratorError) {
          throw _iteratorError;
        }
      }
    }

    return typesAndValues;
  };

  var separateSections = function separateSections(tuples) {
    var sectionTuples = void 0;
    return tuples.reduce(function (sections, tuple) {
      if (tuple[0] === 0 && tuple[1] === 'SECTION') {
        sectionTuples = [];
      } else if (tuple[0] === 0 && tuple[1] === 'ENDSEC') {
        sections.push(sectionTuples);
        sectionTuples = undefined;
      } else if (sectionTuples !== undefined) {
        sectionTuples.push(tuple);
      }
      return sections;
    }, []);
  };

  // Each section start with the type tuple, then proceeds
  // with the contents of the section
  var reduceSection = function reduceSection(acc, section) {
    var sectionType = section[0][1];
    var contentTuples = section.slice(1);
    switch (sectionType) {
      case 'HEADER':
        acc.header = (0, _header2.default)(contentTuples);
        break;
      case 'TABLES':
        acc.tables = (0, _tables2.default)(contentTuples);
        break;
      case 'BLOCKS':
        acc.blocks = (0, _blocks2.default)(contentTuples);
        break;
      case 'ENTITIES':
        acc.entities = (0, _entities2.default)(contentTuples);
        break;
      default:
    }
    return acc;
  };

  var parseString = exports.parseString = function parseString(string) {
    var lines = toLines(string);
    var tuples = convertToTypesAndValues(lines);
    var sections = separateSections(tuples);
    var result = sections.reduce(reduceSection, {
      // In the event of empty sections
      header: {},
      blocks: [],
      entities: []
    });
    return result;
  };

  exports.config = _config2.default;
  exports.colors = _colors2.default;
  exports.BoundingBox = _BoundingBox2.default;
  exports.denormalise = _denormalise2.default;
  exports.groupEntitiesByLayer = _groupEntitiesByLayer2.default;
  exports.toSVG = _toSVG2.default;
  exports.entityToPolyline = _entityToPolyline2.default;
  },{"./BoundingBox":1,"./config":2,"./denormalise":3,"./entityToPolyline":4,"./groupEntitiesByLayer":5,"./handlers/blocks":6,"./handlers/entities":7,"./handlers/header":21,"./handlers/tables":22,"./toSVG":24,"./util/colors":25}],24:[function(require,module,exports){
  'use strict';
  /****************************
   * This is packed "toSVG" function for replacing the required module
   * *************************************/

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _prettyData = require('pretty-data');

  var _BoundingBox = require('./BoundingBox');

  var _BoundingBox2 = _interopRequireDefault(_BoundingBox);

  var _denormalise = require('./denormalise');

  var _denormalise2 = _interopRequireDefault(_denormalise);

  var _entityToPolyline = require('./entityToPolyline');

  var _entityToPolyline2 = _interopRequireDefault(_entityToPolyline);

  var _colors = require('./util/colors');

  var _colors2 = _interopRequireDefault(_colors);

  var _logger = require('./util/logger');

  var _logger2 = _interopRequireDefault(_logger);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  var polylineToPath = function polylineToPath(rgb, polyline) {
    var color24bit = rgb[2] | rgb[1] << 8 | rgb[0] << 16;
    var prepad = color24bit.toString(16);
    for (var i = 0, il = 6 - prepad.length; i < il; ++i) {
      prepad = '0' + prepad;
    }
    var hex = '#' + prepad;

    // SVG is white by default, so make white lines black
    if (hex === '#ffffff') {
      hex = '#000000';
    }

    var d = polyline.reduce(function (acc, point, i) {
      acc += i === 0 ? 'M' : 'L';
      acc += (Math.round(point[0]*10000)/10000) + ',' + (Math.round(point[1]*10000)/10000);
      return acc;
    }, '');

    return `<path fill="none" stroke="#000000" stroke-width="1px" vector-effect="non-scaling-stroke" d="${d}"/>`;
  };

  const applyTransforms = (points, transforms) => {
    transforms.forEach(function (transform) {
      points = points.map(function (p) {
        // Use a copy to avoid side effects
        var p2 = [p[0], p[1]];
        if (transform.xScale) {
          p2[0] = p2[0] * transform.xScale;
        }
        if (transform.yScale) {
          p2[1] = p2[1] * transform.yScale;
        }
        if (transform.rotation) {
          var angle = transform.rotation / 180 * Math.PI;
          p2 = [p2[0] * Math.cos(angle) - p2[1] * Math.sin(angle), p2[1] * Math.cos(angle) + p2[0] * Math.sin(angle)];
        }
        if (transform.x) {
          p2[0] = p2[0] + transform.x;
        }
        if (transform.y) {
          p2[1] = p2[1] + transform.y;
        }
        return p2;
      });
    });
    return points;
  };

  const cubicBezierFromEllipse = (cx, cy, rx, ry, start, end, axisAngle=0) => {
    const ret = [];
    if (start > end) {
      start -= Math.PI * 2;
    }
    const maxCurveRadius = Math.PI / 4;
    const curveNumbers = Math.ceil(Math.abs(end - start) / maxCurveRadius);
    for (let i = 0; i < curveNumbers; i++) {
      const startRad = start + maxCurveRadius * i;
      const endRad = i === curveNumbers - 1 ? end : (start + maxCurveRadius * (i + 1));
      const phi = endRad - startRad;
      const alpha = 4 * Math.tan(phi / 4) / 3;
      const controlPoints = [[0, 0], [0, 0], [0, 0], [0, 0]];
      const p1n = [rx * Math.cos(startRad), ry * Math.sin(startRad)];
      const p1t = [-rx * Math.sin(startRad), ry * Math.cos(startRad)];
      const p2n = [rx * Math.cos(endRad), ry * Math.sin(endRad)];
      const p2t = [-rx * Math.sin(endRad), ry * Math.cos(endRad)];
      controlPoints[0] = [p1n[0], p1n[1]];
      controlPoints[3] = [p2n[0], p2n[1]];
      controlPoints[1] = [controlPoints[0][0] + alpha * p1t[0], controlPoints[0][1] + alpha * p1t[1]];
      controlPoints[2] = [controlPoints[3][0] - alpha * p2t[0], controlPoints[3][1] - alpha * p2t[1]];
      controlPoints.forEach((p) => {
        const newX = p[0] * Math.cos(axisAngle) - p[1] * Math.sin(axisAngle);
        const newY = p[0] * Math.sin(axisAngle) + p[1] * Math.cos(axisAngle);
        p[0] = newX + cx;
        p[1] = newY + cy;
      });
      ret.push(controlPoints);
    }
    return ret;
  };

  const entitiesToPathSegs = (entities, polylines) => {
    const ret = entities.map((entity, i) => {
      const { type } = entity;
      if (type === 'SPLINE') {
        const {degree, knots, transforms} = entity;
        if (!entity.weights && degree === 3 && knots[1] === knots[2] && knots[2] === knots[3]) {
          const controlPoints = applyTransforms(entity.controlPoints.map(function (p) {
            return [p.x, p.y];
          }), transforms);

          // Convert to bezier
          // refs: An Introduction to B-Spline Curves (Thomas W. Sederberg, 2005); https://pdfs.semanticscholar.org/4ab6/8a5eac3829db3020b1f44f58b939e5ffac47.pdf
          const affineCombination = (p1, p2, t1, t2, tp) => {
            //Basically interpolation
            if (t2 === t1) {
              return p1;
            }
            const w1 = (t2 - tp) / (t2 - t1);
            const w2 = (tp - t1) / (t2 - t1);
            const pp = p1.map((_, i) => w1 * p1[i] + w2 * p2[i]);
            return pp;
          };
          const pathSeg = [];
          // I meant to handle for all degree but current only for degree 3
          //P(a,a,a), P(a,a,b), P(a,b,c), P(b,c,d) for clamped knots
          let polarValues = controlPoints.slice(0, degree + 1);
          for (let i = 0; i < controlPoints.length - degree; i++) {
            const knotsABCD = knots.slice(i + degree, i + 2 * degree + 1);
            const polarABB = affineCombination(polarValues[1], polarValues[2], knotsABCD[0], knotsABCD[2], knotsABCD[1]);
            const polarBBC = affineCombination(polarValues[2], polarValues[3], knotsABCD[0], knotsABCD[3], knotsABCD[1]);
            const polarBBB = affineCombination(polarABB, polarBBC, knotsABCD[0], knotsABCD[2], knotsABCD[1]);
            if (i === 0) {
              pathSeg.push({type: 'M', points: [polarValues[0]]});
            }
            pathSeg.push({type: 'C', points: [polarValues[1], polarABB, polarBBB]});

            polarValues = [polarBBB, polarBBC, polarValues[3], controlPoints[i + entity.degree + 1]];
          }
          return pathSeg;
        } else {
          // console.log(entity, 'can not converted to bezier');
          return polylines[i].map((p, i) => {
            return {type: i === 0 ? 'M': 'L', points: [p]};
          });
        }
      } else if (type === 'CIRCLE' || type === 'ARC') {
        const startAngle = type === 'CIRCLE' ? 0 : entity.startAngle;
        const endAngle = type === 'CIRCLE' ? (Math.PI * 2) : entity.endAngle;
        const {x, y, r, transforms, extrusionZ} = entity;
        let cubicBezierCurves = cubicBezierFromEllipse(x, y, r, r, startAngle, endAngle);
        const _flipY = (extrusionZ === -1);
        cubicBezierCurves = cubicBezierCurves.map((controlPoints) => {
          if (_flipY) {
            controlPoints = controlPoints.map((points) => {
              return [-points[0], points[1]];
            });
          }
          controlPoints = applyTransforms(controlPoints, transforms);
          return controlPoints;
        });
        //Should always > 0 though
        if (cubicBezierCurves.length > 0) {
          const pathSeg = [];
          pathSeg.push({type: 'M', points: [cubicBezierCurves[0][0]]});
          cubicBezierCurves.forEach((curve) => {
            pathSeg.push({type: 'C', points: curve.slice(1)});
          });
          return pathSeg;
        } else {
          return polylines[i].map((p, i) => {
            return {type: i === 0 ? 'M': 'L', points: [p]};
          });
        }
      } else if (type === 'ELLIPSE') {
        const {x, y, startAngle, endAngle, axisRatio, majorX, majorY, extrusionZ, transforms} = entity;
        const rx = Math.sqrt(majorX * majorX + majorY * majorY);
        const ry = axisRatio * rx * (extrusionZ === -1 ? -1 : 1);
        const axisAngle = -Math.atan2(-majorY, majorX);
        let cubicBezierCurves = cubicBezierFromEllipse(x, y, rx, ry, startAngle, endAngle, axisAngle);
        cubicBezierCurves = cubicBezierCurves.map(points => applyTransforms(points, transforms));
        //Should always > 0 though
        if (cubicBezierCurves.length > 0) {
          const pathSeg = [];
          pathSeg.push({type: 'M', points: [cubicBezierCurves[0][0]]});
          cubicBezierCurves.forEach((curve) => {
            pathSeg.push({type: 'C', points: curve.slice(1)});
          });
          return pathSeg;
        } else {
          return polylines[i].map((p, i) => {
            return {type: i === 0 ? 'M': 'L', points: [p]};
          });
        }
      } else {
        return polylines[i].map((p, i) => {
          return {type: i === 0 ? 'M': 'L', points: [p]};
        });
      }
    });
    return ret;
  }

  const reducePathSeg = (pathSeg) => {
    if (!pathSeg) {
      return;
    }

    const reducePoints = (points) => {
      return points.filter((point, i) => {
        if (i === 0) {
          return true;
        }
        try {
          return point[0] !== points[i - 1][0] || point[1] !== points[i - 1][1];
        } catch (err) {
          console.log(err);
          return false;
        }
      });
    }

    let currentPoint = [0, 0];

    for (let i = 0;  i< pathSeg.length; i++) {
      const seg = pathSeg[i];
      const {type, points} = seg;
      if (type === 'M') {
        currentPoint = points[0];
        continue;
      }
      const reducedPoints = reducePoints([currentPoint, ...points]);
      if (reducedPoints.length === 2 && type === 'C') {
        pathSeg[i] = {type: 'L', points: [reducedPoints[1]]};
      } else if (reducedPoints.length === 1) {
        pathSeg[i] = null;
      }
      currentPoint = points[points.length - 1];
    }
    pathSeg = pathSeg.filter((seg) => seg);
    return pathSeg;
  }

  const getFirstPointAndLastPoints = (pathSeg) => {
    const firstPoint = pathSeg[0].points[0];
    const segLen = pathSeg.length;
    const lastPoint = pathSeg[segLen - 1].points[pathSeg[segLen - 1].points.length - 1];
    return {firstPoint, lastPoint};
  };

  const connectPathSegs = (pathSegs, entities, scale) => {
    // Compare in output units so changing DXF units cannot close a real gap.
    const tolerance = 1e-7 / Math.abs(scale);
    const touches = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < tolerance;
    for (let i = 0; i < pathSegs.length - 1; i++) {
      let { firstPoint, lastPoint } = getFirstPointAndLastPoints(pathSegs[i]);
      let before, after;
      while (i + 1 < pathSegs.length && entities[i].layer === entities[i + 1].layer) {
        if (firstPoint[0] === lastPoint[0] && firstPoint[1] === lastPoint[1]) break;
        const next = pathSegs[i + 1];
        const ends = getFirstPointAndLastPoints(next);
        const append = touches(lastPoint, ends.firstPoint);
        if (!append && !touches(firstPoint, ends.lastPoint)) break;

        // Keep adjacent runs in two stacks. Repeatedly copying the whole
        // path for each joined line is quadratic on detailed CAD drawings.
        before ??= [];
        after ??= [pathSegs[i]];
        if (append) {
          after.push(next);
          lastPoint = ends.lastPoint;
        } else {
          before.push(next);
          firstPoint = ends.firstPoint;
        }
        pathSegs[i++] = [];
      }
      if (after) {
        const joined = [];
        const add = part => {
          // Only the first part needs its initial move command.
          for (let j = joined.length ? 1 : 0; j < part.length; j++) joined.push(part[j]);
        };
        for (let j = before.length - 1; j >= 0; j--) add(before[j]);
        for (const part of after) add(part);
        pathSegs[i] = joined;
      }
    }
    return pathSegs;
  };

  const pathSegToPath = (pathSeg) => {
    let d = '';
    pathSeg.forEach((seg) => {
      d += seg.type;
      seg.points.forEach((p) => {
        d += `${Math.round(p[0] * 10000)/10000},${Math.round(p[1] * 10000)/10000} `;
      });
    });
    const {firstPoint, lastPoint} = getFirstPointAndLastPoints(pathSeg);
    if (
      (Math.round(firstPoint[0] * 10000) / 10000) === (Math.round(lastPoint[0] * 10000) / 10000) &&
      (Math.round(firstPoint[1] * 10000) / 10000) === (Math.round(lastPoint[1] * 10000) / 10000)
      ) {
      d += 'z';
    }

    return `<path fill="none" stroke="#000000" stroke-width="1px" vector-effect="non-scaling-stroke" d="${d}"/>`;
  };

  const escapeXml = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function plainText({ type, string }) {
    // Consume escapes once so a literal backslash cannot start another formatting command.
    const decoded = string.replace(/\\U\+([\da-fA-F]{4})|%%([dDcCpPuUoO%]|\d{3})|\\([\\{}~P])|\\[LlOoKk]|\\[ACcFfHQTWpa][^;\\]*;|[{}]/g,
      (token, unicode, symbol, escaped) => {
        if (unicode) return String.fromCharCode(parseInt(unicode, 16));
        if (symbol) {
          if (symbol.length === 3) return String.fromCharCode(Number(symbol));
          return { d: '°', c: 'Ø', p: '±', '%': '%' }[symbol.toLowerCase()] ?? '';
        }
        if (type !== 'MTEXT') return token;
        if (escaped === 'P') return '\n';
        if (escaped === '~') return '\u00a0';
        return escaped ?? '';
      });
    return decoded.replace(/[\x00-\x09\x0b-\x1f\ufffe\uffff]/g, '');
  }

  // Measure at a fixed size so a change of drawing unit scales both bounds and glyphs equally.
  let context;
  function textWidth(line, height) {
    if (typeof CanvasRenderingContext2D !== 'undefined') {
      context ??= document.createElement('canvas').getContext('2d');
      if (context) {
        context.font = '100px sans-serif';
        return context.measureText(line).width * height / 100;
      }
    }
    return Array.from(line).reduce((sum, c) => sum + (c.charCodeAt(0) < 256 ? 0.6 : 1), 0) * height;
  }

  function layoutText(entity, scale) {
    const { type, height, attachment = 1, horizontal = 0, vertical = 0, spacing = 1, widthFactor = 1 } = entity;
    const multi = type === 'MTEXT';
    const aligned = horizontal || vertical;
    const x = aligned ? entity.alignX : entity.x;
    const y = aligned ? entity.alignY : entity.y;
    const field = entity.string.indexOf('%<');
    // Report unsupported writing modes so users can check the drawing.
    if (![x, y, height, spacing, widthFactor, attachment, horizontal, vertical].every(Number.isFinite) ||
        height <= 0 || spacing <= 0 || widthFactor <= 0 || entity.extrusionX || entity.extrusionY ||
        entity.columns || entity.direction === 3 || (field >= 0 && entity.string.includes('>%', field + 2)) ||
        horizontal < 0 || horizontal > 2 || vertical < 0 || vertical > 3 ||
        attachment < 1 || attachment > 9) return null;
    const text = plainText(entity);
    if (!text.trim()) return null;

    const rows = text.split('\n');
    const gap = height * 5 / 3 * spacing;
    const blockHeight = height + gap * (rows.length - 1);
    const align = multi ? ((attachment - 1) % 3) / 2 : horizontal / 2;
    const top = multi ? -Math.floor((attachment - 1) / 3) * blockHeight / 2 : [ -height, -height, -height / 2, 0 ][vertical];
    const angle = multi ? Math.atan2(entity.axisY ?? 0, entity.axisX ?? 1) : (entity.rotation ?? 0) * Math.PI / 180;
    const sign = entity.extrusionZ === -1 ? -1 : 1;
    const sx = widthFactor * (entity.generation & 2 ? -1 : 1);
    const sy = entity.generation & 4 ? -1 : 1;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // Map SVG's right/down axes to the drawing, including the complete block transform chain.
    const [origin, right, down] = applyTransforms([
      [sign * x, y], [sign * (x + cos * sx), y + sin * sx], [sign * (x + sin * sy), y - cos * sy]
    ], entity.transforms);
    const a = right[0] - origin[0], b = origin[1] - right[1];
    const c = down[0] - origin[0], d = origin[1] - down[1];
    const bounds = new _BoundingBox2.default();
    const spans = rows.map((line, i) => {
      const width = textWidth(line, height);
      const left = -align * width;
      const baseline = top + i * gap + height;
      for (const u of [left, left + width]) {
        for (const v of [baseline - height, baseline]) {
          bounds.expandByPoint((origin[0] + a * u + c * v) * scale, (origin[1] - b * u - d * v) * scale);
        }
      }
      return '<tspan x="' + left * scale + '" y="' + baseline * scale + '">' + escapeXml(line) + '</tspan>';
    });
    if (![bounds.width, bounds.height, height * scale].every(Number.isFinite)) return null;
    return {
      entity, bounds,
      render(bbox) {
        const matrix = [a, b, c, d, origin[0] * scale - bbox.minX, bbox.maxY - origin[1] * scale];
        return '<text fill="#000000" stroke="none" xml:space="preserve" font-family="sans-serif" font-size="' +
          height * scale + '" transform="matrix(' + matrix.join(' ') + ')">' + spans.join('') + '</text>';
      }
    };
  }

  exports.default = function (parsed, scale = 1, includeText = true) {
    const skippedCounts = Object.create(null);
    const excludedCounts = Object.create(null);
    const skip = type => { skippedCounts[type] = (skippedCounts[type] ?? 0) + 1; };
    const exclude = type => { excludedCounts[type] = (excludedCounts[type] ?? 0) + 1; };
    const labels = [];
    // Integer-like names sort ahead of other keys on an object. Capture the
    // drawing order here, before separating labels from geometry.
    const layerOrder = new Set();
    var entities = (0, _denormalise2.default)(parsed, skip, exclude).filter(entity => {
      if (entity.string === undefined || includeText) layerOrder.add(entity.layer);
      if (entity.string === undefined) return true;
      const label = layoutText(entity, scale);
      if (!label) skip(entity.type);
      else labels.push(label);
      return false;
    });
    var polylines = entities.map(function (e) {
      return (0, _entityToPolyline2.default)(e);
    });

    let pathSegs = entitiesToPathSegs(entities, polylines).map(reducePathSeg);
    var bbox = new _BoundingBox2.default();
    polylines.forEach(function (polyline, i) {
      // A coincident line reduces to a lone move. It has no painted
      // geometry and must not change the preview or create an empty layer.
      if (!(pathSegs[i]?.length > 1)) return;
      polyline.forEach(function (point) {
        bbox.expandByPoint(point[0] * scale, point[1] * scale);
      });
    });
    const geometry = { width: bbox.width, height: bbox.height };
    if (includeText) {
      for (const label of labels) bbox.expandByBox(label.bounds);
    }
    var outputLayers = Object.create(null);
    function getLayerColor(entity) {
      const color = entity.trueColor;
      if (Number.isInteger(color) && color >= 0 && color <= 0xffffff) {
        return [color >> 16, (color >> 8) & 255, color & 255];
      }
      const colorNumber = entity.colorNumber ?? 0;
      var rgb = _colors2.default[colorNumber];
      if (rgb === undefined) {
        _logger2.default.warn('Color index', colorNumber, 'invalid, defaulting to black');
        rgb = [0, 0, 0];
      }
      return rgb;
    }

    entities = entities.filter((entity, i) => {
      if (!pathSegs[i]?.length) skip(entity.type);
      return pathSegs[i]?.length > 1;
    });
    pathSegs = pathSegs.filter(ps => ps?.length > 1);
    pathSegs = connectPathSegs(pathSegs, entities, scale);
    entities = entities.filter((_, i) => pathSegs[i].length > 0);
    pathSegs = pathSegs.filter((ps) => ps.length > 0);

    pathSegs.forEach((pathSeg, i) => {
      let entity = entities[i];
      pathSeg.forEach((seg) => {
        seg.points = seg.points.map((p) => [p[0] * scale - bbox.minX, bbox.maxY - p[1] * scale]);
      });
      append(entity, pathSegToPath(pathSeg));
    });
    function append(entity, fragment) {
      const layer = outputLayers[entity.layer] ??= { entity, paths: [] };
      layer.paths.push(fragment);
    }
    if (includeText) {
      for (const label of labels) append(label.entity, label.render(bbox));
    }

    let groupContents = [];
    const layerNames = [];
    for (const i of layerOrder) {
      if (!outputLayers[i]) continue;
      layerNames.push(i);
      let layer = outputLayers[i];
      let rgbCode = '#' + getLayerColor(layer.entity).map(x => x.toString(16).padStart(2,'0')).join('').toUpperCase();
      if (rgbCode == '#FFFFFF') {
        rgbCode = '#000000';
      }
      let layerContent = `<g data-wireframe="1" data-repeat="1" data-strength="20" data-speed="20" data-color="${rgbCode}" class="layer"><title>${escapeXml(i)}</title><g>${layer.paths.join('')}</g></g>`;
      groupContents.push(layerContent);
      layer.rgbCode = rgbCode;
    }
    var svgString = '<?xml version="1.0"?>';
    svgString += '<svg xmlns="http://www.w3.org/2000/svg"';
    svgString += ' xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1"';
    svgString += ' preserveAspectRatio="xMinYMin meet"';
    svgString += ' viewBox="' + -1 + ' ' + -1 + ' ' + (bbox.width + 1) + ' ' + (bbox.height + 1) + '"';
    svgString += ' width="' + (bbox.width + 2) + '" height="' + (bbox.height + 2) + '">' + groupContents.join('') + '</svg>';
    return {
      svg: _prettyData.pd.xml(svgString), outputLayers, layerNames, bbox, geometry, textCount: labels.length,
      skipped: Object.keys(skippedCounts), skippedCounts, excludedCounts
    };
  };
  },{"./BoundingBox":1,"./denormalise":3,"./entityToPolyline":4,"./util/colors":25,"./util/logger":27,"pretty-data":41}],25:[function(require,module,exports){
  "use strict";

  module.exports = [[0, 0, 0], [255, 0, 0], [255, 255, 0], [0, 255, 0], [0, 255, 255], [0, 0, 255], [255, 0, 255], [255, 255, 255], [65, 65, 65], [128, 128, 128], [255, 0, 0], [255, 170, 170], [189, 0, 0], [189, 126, 126], [129, 0, 0], [129, 86, 86], [104, 0, 0], [104, 69, 69], [79, 0, 0], [79, 53, 53], [255, 63, 0], [255, 191, 170], [189, 46, 0], [189, 141, 126], [129, 31, 0], [129, 96, 86], [104, 25, 0], [104, 78, 69], [79, 19, 0], [79, 59, 53], [255, 127, 0], [255, 212, 170], [189, 94, 0], [189, 157, 126], [129, 64, 0], [129, 107, 86], [104, 52, 0], [104, 86, 69], [79, 39, 0], [79, 66, 53], [255, 191, 0], [255, 234, 170], [189, 141, 0], [189, 173, 126], [129, 96, 0], [129, 118, 86], [104, 78, 0], [104, 95, 69], [79, 59, 0], [79, 73, 53], [255, 255, 0], [255, 255, 170], [189, 189, 0], [189, 189, 126], [129, 129, 0], [129, 129, 86], [104, 104, 0], [104, 104, 69], [79, 79, 0], [79, 79, 53], [191, 255, 0], [234, 255, 170], [141, 189, 0], [173, 189, 126], [96, 129, 0], [118, 129, 86], [78, 104, 0], [95, 104, 69], [59, 79, 0], [73, 79, 53], [127, 255, 0], [212, 255, 170], [94, 189, 0], [157, 189, 126], [64, 129, 0], [107, 129, 86], [52, 104, 0], [86, 104, 69], [39, 79, 0], [66, 79, 53], [63, 255, 0], [191, 255, 170], [46, 189, 0], [141, 189, 126], [31, 129, 0], [96, 129, 86], [25, 104, 0], [78, 104, 69], [19, 79, 0], [59, 79, 53], [0, 255, 0], [170, 255, 170], [0, 189, 0], [126, 189, 126], [0, 129, 0], [86, 129, 86], [0, 104, 0], [69, 104, 69], [0, 79, 0], [53, 79, 53], [0, 255, 63], [170, 255, 191], [0, 189, 46], [126, 189, 141], [0, 129, 31], [86, 129, 96], [0, 104, 25], [69, 104, 78], [0, 79, 19], [53, 79, 59], [0, 255, 127], [170, 255, 212], [0, 189, 94], [126, 189, 157], [0, 129, 64], [86, 129, 107], [0, 104, 52], [69, 104, 86], [0, 79, 39], [53, 79, 66], [0, 255, 191], [170, 255, 234], [0, 189, 141], [126, 189, 173], [0, 129, 96], [86, 129, 118], [0, 104, 78], [69, 104, 95], [0, 79, 59], [53, 79, 73], [0, 255, 255], [170, 255, 255], [0, 189, 189], [126, 189, 189], [0, 129, 129], [86, 129, 129], [0, 104, 104], [69, 104, 104], [0, 79, 79], [53, 79, 79], [0, 191, 255], [170, 234, 255], [0, 141, 189], [126, 173, 189], [0, 96, 129], [86, 118, 129], [0, 78, 104], [69, 95, 104], [0, 59, 79], [53, 73, 79], [0, 127, 255], [170, 212, 255], [0, 94, 189], [126, 157, 189], [0, 64, 129], [86, 107, 129], [0, 52, 104], [69, 86, 104], [0, 39, 79], [53, 66, 79], [0, 63, 255], [170, 191, 255], [0, 46, 189], [126, 141, 189], [0, 31, 129], [86, 96, 129], [0, 25, 104], [69, 78, 104], [0, 19, 79], [53, 59, 79], [0, 0, 255], [170, 170, 255], [0, 0, 189], [126, 126, 189], [0, 0, 129], [86, 86, 129], [0, 0, 104], [69, 69, 104], [0, 0, 79], [53, 53, 79], [63, 0, 255], [191, 170, 255], [46, 0, 189], [141, 126, 189], [31, 0, 129], [96, 86, 129], [25, 0, 104], [78, 69, 104], [19, 0, 79], [59, 53, 79], [127, 0, 255], [212, 170, 255], [94, 0, 189], [157, 126, 189], [64, 0, 129], [107, 86, 129], [52, 0, 104], [86, 69, 104], [39, 0, 79], [66, 53, 79], [191, 0, 255], [234, 170, 255], [141, 0, 189], [173, 126, 189], [96, 0, 129], [118, 86, 129], [78, 0, 104], [95, 69, 104], [59, 0, 79], [73, 53, 79], [255, 0, 255], [255, 170, 255], [189, 0, 189], [189, 126, 189], [129, 0, 129], [129, 86, 129], [104, 0, 104], [104, 69, 104], [79, 0, 79], [79, 53, 79], [255, 0, 191], [255, 170, 234], [189, 0, 141], [189, 126, 173], [129, 0, 96], [129, 86, 118], [104, 0, 78], [104, 69, 95], [79, 0, 59], [79, 53, 73], [255, 0, 127], [255, 170, 212], [189, 0, 94], [189, 126, 157], [129, 0, 64], [129, 86, 107], [104, 0, 52], [104, 69, 86], [79, 0, 39], [79, 53, 66], [255, 0, 63], [255, 170, 191], [189, 0, 46], [189, 126, 141], [129, 0, 31], [129, 86, 96], [104, 0, 25], [104, 69, 78], [79, 0, 19], [79, 53, 59], [51, 51, 51], [80, 80, 80], [105, 105, 105], [130, 130, 130], [190, 190, 190], [255, 255, 255]];
  },{}],26:[function(require,module,exports){
  'use strict';

  var _vecks = require('vecks');

  /**
   * Create the arcs point for a LWPOLYLINE. The start and end are excluded
   *
   * See diagram.png in this directory for description of points and angles used.
   */
  module.exports = function (from, to, bulge, resolution) {
    // Resolution in degrees
    if (!resolution) {
      resolution = 5;
    }

    // A shallow arc may fall between two consecutive sampling angles.
    // Its signed sagitta gives the midpoint without constructing a huge radius.
    if (Math.abs(4 * Math.atan(bulge)) <= resolution * Math.PI / 180) {
      const dx = to[0] - from[0];
      const dy = to[1] - from[1];
      return [[from[0] + (dx + bulge * dy) / 2, from[1] + (dy - bulge * dx) / 2]];
    }

    // If the bulge is < 0, the arc goes clockwise. So we simply
    // reverse a and b and invert sign
    // Bulge = tan(theta/4)
    var theta = void 0;
    var a = void 0;
    var b = void 0;

    if (bulge < 0) {
      theta = Math.atan(-bulge) * 4;
      a = new _vecks.V2(from[0], from[1]);
      b = new _vecks.V2(to[0], to[1]);
    } else {
      // Default is counter-clockwise
      theta = Math.atan(bulge) * 4;
      a = new _vecks.V2(to[0], to[1]);
      b = new _vecks.V2(from[0], from[1]);
    }

    var ab = b.sub(a);
    var lengthAB = ab.length();
    var c = a.add(ab.multiply(0.5));

    // Distance from center of arc to line between form and to points
    var lengthCD = Math.abs(lengthAB / 2 / Math.tan(theta / 2));
    var normAB = ab.norm();

    var d = void 0;
    if (theta < Math.PI) {
      var normDC = new _vecks.V2(normAB.x * Math.cos(Math.PI / 2) - normAB.y * Math.sin(Math.PI / 2), normAB.y * Math.cos(Math.PI / 2) + normAB.x * Math.sin(Math.PI / 2));
      // D is the center of the arc
      d = c.add(normDC.multiply(-lengthCD));
    } else {
      var normCD = new _vecks.V2(normAB.x * Math.cos(Math.PI / 2) - normAB.y * Math.sin(Math.PI / 2), normAB.y * Math.cos(Math.PI / 2) + normAB.x * Math.sin(Math.PI / 2));
      // D is the center of the arc
      d = c.add(normCD.multiply(lengthCD));
    }

    // Add points between start start and eng angle relative
    // to the center point
    var startAngle = Math.atan2(b.y - d.y, b.x - d.x) / Math.PI * 180;
    var endAngle = Math.atan2(a.y - d.y, a.x - d.x) / Math.PI * 180;
    if (endAngle < startAngle) {
      endAngle += 360;
    }
    var r = b.sub(d).length();

    var startInter = Math.floor(startAngle / resolution) * resolution + resolution;
    var endInter = Math.ceil(endAngle / resolution) * resolution - resolution;

    var points = [];
    for (var i = startInter; i <= endInter; i += resolution) {
      points.push(d.add(new _vecks.V2(Math.cos(i / 180 * Math.PI) * r, Math.sin(i / 180 * Math.PI) * r)));
    }
    // Maintain the right ordering to join the from and to points
    if (bulge < 0) {
      points.reverse();
    }
    return points.map(function (p) {
      return [p.x, p.y];
    });
  };
  },{"vecks":50}],27:[function(require,module,exports){
  'use strict';

  var config = require('../config');

  function info() {
    if (config.verbose) {
      console.info.apply(undefined, arguments);
    }
  }

  function warn() {
    if (config.verbose) {
      console.warn.apply(undefined, arguments);
    }
  }

  function error() {
    console.error.apply(undefined, arguments);
  }

  module.exports.config = config;
  module.exports.info = info;
  module.exports.warn = warn;
  module.exports.error = error;
  },{"../config":2}],28:[function(require,module,exports){


  // Evaluate only the active knot span. Each sample needs order control
  // points, even in a spline with thousands of vertices.
  function interpolate(t, order, points, knots, weights) {
    const degree = order - 1;
    const n = points.length;
    const u = (1 - t) * knots[degree] + t * knots[n];
    let span = degree;
    let end = n;
    while (end - span > 1) {
      const mid = Math.floor((span + end) / 2);
      if (knots[mid] <= u) span = mid;
      else end = mid;
    }

    // Rational de Boor interpolation in homogeneous coordinates.
    const start = span - degree;
    const v = [];
    for (let j = 0; j < order; j++) {
      const i = start + j;
      const w = weights?.[i] ?? 1;
      v.push([points[i].x * w, points[i].y * w, w]);
    }
    for (let level = 1; level <= degree; level++) {
      for (let j = degree; j >= level; j--) {
        const i = start + j;
        const width = knots[i + order - level] - knots[i];
        const a = width === 0 ? 0 : (u - knots[i]) / width;
        for (let k = 0; k < 3; k++) v[j][k] = (1 - a) * v[j - 1][k] + a * v[j][k];
      }
    }
    const [x, y, w] = v[degree];
    return [x / w, y / w];
  }

  module.exports = interpolate;

  },{}],29:[function(require,module,exports){
  /**
   * lodash 3.0.0 (Custom Build) <https://lodash.com/>
   * Build: `lodash modern modularize exports="npm" -o ./`
   * Copyright 2012-2015 The Dojo Foundation <http://dojofoundation.org/>
   * Based on Underscore.js 1.7.0 <http://underscorejs.org/LICENSE>
   * Copyright 2009-2015 Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   * Available under MIT license <https://lodash.com/license>
   */

  /**
   * Copies the values of `source` to `array`.
   *
   * @private
   * @param {Array} source The array to copy values from.
   * @param {Array} [array=[]] The array to copy values to.
   * @returns {Array} Returns `array`.
   */
  function arrayCopy(source, array) {
    var index = -1,
        length = source.length;

    array || (array = Array(length));
    while (++index < length) {
      array[index] = source[index];
    }
    return array;
  }

  module.exports = arrayCopy;

  },{}],30:[function(require,module,exports){
  /**
   * lodash 3.0.0 (Custom Build) <https://lodash.com/>
   * Build: `lodash modern modularize exports="npm" -o ./`
   * Copyright 2012-2015 The Dojo Foundation <http://dojofoundation.org/>
   * Based on Underscore.js 1.7.0 <http://underscorejs.org/LICENSE>
   * Copyright 2009-2015 Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   * Available under MIT license <https://lodash.com/license>
   */

  /**
   * A specialized version of `_.forEach` for arrays without support for callback
   * shorthands or `this` binding.
   *
   * @private
   * @param {Array} array The array to iterate over.
   * @param {Function} iteratee The function invoked per iteration.
   * @returns {Array} Returns `array`.
   */
  function arrayEach(array, iteratee) {
    var index = -1,
        length = array.length;

    while (++index < length) {
      if (iteratee(array[index], index, array) === false) {
        break;
      }
    }
    return array;
  }

  module.exports = arrayEach;

  },{}],31:[function(require,module,exports){
  /**
   * lodash 3.2.0 (Custom Build) <https://lodash.com/>
   * Build: `lodash modern modularize exports="npm" -o ./`
   * Copyright 2012-2015 The Dojo Foundation <http://dojofoundation.org/>
   * Based on Underscore.js 1.8.3 <http://underscorejs.org/LICENSE>
   * Copyright 2009-2015 Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   * Available under MIT license <https://lodash.com/license>
   */
  var baseCopy = require('lodash._basecopy'),
      keys = require('lodash.keys');

  /**
   * The base implementation of `_.assign` without support for argument juggling,
   * multiple sources, and `customizer` functions.
   *
   * @private
   * @param {Object} object The destination object.
   * @param {Object} source The source object.
   * @returns {Object} Returns `object`.
   */
  function baseAssign(object, source) {
    return source == null
      ? object
      : baseCopy(source, keys(source), object);
  }

  module.exports = baseAssign;

  },{"lodash._basecopy":33,"lodash.keys":40}],32:[function(require,module,exports){
  (function (global){
  /**
   * lodash 3.3.0 (Custom Build) <https://lodash.com/>
   * Build: `lodash modern modularize exports="npm" -o ./`
   * Copyright 2012-2015 The Dojo Foundation <http://dojofoundation.org/>
   * Based on Underscore.js 1.8.3 <http://underscorejs.org/LICENSE>
   * Copyright 2009-2015 Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   * Available under MIT license <https://lodash.com/license>
   */
  var arrayCopy = require('lodash._arraycopy'),
      arrayEach = require('lodash._arrayeach'),
      baseAssign = require('lodash._baseassign'),
      baseFor = require('lodash._basefor'),
      isArray = require('lodash.isarray'),
      keys = require('lodash.keys');

  /** `Object#toString` result references. */
  var argsTag = '[object Arguments]',
      arrayTag = '[object Array]',
      boolTag = '[object Boolean]',
      dateTag = '[object Date]',
      errorTag = '[object Error]',
      funcTag = '[object Function]',
      mapTag = '[object Map]',
      numberTag = '[object Number]',
      objectTag = '[object Object]',
      regexpTag = '[object RegExp]',
      setTag = '[object Set]',
      stringTag = '[object String]',
      weakMapTag = '[object WeakMap]';

  var arrayBufferTag = '[object ArrayBuffer]',
      float32Tag = '[object Float32Array]',
      float64Tag = '[object Float64Array]',
      int8Tag = '[object Int8Array]',
      int16Tag = '[object Int16Array]',
      int32Tag = '[object Int32Array]',
      uint8Tag = '[object Uint8Array]',
      uint8ClampedTag = '[object Uint8ClampedArray]',
      uint16Tag = '[object Uint16Array]',
      uint32Tag = '[object Uint32Array]';

  /** Used to match `RegExp` flags from their coerced string values. */
  var reFlags = /\w*$/;

  /** Used to identify `toStringTag` values supported by `_.clone`. */
  var cloneableTags = {};
  cloneableTags[argsTag] = cloneableTags[arrayTag] =
  cloneableTags[arrayBufferTag] = cloneableTags[boolTag] =
  cloneableTags[dateTag] = cloneableTags[float32Tag] =
  cloneableTags[float64Tag] = cloneableTags[int8Tag] =
  cloneableTags[int16Tag] = cloneableTags[int32Tag] =
  cloneableTags[numberTag] = cloneableTags[objectTag] =
  cloneableTags[regexpTag] = cloneableTags[stringTag] =
  cloneableTags[uint8Tag] = cloneableTags[uint8ClampedTag] =
  cloneableTags[uint16Tag] = cloneableTags[uint32Tag] = true;
  cloneableTags[errorTag] = cloneableTags[funcTag] =
  cloneableTags[mapTag] = cloneableTags[setTag] =
  cloneableTags[weakMapTag] = false;

  /** Used for native method references. */
  var objectProto = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty = objectProto.hasOwnProperty;

  /**
   * Used to resolve the [`toStringTag`](http://ecma-international.org/ecma-262/6.0/#sec-object.prototype.tostring)
   * of values.
   */
  var objToString = objectProto.toString;

  /** Native method references. */
  var ArrayBuffer = global.ArrayBuffer,
      Uint8Array = global.Uint8Array;

  /**
   * The base implementation of `_.clone` without support for argument juggling
   * and `this` binding `customizer` functions.
   *
   * @private
   * @param {*} value The value to clone.
   * @param {boolean} [isDeep] Specify a deep clone.
   * @param {Function} [customizer] The function to customize cloning values.
   * @param {string} [key] The key of `value`.
   * @param {Object} [object] The object `value` belongs to.
   * @param {Array} [stackA=[]] Tracks traversed source objects.
   * @param {Array} [stackB=[]] Associates clones with source counterparts.
   * @returns {*} Returns the cloned value.
   */
  function baseClone(value, isDeep, customizer, key, object, stackA, stackB) {
    var result;
    if (customizer) {
      result = object ? customizer(value, key, object) : customizer(value);
    }
    if (result !== undefined) {
      return result;
    }
    if (!isObject(value)) {
      return value;
    }
    var isArr = isArray(value);
    if (isArr) {
      result = initCloneArray(value);
      if (!isDeep) {
        return arrayCopy(value, result);
      }
    } else {
      var tag = objToString.call(value),
          isFunc = tag == funcTag;

      if (tag == objectTag || tag == argsTag || (isFunc && !object)) {
        result = initCloneObject(isFunc ? {} : value);
        if (!isDeep) {
          return baseAssign(result, value);
        }
      } else {
        return cloneableTags[tag]
          ? initCloneByTag(value, tag, isDeep)
          : (object ? value : {});
      }
    }
    // Check for circular references and return its corresponding clone.
    stackA || (stackA = []);
    stackB || (stackB = []);

    var length = stackA.length;
    while (length--) {
      if (stackA[length] == value) {
        return stackB[length];
      }
    }
    // Add the source value to the stack of traversed objects and associate it with its clone.
    stackA.push(value);
    stackB.push(result);

    // Recursively populate clone (susceptible to call stack limits).
    (isArr ? arrayEach : baseForOwn)(value, function(subValue, key) {
      result[key] = baseClone(subValue, isDeep, customizer, key, value, stackA, stackB);
    });
    return result;
  }

  /**
   * The base implementation of `_.forOwn` without support for callback
   * shorthands and `this` binding.
   *
   * @private
   * @param {Object} object The object to iterate over.
   * @param {Function} iteratee The function invoked per iteration.
   * @returns {Object} Returns `object`.
   */
  function baseForOwn(object, iteratee) {
    return baseFor(object, iteratee, keys);
  }

  /**
   * Creates a clone of the given array buffer.
   *
   * @private
   * @param {ArrayBuffer} buffer The array buffer to clone.
   * @returns {ArrayBuffer} Returns the cloned array buffer.
   */
  function bufferClone(buffer) {
    var result = new ArrayBuffer(buffer.byteLength),
        view = new Uint8Array(result);

    view.set(new Uint8Array(buffer));
    return result;
  }

  /**
   * Initializes an array clone.
   *
   * @private
   * @param {Array} array The array to clone.
   * @returns {Array} Returns the initialized clone.
   */
  function initCloneArray(array) {
    var length = array.length,
        result = new array.constructor(length);

    // Add array properties assigned by `RegExp#exec`.
    if (length && typeof array[0] == 'string' && hasOwnProperty.call(array, 'index')) {
      result.index = array.index;
      result.input = array.input;
    }
    return result;
  }

  /**
   * Initializes an object clone.
   *
   * @private
   * @param {Object} object The object to clone.
   * @returns {Object} Returns the initialized clone.
   */
  function initCloneObject(object) {
    var Ctor = object.constructor;
    if (!(typeof Ctor == 'function' && Ctor instanceof Ctor)) {
      Ctor = Object;
    }
    return new Ctor;
  }

  /**
   * Initializes an object clone based on its `toStringTag`.
   *
   * **Note:** This function only supports cloning values with tags of
   * `Boolean`, `Date`, `Error`, `Number`, `RegExp`, or `String`.
   *
   * @private
   * @param {Object} object The object to clone.
   * @param {string} tag The `toStringTag` of the object to clone.
   * @param {boolean} [isDeep] Specify a deep clone.
   * @returns {Object} Returns the initialized clone.
   */
  function initCloneByTag(object, tag, isDeep) {
    var Ctor = object.constructor;
    switch (tag) {
      case arrayBufferTag:
        return bufferClone(object);

      case boolTag:
      case dateTag:
        return new Ctor(+object);

      case float32Tag: case float64Tag:
      case int8Tag: case int16Tag: case int32Tag:
      case uint8Tag: case uint8ClampedTag: case uint16Tag: case uint32Tag:
        var buffer = object.buffer;
        return new Ctor(isDeep ? bufferClone(buffer) : buffer, object.byteOffset, object.length);

      case numberTag:
      case stringTag:
        return new Ctor(object);

      case regexpTag:
        var result = new Ctor(object.source, reFlags.exec(object));
        result.lastIndex = object.lastIndex;
    }
    return result;
  }

  /**
   * Checks if `value` is the [language type](https://es5.github.io/#x8) of `Object`.
   * (e.g. arrays, functions, objects, regexes, `new Number(0)`, and `new String('')`)
   *
   * @static
   * @memberOf _
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an object, else `false`.
   * @example
   *
   * _.isObject({});
   * // => true
   *
   * _.isObject([1, 2, 3]);
   * // => true
   *
   * _.isObject(1);
   * // => false
   */
  function isObject(value) {
    // Avoid a V8 JIT bug in Chrome 19-20.
    // See https://code.google.com/p/v8/issues/detail?id=2291 for more details.
    var type = typeof value;
    return !!value && (type == 'object' || type == 'function');
  }

  module.exports = baseClone;

  }).call(this,typeof global !== "undefined" ? global : typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : {})
  },{"lodash._arraycopy":29,"lodash._arrayeach":30,"lodash._baseassign":31,"lodash._basefor":34,"lodash.isarray":39,"lodash.keys":40}],33:[function(require,module,exports){
  /**
   * lodash 3.0.1 (Custom Build) <https://lodash.com/>
   * Build: `lodash modern modularize exports="npm" -o ./`
   * Copyright 2012-2015 The Dojo Foundation <http://dojofoundation.org/>
   * Based on Underscore.js 1.8.3 <http://underscorejs.org/LICENSE>
   * Copyright 2009-2015 Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   * Available under MIT license <https://lodash.com/license>
   */

  /**
   * Copies properties of `source` to `object`.
   *
   * @private
   * @param {Object} source The object to copy properties from.
   * @param {Array} props The property names to copy.
   * @param {Object} [object={}] The object to copy properties to.
   * @returns {Object} Returns `object`.
   */
  function baseCopy(source, props, object) {
    object || (object = {});

    var index = -1,
        length = props.length;

    while (++index < length) {
      var key = props[index];
      object[key] = source[key];
    }
    return object;
  }

  module.exports = baseCopy;

  },{}],34:[function(require,module,exports){
  /**
   * lodash 3.0.3 (Custom Build) <https://lodash.com/>
   * Build: `lodash modularize exports="npm" -o ./`
   * Copyright 2012-2016 The Dojo Foundation <http://dojofoundation.org/>
   * Based on Underscore.js 1.8.3 <http://underscorejs.org/LICENSE>
   * Copyright 2009-2016 Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   * Available under MIT license <https://lodash.com/license>
   */

  /**
   * The base implementation of `baseForIn` and `baseForOwn` which iterates
   * over `object` properties returned by `keysFunc` invoking `iteratee` for
   * each property. Iteratee functions may exit iteration early by explicitly
   * returning `false`.
   *
   * @private
   * @param {Object} object The object to iterate over.
   * @param {Function} iteratee The function invoked per iteration.
   * @param {Function} keysFunc The function to get the keys of `object`.
   * @returns {Object} Returns `object`.
   */
  var baseFor = createBaseFor();

  /**
   * Creates a base function for methods like `_.forIn`.
   *
   * @private
   * @param {boolean} [fromRight] Specify iterating from right to left.
   * @returns {Function} Returns the new base function.
   */
  function createBaseFor(fromRight) {
    return function(object, iteratee, keysFunc) {
      var index = -1,
          iterable = Object(object),
          props = keysFunc(object),
          length = props.length;

      while (length--) {
        var key = props[fromRight ? length : ++index];
        if (iteratee(iterable[key], key, iterable) === false) {
          break;
        }
      }
      return object;
    };
  }

  module.exports = baseFor;

  },{}],35:[function(require,module,exports){
  /**
   * lodash 3.0.1 (Custom Build) <https://lodash.com/>
   * Build: `lodash modern modularize exports="npm" -o ./`
   * Copyright 2012-2015 The Dojo Foundation <http://dojofoundation.org/>
   * Based on Underscore.js 1.8.3 <http://underscorejs.org/LICENSE>
   * Copyright 2009-2015 Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   * Available under MIT license <https://lodash.com/license>
   */

  /**
   * A specialized version of `baseCallback` which only supports `this` binding
   * and specifying the number of arguments to provide to `func`.
   *
   * @private
   * @param {Function} func The function to bind.
   * @param {*} thisArg The `this` binding of `func`.
   * @param {number} [argCount] The number of arguments to provide to `func`.
   * @returns {Function} Returns the callback.
   */
  function bindCallback(func, thisArg, argCount) {
    if (typeof func != 'function') {
      return identity;
    }
    if (thisArg === undefined) {
      return func;
    }
    switch (argCount) {
      case 1: return function(value) {
        return func.call(thisArg, value);
      };
      case 3: return function(value, index, collection) {
        return func.call(thisArg, value, index, collection);
      };
      case 4: return function(accumulator, value, index, collection) {
        return func.call(thisArg, accumulator, value, index, collection);
      };
      case 5: return function(value, other, key, object, source) {
        return func.call(thisArg, value, other, key, object, source);
      };
    }
    return function() {
      return func.apply(thisArg, arguments);
    };
  }

  /**
   * This method returns the first argument provided to it.
   *
   * @static
   * @memberOf _
   * @category Utility
   * @param {*} value Any value.
   * @returns {*} Returns `value`.
   * @example
   *
   * var object = { 'user': 'fred' };
   *
   * _.identity(object) === object;
   * // => true
   */
  function identity(value) {
    return value;
  }

  module.exports = bindCallback;

  },{}],36:[function(require,module,exports){
  /**
   * lodash 3.9.1 (Custom Build) <https://lodash.com/>
   * Build: `lodash modern modularize exports="npm" -o ./`
   * Copyright 2012-2015 The Dojo Foundation <http://dojofoundation.org/>
   * Based on Underscore.js 1.8.3 <http://underscorejs.org/LICENSE>
   * Copyright 2009-2015 Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   * Available under MIT license <https://lodash.com/license>
   */

  /** `Object#toString` result references. */
  var funcTag = '[object Function]';

  /** Used to detect host constructors (Safari > 5). */
  var reIsHostCtor = /^\[object .+?Constructor\]$/;

  /**
   * Checks if `value` is object-like.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is object-like, else `false`.
   */
  function isObjectLike(value) {
    return !!value && typeof value == 'object';
  }

  /** Used for native method references. */
  var objectProto = Object.prototype;

  /** Used to resolve the decompiled source of functions. */
  var fnToString = Function.prototype.toString;

  /** Used to check objects for own properties. */
  var hasOwnProperty = objectProto.hasOwnProperty;

  /**
   * Used to resolve the [`toStringTag`](http://ecma-international.org/ecma-262/6.0/#sec-object.prototype.tostring)
   * of values.
   */
  var objToString = objectProto.toString;

  /** Used to detect if a method is native. */
  var reIsNative = RegExp('^' +
    fnToString.call(hasOwnProperty).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
    .replace(/hasOwnProperty|(function).*?(?=\\\()| for .+?(?=\\\])/g, '$1.*?') + '$'
  );

  /**
   * Gets the native function at `key` of `object`.
   *
   * @private
   * @param {Object} object The object to query.
   * @param {string} key The key of the method to get.
   * @returns {*} Returns the function if it's native, else `undefined`.
   */
  function getNative(object, key) {
    var value = object == null ? undefined : object[key];
    return isNative(value) ? value : undefined;
  }

  /**
   * Checks if `value` is classified as a `Function` object.
   *
   * @static
   * @memberOf _
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is correctly classified, else `false`.
   * @example
   *
   * _.isFunction(_);
   * // => true
   *
   * _.isFunction(/abc/);
   * // => false
   */
  function isFunction(value) {
    // The use of `Object#toString` avoids issues with the `typeof` operator
    // in older versions of Chrome and Safari which return 'function' for regexes
    // and Safari 8 equivalents which return 'object' for typed array constructors.
    return isObject(value) && objToString.call(value) == funcTag;
  }

  /**
   * Checks if `value` is the [language type](https://es5.github.io/#x8) of `Object`.
   * (e.g. arrays, functions, objects, regexes, `new Number(0)`, and `new String('')`)
   *
   * @static
   * @memberOf _
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an object, else `false`.
   * @example
   *
   * _.isObject({});
   * // => true
   *
   * _.isObject([1, 2, 3]);
   * // => true
   *
   * _.isObject(1);
   * // => false
   */
  function isObject(value) {
    // Avoid a V8 JIT bug in Chrome 19-20.
    // See https://code.google.com/p/v8/issues/detail?id=2291 for more details.
    var type = typeof value;
    return !!value && (type == 'object' || type == 'function');
  }

  /**
   * Checks if `value` is a native function.
   *
   * @static
   * @memberOf _
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a native function, else `false`.
   * @example
   *
   * _.isNative(Array.prototype.push);
   * // => true
   *
   * _.isNative(_);
   * // => false
   */
  function isNative(value) {
    if (value == null) {
      return false;
    }
    if (isFunction(value)) {
      return reIsNative.test(fnToString.call(value));
    }
    return isObjectLike(value) && reIsHostCtor.test(value);
  }

  module.exports = getNative;

  },{}],37:[function(require,module,exports){
  /**
   * lodash 3.0.2 (Custom Build) <https://lodash.com/>
   * Build: `lodash modern modularize exports="npm" -o ./`
   * Copyright 2012-2015 The Dojo Foundation <http://dojofoundation.org/>
   * Based on Underscore.js 1.8.3 <http://underscorejs.org/LICENSE>
   * Copyright 2009-2015 Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   * Available under MIT license <https://lodash.com/license>
   */
  var baseClone = require('lodash._baseclone'),
      bindCallback = require('lodash._bindcallback');

  /**
   * Creates a deep clone of `value`. If `customizer` is provided it's invoked
   * to produce the cloned values. If `customizer` returns `undefined` cloning
   * is handled by the method instead. The `customizer` is bound to `thisArg`
   * and invoked with up to three argument; (value [, index|key, object]).
   *
   * **Note:** This method is loosely based on the
   * [structured clone algorithm](http://www.w3.org/TR/html5/infrastructure.html#internal-structured-cloning-algorithm).
   * The enumerable properties of `arguments` objects and objects created by
   * constructors other than `Object` are cloned to plain `Object` objects. An
   * empty object is returned for uncloneable values such as functions, DOM nodes,
   * Maps, Sets, and WeakMaps.
   *
   * @static
   * @memberOf _
   * @category Lang
   * @param {*} value The value to deep clone.
   * @param {Function} [customizer] The function to customize cloning values.
   * @param {*} [thisArg] The `this` binding of `customizer`.
   * @returns {*} Returns the deep cloned value.
   * @example
   *
   * var users = [
   *   { 'user': 'barney' },
   *   { 'user': 'fred' }
   * ];
   *
   * var deep = _.cloneDeep(users);
   * deep[0] === users[0];
   * // => false
   *
   * // using a customizer callback
   * var el = _.cloneDeep(document.body, function(value) {
   *   if (_.isElement(value)) {
   *     return value.cloneNode(true);
   *   }
   * });
   *
   * el === document.body
   * // => false
   * el.nodeName
   * // => BODY
   * el.childNodes.length;
   * // => 20
   */
  function cloneDeep(value, customizer, thisArg) {
    return typeof customizer == 'function'
      ? baseClone(value, true, bindCallback(customizer, thisArg, 3))
      : baseClone(value, true);
  }

  module.exports = cloneDeep;

  },{"lodash._baseclone":32,"lodash._bindcallback":35}],38:[function(require,module,exports){
  /**
   * lodash (Custom Build) <https://lodash.com/>
   * Build: `lodash modularize exports="npm" -o ./`
   * Copyright jQuery Foundation and other contributors <https://jquery.org/>
   * Released under MIT license <https://lodash.com/license>
   * Based on Underscore.js 1.8.3 <http://underscorejs.org/LICENSE>
   * Copyright Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   */

  /** Used as references for various `Number` constants. */
  var MAX_SAFE_INTEGER = 9007199254740991;

  /** `Object#toString` result references. */
  var argsTag = '[object Arguments]',
      funcTag = '[object Function]',
      genTag = '[object GeneratorFunction]';

  /** Used for built-in method references. */
  var objectProto = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty = objectProto.hasOwnProperty;

  /**
   * Used to resolve the
   * [`toStringTag`](http://ecma-international.org/ecma-262/7.0/#sec-object.prototype.tostring)
   * of values.
   */
  var objectToString = objectProto.toString;

  /** Built-in value references. */
  var propertyIsEnumerable = objectProto.propertyIsEnumerable;

  /**
   * Checks if `value` is likely an `arguments` object.
   *
   * @static
   * @memberOf _
   * @since 0.1.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an `arguments` object,
   *  else `false`.
   * @example
   *
   * _.isArguments(function() { return arguments; }());
   * // => true
   *
   * _.isArguments([1, 2, 3]);
   * // => false
   */
  function isArguments(value) {
    // Safari 8.1 makes `arguments.callee` enumerable in strict mode.
    return isArrayLikeObject(value) && hasOwnProperty.call(value, 'callee') &&
      (!propertyIsEnumerable.call(value, 'callee') || objectToString.call(value) == argsTag);
  }

  /**
   * Checks if `value` is array-like. A value is considered array-like if it's
   * not a function and has a `value.length` that's an integer greater than or
   * equal to `0` and less than or equal to `Number.MAX_SAFE_INTEGER`.
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is array-like, else `false`.
   * @example
   *
   * _.isArrayLike([1, 2, 3]);
   * // => true
   *
   * _.isArrayLike(document.body.children);
   * // => true
   *
   * _.isArrayLike('abc');
   * // => true
   *
   * _.isArrayLike(_.noop);
   * // => false
   */
  function isArrayLike(value) {
    return value != null && isLength(value.length) && !isFunction(value);
  }

  /**
   * This method is like `_.isArrayLike` except that it also checks if `value`
   * is an object.
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an array-like object,
   *  else `false`.
   * @example
   *
   * _.isArrayLikeObject([1, 2, 3]);
   * // => true
   *
   * _.isArrayLikeObject(document.body.children);
   * // => true
   *
   * _.isArrayLikeObject('abc');
   * // => false
   *
   * _.isArrayLikeObject(_.noop);
   * // => false
   */
  function isArrayLikeObject(value) {
    return isObjectLike(value) && isArrayLike(value);
  }

  /**
   * Checks if `value` is classified as a `Function` object.
   *
   * @static
   * @memberOf _
   * @since 0.1.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a function, else `false`.
   * @example
   *
   * _.isFunction(_);
   * // => true
   *
   * _.isFunction(/abc/);
   * // => false
   */
  function isFunction(value) {
    // The use of `Object#toString` avoids issues with the `typeof` operator
    // in Safari 8-9 which returns 'object' for typed array and other constructors.
    var tag = isObject(value) ? objectToString.call(value) : '';
    return tag == funcTag || tag == genTag;
  }

  /**
   * Checks if `value` is a valid array-like length.
   *
   * **Note:** This method is loosely based on
   * [`ToLength`](http://ecma-international.org/ecma-262/7.0/#sec-tolength).
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a valid length, else `false`.
   * @example
   *
   * _.isLength(3);
   * // => true
   *
   * _.isLength(Number.MIN_VALUE);
   * // => false
   *
   * _.isLength(Infinity);
   * // => false
   *
   * _.isLength('3');
   * // => false
   */
  function isLength(value) {
    return typeof value == 'number' &&
      value > -1 && value % 1 == 0 && value <= MAX_SAFE_INTEGER;
  }

  /**
   * Checks if `value` is the
   * [language type](http://www.ecma-international.org/ecma-262/7.0/#sec-ecmascript-language-types)
   * of `Object`. (e.g. arrays, functions, objects, regexes, `new Number(0)`, and `new String('')`)
   *
   * @static
   * @memberOf _
   * @since 0.1.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an object, else `false`.
   * @example
   *
   * _.isObject({});
   * // => true
   *
   * _.isObject([1, 2, 3]);
   * // => true
   *
   * _.isObject(_.noop);
   * // => true
   *
   * _.isObject(null);
   * // => false
   */
  function isObject(value) {
    var type = typeof value;
    return !!value && (type == 'object' || type == 'function');
  }

  /**
   * Checks if `value` is object-like. A value is object-like if it's not `null`
   * and has a `typeof` result of "object".
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is object-like, else `false`.
   * @example
   *
   * _.isObjectLike({});
   * // => true
   *
   * _.isObjectLike([1, 2, 3]);
   * // => true
   *
   * _.isObjectLike(_.noop);
   * // => false
   *
   * _.isObjectLike(null);
   * // => false
   */
  function isObjectLike(value) {
    return !!value && typeof value == 'object';
  }

  module.exports = isArguments;

  },{}],39:[function(require,module,exports){
  /**
   * lodash 3.0.4 (Custom Build) <https://lodash.com/>
   * Build: `lodash modern modularize exports="npm" -o ./`
   * Copyright 2012-2015 The Dojo Foundation <http://dojofoundation.org/>
   * Based on Underscore.js 1.8.3 <http://underscorejs.org/LICENSE>
   * Copyright 2009-2015 Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   * Available under MIT license <https://lodash.com/license>
   */

  /** `Object#toString` result references. */
  var arrayTag = '[object Array]',
      funcTag = '[object Function]';

  /** Used to detect host constructors (Safari > 5). */
  var reIsHostCtor = /^\[object .+?Constructor\]$/;

  /**
   * Checks if `value` is object-like.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is object-like, else `false`.
   */
  function isObjectLike(value) {
    return !!value && typeof value == 'object';
  }

  /** Used for native method references. */
  var objectProto = Object.prototype;

  /** Used to resolve the decompiled source of functions. */
  var fnToString = Function.prototype.toString;

  /** Used to check objects for own properties. */
  var hasOwnProperty = objectProto.hasOwnProperty;

  /**
   * Used to resolve the [`toStringTag`](http://ecma-international.org/ecma-262/6.0/#sec-object.prototype.tostring)
   * of values.
   */
  var objToString = objectProto.toString;

  /** Used to detect if a method is native. */
  var reIsNative = RegExp('^' +
    fnToString.call(hasOwnProperty).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
    .replace(/hasOwnProperty|(function).*?(?=\\\()| for .+?(?=\\\])/g, '$1.*?') + '$'
  );

  /* Native method references for those with the same name as other `lodash` methods. */
  var nativeIsArray = getNative(Array, 'isArray');

  /**
   * Used as the [maximum length](http://ecma-international.org/ecma-262/6.0/#sec-number.max_safe_integer)
   * of an array-like value.
   */
  var MAX_SAFE_INTEGER = 9007199254740991;

  /**
   * Gets the native function at `key` of `object`.
   *
   * @private
   * @param {Object} object The object to query.
   * @param {string} key The key of the method to get.
   * @returns {*} Returns the function if it's native, else `undefined`.
   */
  function getNative(object, key) {
    var value = object == null ? undefined : object[key];
    return isNative(value) ? value : undefined;
  }

  /**
   * Checks if `value` is a valid array-like length.
   *
   * **Note:** This function is based on [`ToLength`](http://ecma-international.org/ecma-262/6.0/#sec-tolength).
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a valid length, else `false`.
   */
  function isLength(value) {
    return typeof value == 'number' && value > -1 && value % 1 == 0 && value <= MAX_SAFE_INTEGER;
  }

  /**
   * Checks if `value` is classified as an `Array` object.
   *
   * @static
   * @memberOf _
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is correctly classified, else `false`.
   * @example
   *
   * _.isArray([1, 2, 3]);
   * // => true
   *
   * _.isArray(function() { return arguments; }());
   * // => false
   */
  var isArray = nativeIsArray || function(value) {
    return isObjectLike(value) && isLength(value.length) && objToString.call(value) == arrayTag;
  };

  /**
   * Checks if `value` is classified as a `Function` object.
   *
   * @static
   * @memberOf _
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is correctly classified, else `false`.
   * @example
   *
   * _.isFunction(_);
   * // => true
   *
   * _.isFunction(/abc/);
   * // => false
   */
  function isFunction(value) {
    // The use of `Object#toString` avoids issues with the `typeof` operator
    // in older versions of Chrome and Safari which return 'function' for regexes
    // and Safari 8 equivalents which return 'object' for typed array constructors.
    return isObject(value) && objToString.call(value) == funcTag;
  }

  /**
   * Checks if `value` is the [language type](https://es5.github.io/#x8) of `Object`.
   * (e.g. arrays, functions, objects, regexes, `new Number(0)`, and `new String('')`)
   *
   * @static
   * @memberOf _
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an object, else `false`.
   * @example
   *
   * _.isObject({});
   * // => true
   *
   * _.isObject([1, 2, 3]);
   * // => true
   *
   * _.isObject(1);
   * // => false
   */
  function isObject(value) {
    // Avoid a V8 JIT bug in Chrome 19-20.
    // See https://code.google.com/p/v8/issues/detail?id=2291 for more details.
    var type = typeof value;
    return !!value && (type == 'object' || type == 'function');
  }

  /**
   * Checks if `value` is a native function.
   *
   * @static
   * @memberOf _
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a native function, else `false`.
   * @example
   *
   * _.isNative(Array.prototype.push);
   * // => true
   *
   * _.isNative(_);
   * // => false
   */
  function isNative(value) {
    if (value == null) {
      return false;
    }
    if (isFunction(value)) {
      return reIsNative.test(fnToString.call(value));
    }
    return isObjectLike(value) && reIsHostCtor.test(value);
  }

  module.exports = isArray;

  },{}],40:[function(require,module,exports){
  /**
   * lodash 3.1.2 (Custom Build) <https://lodash.com/>
   * Build: `lodash modern modularize exports="npm" -o ./`
   * Copyright 2012-2015 The Dojo Foundation <http://dojofoundation.org/>
   * Based on Underscore.js 1.8.3 <http://underscorejs.org/LICENSE>
   * Copyright 2009-2015 Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
   * Available under MIT license <https://lodash.com/license>
   */
  var getNative = require('lodash._getnative'),
      isArguments = require('lodash.isarguments'),
      isArray = require('lodash.isarray');

  /** Used to detect unsigned integer values. */
  var reIsUint = /^\d+$/;

  /** Used for native method references. */
  var objectProto = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty = objectProto.hasOwnProperty;

  /* Native method references for those with the same name as other `lodash` methods. */
  var nativeKeys = getNative(Object, 'keys');

  /**
   * Used as the [maximum length](http://ecma-international.org/ecma-262/6.0/#sec-number.max_safe_integer)
   * of an array-like value.
   */
  var MAX_SAFE_INTEGER = 9007199254740991;

  /**
   * The base implementation of `_.property` without support for deep paths.
   *
   * @private
   * @param {string} key The key of the property to get.
   * @returns {Function} Returns the new function.
   */
  function baseProperty(key) {
    return function(object) {
      return object == null ? undefined : object[key];
    };
  }

  /**
   * Gets the "length" property value of `object`.
   *
   * **Note:** This function is used to avoid a [JIT bug](https://bugs.webkit.org/show_bug.cgi?id=142792)
   * that affects Safari on at least iOS 8.1-8.3 ARM64.
   *
   * @private
   * @param {Object} object The object to query.
   * @returns {*} Returns the "length" value.
   */
  var getLength = baseProperty('length');

  /**
   * Checks if `value` is array-like.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is array-like, else `false`.
   */
  function isArrayLike(value) {
    return value != null && isLength(getLength(value));
  }

  /**
   * Checks if `value` is a valid array-like index.
   *
   * @private
   * @param {*} value The value to check.
   * @param {number} [length=MAX_SAFE_INTEGER] The upper bounds of a valid index.
   * @returns {boolean} Returns `true` if `value` is a valid index, else `false`.
   */
  function isIndex(value, length) {
    value = (typeof value == 'number' || reIsUint.test(value)) ? +value : -1;
    length = length == null ? MAX_SAFE_INTEGER : length;
    return value > -1 && value % 1 == 0 && value < length;
  }

  /**
   * Checks if `value` is a valid array-like length.
   *
   * **Note:** This function is based on [`ToLength`](http://ecma-international.org/ecma-262/6.0/#sec-tolength).
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a valid length, else `false`.
   */
  function isLength(value) {
    return typeof value == 'number' && value > -1 && value % 1 == 0 && value <= MAX_SAFE_INTEGER;
  }

  /**
   * A fallback implementation of `Object.keys` which creates an array of the
   * own enumerable property names of `object`.
   *
   * @private
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of property names.
   */
  function shimKeys(object) {
    var props = keysIn(object),
        propsLength = props.length,
        length = propsLength && object.length;

    var allowIndexes = !!length && isLength(length) &&
      (isArray(object) || isArguments(object));

    var index = -1,
        result = [];

    while (++index < propsLength) {
      var key = props[index];
      if ((allowIndexes && isIndex(key, length)) || hasOwnProperty.call(object, key)) {
        result.push(key);
      }
    }
    return result;
  }

  /**
   * Checks if `value` is the [language type](https://es5.github.io/#x8) of `Object`.
   * (e.g. arrays, functions, objects, regexes, `new Number(0)`, and `new String('')`)
   *
   * @static
   * @memberOf _
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an object, else `false`.
   * @example
   *
   * _.isObject({});
   * // => true
   *
   * _.isObject([1, 2, 3]);
   * // => true
   *
   * _.isObject(1);
   * // => false
   */
  function isObject(value) {
    // Avoid a V8 JIT bug in Chrome 19-20.
    // See https://code.google.com/p/v8/issues/detail?id=2291 for more details.
    var type = typeof value;
    return !!value && (type == 'object' || type == 'function');
  }

  /**
   * Creates an array of the own enumerable property names of `object`.
   *
   * **Note:** Non-object values are coerced to objects. See the
   * [ES spec](http://ecma-international.org/ecma-262/6.0/#sec-object.keys)
   * for more details.
   *
   * @static
   * @memberOf _
   * @category Object
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of property names.
   * @example
   *
   * function Foo() {
   *   this.a = 1;
   *   this.b = 2;
   * }
   *
   * Foo.prototype.c = 3;
   *
   * _.keys(new Foo);
   * // => ['a', 'b'] (iteration order is not guaranteed)
   *
   * _.keys('hi');
   * // => ['0', '1']
   */
  var keys = !nativeKeys ? shimKeys : function(object) {
    var Ctor = object == null ? undefined : object.constructor;
    if ((typeof Ctor == 'function' && Ctor.prototype === object) ||
        (typeof object != 'function' && isArrayLike(object))) {
      return shimKeys(object);
    }
    return isObject(object) ? nativeKeys(object) : [];
  };

  /**
   * Creates an array of the own and inherited enumerable property names of `object`.
   *
   * **Note:** Non-object values are coerced to objects.
   *
   * @static
   * @memberOf _
   * @category Object
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of property names.
   * @example
   *
   * function Foo() {
   *   this.a = 1;
   *   this.b = 2;
   * }
   *
   * Foo.prototype.c = 3;
   *
   * _.keysIn(new Foo);
   * // => ['a', 'b', 'c'] (iteration order is not guaranteed)
   */
  function keysIn(object) {
    if (object == null) {
      return [];
    }
    if (!isObject(object)) {
      object = Object(object);
    }
    var length = object.length;
    length = (length && isLength(length) &&
      (isArray(object) || isArguments(object)) && length) || 0;

    var Ctor = object.constructor,
        index = -1,
        isProto = typeof Ctor == 'function' && Ctor.prototype === object,
        result = Array(length),
        skipIndexes = length > 0;

    while (++index < length) {
      result[index] = (index + '');
    }
    for (var key in object) {
      if (!(skipIndexes && isIndex(key, length)) &&
          !(key == 'constructor' && (isProto || !hasOwnProperty.call(object, key)))) {
        result.push(key);
      }
    }
    return result;
  }

  module.exports = keys;

  },{"lodash._getnative":36,"lodash.isarguments":38,"lodash.isarray":39}],41:[function(require,module,exports){
  /**
  * pretty-data - nodejs plugin to pretty-print or minify data in XML, JSON and CSS formats.
  *
  * Version - 0.40.0
  * Copyright (c) 2012 Vadim Kiryukhin
  * vkiryukhin @ gmail.com
  * http://www.eslinstructor.net/pretty-data/
  *
  * Dual licensed under the MIT and GPL licenses:
  *   http://www.opensource.org/licenses/mit-license.php
  *   http://www.gnu.org/licenses/gpl.html
  *
  *	pd.xml(data ) - pretty print XML;
  *	pd.json(data) - pretty print JSON;
  *	pd.css(data ) - pretty print CSS;
  *	pd.sql(data)  - pretty print SQL;
  *
  *	pd.xmlmin(data [, preserveComments] ) - minify XML;
  *	pd.jsonmin(data)                      - minify JSON;
  *	pd.cssmin(data [, preserveComments] ) - minify CSS;
  *	pd.sqlmin(data)                       - minify SQL;
  *
  * PARAMETERS:
  *
  *	@data  			- String; XML, JSON, CSS or SQL text to beautify;
  * 	@preserveComments	- Bool (optional, used in minxml and mincss only);
  *				  Set this flag to true to prevent removing comments from @text;
  *	@Return 		- String;
  *
  * USAGE:
  *
  *	var pd  = require('pretty-data').pd;
  *
  *	var xml_pp   = pd.xml(xml_text);
  *	var xml_min  = pd.xmlmin(xml_text [,true]);
  *	var json_pp  = pd.json(json_text);
  *	var json_min = pd.jsonmin(json_text);
  *	var css_pp   = pd.css(css_text);
  *	var css_min  = pd.cssmin(css_text [, true]);
  *	var sql_pp   = pd.sql(sql_text);
  *	var sql_min  = pd.sqlmin(sql_text);
  *
  * TEST:
  *	comp-name:pretty-data$ node ./test/test_xml
  *	comp-name:pretty-data$ node ./test/test_json
  *	comp-name:pretty-data$ node ./test/test_css
  *	comp-name:pretty-data$ node ./test/test_sql
  */


  function pp() {
      this.shift = ['\n']; // array of shifts
      this.step = '  ', // 2 spaces
          maxdeep = 100, // nesting level
          ix = 0;

      // initialize array with shifts //
      for(ix=0;ix<maxdeep;ix++){
          this.shift.push(this.shift[ix]+this.step);
      }

  };

  // ----------------------- XML section ----------------------------------------------------

  pp.prototype.xml = function(text) {

      var ar = text.replace(/>\s{0,}</g,"><")
                   .replace(/</g,"~::~<")
                   .replace(/xmlns\:/g,"~::~xmlns:")
                   .replace(/xmlns\=/g,"~::~xmlns=")
                   .split('~::~'),
          len = ar.length,
          inComment = false,
          deep = 0,
          str = '',
          ix = 0;

          for(ix=0;ix<len;ix++) {
              // start comment or <![CDATA[...]]> or <!DOCTYPE //
              if(ar[ix].search(/<!/) > -1) {
                  str += this.shift[deep]+ar[ix];
                  inComment = true;
                  // end comment  or <![CDATA[...]]> //
                  if(ar[ix].search(/-->/) > -1 || ar[ix].search(/\]>/) > -1 || ar[ix].search(/!DOCTYPE/) > -1 ) {
                      inComment = false;
                  }
              } else
              // end comment  or <![CDATA[...]]> //
              if(ar[ix].search(/-->/) > -1 || ar[ix].search(/\]>/) > -1) {
                  str += ar[ix];
                  inComment = false;
              } else
              // <elm></elm> //
              if( /^<\w/.exec(ar[ix-1]) && /^<\/\w/.exec(ar[ix]) &&
                  /^<[\w:\-\.\,]+/.exec(ar[ix-1]) == /^<\/[\w:\-\.\,]+/.exec(ar[ix])[0].replace('/','')) {
                  str += ar[ix];
                  if(!inComment) deep--;
              } else
               // <elm> //
              if(ar[ix].search(/<\w/) > -1 && ar[ix].search(/<\//) == -1 && ar[ix].search(/\/>/) == -1 ) {
                  str = !inComment ? str += this.shift[deep++]+ar[ix] : str += ar[ix];
              } else
               // <elm>...</elm> //
              if(ar[ix].search(/<\w/) > -1 && ar[ix].search(/<\//) > -1) {
                  str = !inComment ? str += this.shift[deep]+ar[ix] : str += ar[ix];
              } else
              // </elm> //
              if(ar[ix].search(/<\//) > -1) {
                  str = !inComment ? str += this.shift[--deep]+ar[ix] : str += ar[ix];
              } else
              // <elm/> //
              if(ar[ix].search(/\/>/) > -1 ) {
                  str = !inComment ? str += this.shift[deep]+ar[ix] : str += ar[ix];
              } else
              // <? xml ... ?> //
              if(ar[ix].search(/<\?/) > -1) {
                  str += this.shift[deep]+ar[ix];
              } else
              // xmlns //
              if( ar[ix].search(/xmlns\:/) > -1  || ar[ix].search(/xmlns\=/) > -1) {
                  str += this.shift[deep]+ar[ix];
              }

              else {
                  str += ar[ix];
              }
          }

      return  (str[0] == '\n') ? str.slice(1) : str;
  }

  // ----------------------- JSON section ----------------------------------------------------

  pp.prototype.json = function(text) {

      if ( typeof text === "string" ) {
          return JSON.stringify(JSON.parse(text), null, this.step);
      }
      if ( typeof text === "object" ) {
          return JSON.stringify(text, null, this.step);
      }
      return null;
  }

  // ----------------------- CSS section ----------------------------------------------------

  pp.prototype.css = function(text) {

      var ar = text.replace(/\s{1,}/g,' ')
                  .replace(/\{/g,"{~::~")
                  .replace(/\}/g,"~::~}~::~")
                  .replace(/\;/g,";~::~")
                  .replace(/\/\*/g,"~::~/*")
                  .replace(/\*\//g,"*/~::~")
                  .replace(/~::~\s{0,}~::~/g,"~::~")
                  .split('~::~'),
          len = ar.length,
          deep = 0,
          str = '',
          ix = 0;

          for(ix=0;ix<len;ix++) {

              if( /\{/.exec(ar[ix]))  {
                  str += this.shift[deep++]+ar[ix];
              } else
              if( /\}/.exec(ar[ix]))  {
                  str += this.shift[--deep]+ar[ix];
              } else
              if( /\*\\/.exec(ar[ix]))  {
                  str += this.shift[deep]+ar[ix];
              }
              else {
                  str += this.shift[deep]+ar[ix];
              }
          }
          return str.replace(/^\n{1,}/,'');
  }

  // ----------------------- SQL section ----------------------------------------------------

  function isSubquery(str, parenthesisLevel) {
    return  parenthesisLevel - (str.replace(/\(/g,'').length - str.replace(/\)/g,'').length )
  }

  function split_sql(str, tab) {

      return str.replace(/\s{1,}/g," ")

          .replace(/ AND /ig,"~::~"+tab+tab+"AND ")
          .replace(/ BETWEEN /ig,"~::~"+tab+"BETWEEN ")
          .replace(/ CASE /ig,"~::~"+tab+"CASE ")
          .replace(/ ELSE /ig,"~::~"+tab+"ELSE ")
          .replace(/ END /ig,"~::~"+tab+"END ")
          .replace(/ FROM /ig,"~::~FROM ")
          .replace(/ GROUP\s{1,}BY/ig,"~::~GROUP BY ")
          .replace(/ HAVING /ig,"~::~HAVING ")
          //.replace(/ IN /ig,"~::~"+tab+"IN ")
          .replace(/ IN /ig," IN ")
          .replace(/ JOIN /ig,"~::~JOIN ")
          .replace(/ CROSS~::~{1,}JOIN /ig,"~::~CROSS JOIN ")
          .replace(/ INNER~::~{1,}JOIN /ig,"~::~INNER JOIN ")
          .replace(/ LEFT~::~{1,}JOIN /ig,"~::~LEFT JOIN ")
          .replace(/ RIGHT~::~{1,}JOIN /ig,"~::~RIGHT JOIN ")
          .replace(/ ON /ig,"~::~"+tab+"ON ")
          .replace(/ OR /ig,"~::~"+tab+tab+"OR ")
          .replace(/ ORDER\s{1,}BY/ig,"~::~ORDER BY ")
          .replace(/ OVER /ig,"~::~"+tab+"OVER ")
          .replace(/\(\s{0,}SELECT /ig,"~::~(SELECT ")
          .replace(/\)\s{0,}SELECT /ig,")~::~SELECT ")
          .replace(/ THEN /ig," THEN~::~"+tab+"")
          .replace(/ UNION /ig,"~::~UNION~::~")
          .replace(/ USING /ig,"~::~USING ")
          .replace(/ WHEN /ig,"~::~"+tab+"WHEN ")
          .replace(/ WHERE /ig,"~::~WHERE ")
          .replace(/ WITH /ig,"~::~WITH ")
          //.replace(/\,\s{0,}\(/ig,",~::~( ")
          //.replace(/\,/ig,",~::~"+tab+tab+"")
          .replace(/ ALL /ig," ALL ")
          .replace(/ AS /ig," AS ")
          .replace(/ ASC /ig," ASC ")
          .replace(/ DESC /ig," DESC ")
          .replace(/ DISTINCT /ig," DISTINCT ")
          .replace(/ EXISTS /ig," EXISTS ")
          .replace(/ NOT /ig," NOT ")
          .replace(/ NULL /ig," NULL ")
          .replace(/ LIKE /ig," LIKE ")
          .replace(/\s{0,}SELECT /ig,"SELECT ")
          .replace(/~::~{1,}/g,"~::~")
          .split('~::~');
  }

  pp.prototype.sql = function(text) {

      var ar_by_quote = text.replace(/\s{1,}/g," ")
                          .replace(/\'/ig,"~::~\'")
                          .split('~::~'),
          len = ar_by_quote.length,
          ar = [],
          deep = 0,
          tab = this.step,//+this.step,
          inComment = true,
          inQuote = false,
          parenthesisLevel = 0,
          str = '',
          ix = 0;

      for(ix=0;ix<len;ix++) {

          if(ix%2) {
              ar = ar.concat(ar_by_quote[ix]);
          } else {
              ar = ar.concat(split_sql(ar_by_quote[ix], tab) );
          }
      }

      len = ar.length;
      for(ix=0;ix<len;ix++) {

          parenthesisLevel = isSubquery(ar[ix], parenthesisLevel);

          if( /\s{0,}\s{0,}SELECT\s{0,}/.exec(ar[ix]))  {
              ar[ix] = ar[ix].replace(/\,/g,",\n"+tab+tab+"")
          }

          if( /\s{0,}\(\s{0,}SELECT\s{0,}/.exec(ar[ix]))  {
              deep++;
              str += this.shift[deep]+ar[ix];
          } else
          if( /\'/.exec(ar[ix]) )  {
              if(parenthesisLevel<1 && deep) {
                  deep--;
              }
              str += ar[ix];
          }
          else  {
              str += this.shift[deep]+ar[ix];
              if(parenthesisLevel<1 && deep) {
                  deep--;
              }
          }
      }

      str = str.replace(/^\n{1,}/,'').replace(/\n{1,}/g,"\n");
      return str;
  }

  // ----------------------- min section ----------------------------------------------------

  pp.prototype.xmlmin = function(text, preserveComments) {

      var str = preserveComments ? text
                     : text.replace(/\<![ \r\n\t]*(--([^\-]|[\r\n]|-[^\-])*--[ \r\n\t]*)\>/g,"");
      return  str.replace(/>\s{0,}</g,"><");
  }

  pp.prototype.jsonmin = function(text) {

      return  text.replace(/\s{0,}\{\s{0,}/g,"{")
                  .replace(/\s{0,}\[$/g,"[")
                  .replace(/\[\s{0,}/g,"[")
                  .replace(/:\s{0,}\[/g,':[')
                  .replace(/\s{0,}\}\s{0,}/g,"}")
                  .replace(/\s{0,}\]\s{0,}/g,"]")
                  .replace(/\"\s{0,}\,/g,'",')
                  .replace(/\,\s{0,}\"/g,',"')
                  .replace(/\"\s{0,}:/g,'":')
                  .replace(/:\s{0,}\"/g,':"')
                  .replace(/:\s{0,}\[/g,':[')
                  .replace(/\,\s{0,}\[/g,',[')
                  .replace(/\,\s{2,}/g,', ')
                  .replace(/\]\s{0,},\s{0,}\[/g,'],[');
  }

  pp.prototype.cssmin = function(text, preserveComments) {

      var str = preserveComments ? text
                     : text.replace(/\/\*([^*]|[\r\n]|(\*+([^*/]|[\r\n])))*\*+\//g,"") ;
      return str.replace(/\s{1,}/g,' ')
                .replace(/\{\s{1,}/g,"{")
                .replace(/\}\s{1,}/g,"}")
                .replace(/\;\s{1,}/g,";")
                .replace(/\/\*\s{1,}/g,"/*")
                .replace(/\*\/\s{1,}/g,"*/");
  }

  pp.prototype.sqlmin = function(text) {
      return text.replace(/\s{1,}/g," ").replace(/\s{1,}\(/,"(").replace(/\s{1,}\)/,")");
  }

  // --------------------------------------------------------------------------------------------

  exports.pd= new pp;











  },{}],42:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _createClass = function () { function defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } } return function (Constructor, protoProps, staticProps) { if (protoProps) defineProperties(Constructor.prototype, protoProps); if (staticProps) defineProperties(Constructor, staticProps); return Constructor; }; }();

  var _V = require('./V2');

  var _V2 = _interopRequireDefault(_V);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

  var Box2 = function () {
    function Box2(min, max) {
      _classCallCheck(this, Box2);

      this.min = min || new _V2.default(Infinity, Infinity);
      this.max = max || new _V2.default(-Infinity, -Infinity);
    }

    _createClass(Box2, [{
      key: 'expandByPoint',
      value: function expandByPoint(p) {
        this.min = new _V2.default(Math.min(this.min.x, p.x), Math.min(this.min.y, p.y));
        this.max = new _V2.default(Math.max(this.max.x, p.x), Math.max(this.max.y, p.y));
        return this;
      }
    }, {
      key: 'expandByPoints',
      value: function expandByPoints(points) {
        var _this = this;

        points.forEach(function (point) {
          _this.expandByPoint(point);
        }, this);
        return this;
      }
    }, {
      key: 'isPointInside',
      value: function isPointInside(p) {
        return p.x >= this.min.x && p.y >= this.min.y && p.x <= this.max.x && p.y <= this.max.y;
      }
    }]);

    return Box2;
  }();

  Box2.fromPoints = function (points) {
    return new Box2().expandByPoints(points);
  };

  exports.default = Box2;
  },{"./V2":48}],43:[function(require,module,exports){
  "use strict";

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _createClass = function () { function defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } } return function (Constructor, protoProps, staticProps) { if (protoProps) defineProperties(Constructor.prototype, protoProps); if (staticProps) defineProperties(Constructor, staticProps); return Constructor; }; }();

  function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

  var Box3 = function () {
    function Box3(min, max) {
      _classCallCheck(this, Box3);

      this.min = min || {
        x: Infinity,
        y: Infinity,
        z: Infinity
      };
      this.max = max || {
        x: -Infinity,
        y: -Infinity,
        z: -Infinity
      };
    }

    _createClass(Box3, [{
      key: "expandByPoint",
      value: function expandByPoint(p) {
        this.min = {
          x: Math.min(this.min.x, p.x),
          y: Math.min(this.min.y, p.y),
          z: Math.min(this.min.z, p.z)
        };
        this.max = {
          x: Math.max(this.max.x, p.x),
          y: Math.max(this.max.y, p.y),
          z: Math.max(this.max.z, p.z)
        };
        return this;
      }
    }, {
      key: "expandByPoints",
      value: function expandByPoints(points) {
        var _this = this;

        points.forEach(function (point) {
          _this.expandByPoint(point);
        }, this);
        return this;
      }
    }, {
      key: "isPointInside",
      value: function isPointInside(p) {
        return p.x >= this.min.x && p.y >= this.min.y && p.z >= this.min.z && p.x <= this.max.x && p.y <= this.max.y && p.z <= this.max.z;
      }
    }]);

    return Box3;
  }();

  Box3.fromPoints = function (points) {
    return new Box3().expandByPoints(points);
  };

  exports.default = Box3;
  },{}],44:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _typeof = typeof Symbol === "function" && typeof Symbol.iterator === "symbol" ? function (obj) { return typeof obj; } : function (obj) { return obj && typeof Symbol === "function" && obj.constructor === Symbol && obj !== Symbol.prototype ? "symbol" : typeof obj; };

  var _createClass = function () { function defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } } return function (Constructor, protoProps, staticProps) { if (protoProps) defineProperties(Constructor.prototype, protoProps); if (staticProps) defineProperties(Constructor, staticProps); return Constructor; }; }();

  var _V = require('./V2');

  var _V2 = _interopRequireDefault(_V);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

  var turn = function turn(p1, p2, p3) {
    var a = p1.x;
    var b = p1.y;
    var c = p2.x;
    var d = p2.y;
    var e = p3.x;
    var f = p3.y;
    var m = (f - b) * (c - a);
    var n = (d - b) * (e - a);
    return m > n + Number.EPSILON ? 1 : m + Number.EPSILON < n ? -1 : 0;
  };

  // http://stackoverflow.com/a/16725715/35448
  var isIntersect = function isIntersect(e1, e2) {
    var p1 = e1.a;
    var p2 = e1.b;
    var p3 = e2.a;
    var p4 = e2.b;
    return turn(p1, p3, p4) !== turn(p2, p3, p4) && turn(p1, p2, p3) !== turn(p1, p2, p4);
  };

  var _getIntersection = function _getIntersection(m, n) {
    // https://en.wikipedia.org/wiki/Line%E2%80%93line_intersection
    var x1 = m.a.x;
    var x2 = m.b.x;
    var y1 = m.a.y;
    var y2 = m.b.y;

    var x3 = n.a.x;
    var x4 = n.b.x;
    var y3 = n.a.y;
    var y4 = n.b.y;

    var x12 = x1 - x2;
    var x34 = x3 - x4;
    var y12 = y1 - y2;
    var y34 = y3 - y4;
    var c = x12 * y34 - y12 * x34;

    var px = ((x1 * y2 - y1 * x2) * x34 - x12 * (x3 * y4 - y3 * x4)) / c;
    var py = ((x1 * y2 - y1 * x2) * y34 - y12 * (x3 * y4 - y3 * x4)) / c;

    if (isNaN(px) || isNaN(py)) {
      return null;
    } else {
      return new _V2.default(px, py);
    }
  };

  var dist = function dist(a, b) {
    return Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2));
  };

  var Line2 = function () {
    function Line2(a, b) {
      _classCallCheck(this, Line2);

      if ((typeof a === 'undefined' ? 'undefined' : _typeof(a)) !== 'object' || a.x === undefined || a.y === undefined) {
        throw Error('expected first argument to have x and y properties');
      }
      if ((typeof b === 'undefined' ? 'undefined' : _typeof(b)) !== 'object' || b.x === undefined || b.y === undefined) {
        throw Error('expected second argument to have x and y properties');
      }
      this.a = new _V2.default(a);
      this.b = new _V2.default(b);
    }

    _createClass(Line2, [{
      key: 'length',
      value: function length() {
        return this.a.sub(this.b).length();
      }
    }, {
      key: 'intersects',
      value: function intersects(other) {
        if (!(other instanceof Line2)) {
          throw new Error('expected argument to be an instance of vecks.Line2');
        }
        return isIntersect(this, other);
      }
    }, {
      key: 'getIntersection',
      value: function getIntersection(other) {
        if (this.intersects(other)) {
          return _getIntersection(this, other);
        } else {
          return null;
        }
      }
    }, {
      key: 'containsPoint',
      value: function containsPoint(point) {
        var eps = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : 1e-12;

        return Math.abs(dist(this.a, this.b) - dist(point, this.a) - dist(point, this.b)) < eps;
      }
    }]);

    return Line2;
  }();

  exports.default = Line2;
  },{"./V2":48}],45:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _typeof = typeof Symbol === "function" && typeof Symbol.iterator === "symbol" ? function (obj) { return typeof obj; } : function (obj) { return obj && typeof Symbol === "function" && obj.constructor === Symbol && obj !== Symbol.prototype ? "symbol" : typeof obj; };

  var _createClass = function () { function defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } } return function (Constructor, protoProps, staticProps) { if (protoProps) defineProperties(Constructor.prototype, protoProps); if (staticProps) defineProperties(Constructor, staticProps); return Constructor; }; }();

  var _V = require('./V3');

  var _V2 = _interopRequireDefault(_V);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

  var dist = function dist(a, b) {
    return Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2) + Math.pow(a.z - b.z, 2));
  };

  var Line3 = function () {
    function Line3(a, b) {
      _classCallCheck(this, Line3);

      if ((typeof a === 'undefined' ? 'undefined' : _typeof(a)) !== 'object' || a.x === undefined || a.y === undefined || a.z === undefined) {
        throw Error('expected first argument to have x, y and z properties');
      }
      if ((typeof b === 'undefined' ? 'undefined' : _typeof(b)) !== 'object' || b.x === undefined || b.y === undefined || b.y === undefined) {
        throw Error('expected second argument to have x, y and z properties');
      }
      this.a = new _V2.default(a);
      this.b = new _V2.default(b);
    }

    _createClass(Line3, [{
      key: 'length',
      value: function length() {
        return this.a.sub(this.b).length();
      }
    }, {
      key: 'containsPoint',
      value: function containsPoint(point) {
        var eps = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : 1e-12;

        return Math.abs(dist(this.a, this.b) - dist(point, this.a) - dist(point, this.b)) < eps;
      }
    }]);

    return Line3;
  }();

  exports.default = Line3;
  },{"./V3":49}],46:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _createClass = function () { function defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } } return function (Constructor, protoProps, staticProps) { if (protoProps) defineProperties(Constructor.prototype, protoProps); if (staticProps) defineProperties(Constructor, staticProps); return Constructor; }; }();

  function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

  var Plane3 = function () {
    function Plane3(a, b, c, d) {
      _classCallCheck(this, Plane3);

      this.a = a;
      this.b = b;
      this.c = c;
      this.d = d;
    }

    // Distance to a point
    // http://mathworld.wolfram.com/Point-PlaneDistance.html eq 10


    _createClass(Plane3, [{
      key: 'distanceToPoint',
      value: function distanceToPoint(p0) {
        var dd = (this.a * p0.x + this.b * p0.y + this.c * p0.z + this.d) / Math.sqrt(this.a * this.a + this.b * this.b + this.c * this.c);
        return dd;
      }
    }, {
      key: 'equals',
      value: function equals(other) {
        return this.a === other.a && this.b === other.b && this.c === other.c && this.d === other.d;
      }
    }, {
      key: 'coPlanar',
      value: function coPlanar(other) {
        var coPlanarAndSameNormal = this.a === other.a && this.b === other.b && this.c === other.c && this.d === other.d;
        var coPlanarAndReversedNormal = this.a === -other.a && this.b === -other.b && this.c === -other.c && this.d === -other.d;
        return coPlanarAndSameNormal || coPlanarAndReversedNormal;
      }
    }]);

    return Plane3;
  }();

  // From point and normal


  Plane3.fromPointAndNormal = function (p, n) {
    var a = n.x;
    var b = n.y;
    var c = n.z;
    var d = -(p.x * a + p.y * b + p.z * c);
    return new Plane3(n.x, n.y, n.z, d);
  };

  Plane3.fromPoints = function (points) {
    var firstCross = void 0;
    for (var i = 0, il = points.length; i < il; ++i) {
      var ab = points[(i + 1) % il].sub(points[i]);
      var bc = points[(i + 2) % il].sub(points[(i + 1) % il]);
      var cross = ab.cross(bc);
      if (!(isNaN(cross.length()) || cross.length() === 0)) {
        if (!firstCross) {
          firstCross = cross.norm();
        } else {
          var same = cross.norm().equals(firstCross, 1e-6);
          var opposite = cross.neg().norm().equals(firstCross, 1e-6);
          if (!(same || opposite)) {
            throw Error('points not on a plane');
          }
        }
      }
    }
    if (!firstCross) {
      throw Error('points not on a plane');
    }
    return Plane3.fromPointAndNormal(points[0], firstCross.norm());
  };

  exports.default = Plane3;
  },{}],47:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _createClass = function () { function defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } } return function (Constructor, protoProps, staticProps) { if (protoProps) defineProperties(Constructor.prototype, protoProps); if (staticProps) defineProperties(Constructor, staticProps); return Constructor; }; }();

  var _V = require('./V3');

  var _V2 = _interopRequireDefault(_V);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

  // Quaternion implementation heavily adapted from the Quaternion implementation in THREE.js
  // https://github.com/mrdoob/three.js/blob/master/src/math/Quaternion.js

  var Quaternion = function () {
    function Quaternion(x, y, z, w) {
      _classCallCheck(this, Quaternion);

      this.x = x;
      this.y = y;
      this.z = z;
      this.w = w;
    }

    _createClass(Quaternion, [{
      key: 'applyToVec3',
      value: function applyToVec3(v3) {
        var x = v3.x;
        var y = v3.y;
        var z = v3.z;

        var qx = this.x;
        var qy = this.y;
        var qz = this.z;
        var qw = this.w;

        // calculate quat * vector
        var ix = qw * x + qy * z - qz * y;
        var iy = qw * y + qz * x - qx * z;
        var iz = qw * z + qx * y - qy * x;
        var iw = -qx * x - qy * y - qz * z;

        // calculate result * inverse quat
        return new _V2.default(ix * qw + iw * -qx + iy * -qz - iz * -qy, iy * qw + iw * -qy + iz * -qx - ix * -qz, iz * qw + iw * -qz + ix * -qy - iy * -qx);
      }
    }]);

    return Quaternion;
  }();

  Quaternion.fromAxisAngle = function (axis, angle) {
    // http://www.euclideanspace.com/maths/geometry/rotations/conversions/angleToQuaternion/index.htm
    var axisNorm = axis.norm();
    var halfAngle = angle / 2;
    var s = Math.sin(halfAngle);
    return new Quaternion(axisNorm.x * s, axisNorm.y * s, axisNorm.z * s, Math.cos(halfAngle));
  };

  exports.default = Quaternion;
  },{"./V3":49}],48:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _typeof = typeof Symbol === "function" && typeof Symbol.iterator === "symbol" ? function (obj) { return typeof obj; } : function (obj) { return obj && typeof Symbol === "function" && obj.constructor === Symbol && obj !== Symbol.prototype ? "symbol" : typeof obj; };

  var _createClass = function () { function defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } } return function (Constructor, protoProps, staticProps) { if (protoProps) defineProperties(Constructor.prototype, protoProps); if (staticProps) defineProperties(Constructor, staticProps); return Constructor; }; }();

  function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

  var V2 = function () {
    function V2(x, y) {
      _classCallCheck(this, V2);

      if ((typeof x === 'undefined' ? 'undefined' : _typeof(x)) === 'object') {
        this.x = x.x;
        this.y = x.y;
      } else {
        this.x = x;
        this.y = y;
      }
    }

    _createClass(V2, [{
      key: 'equals',
      value: function equals(other) {
        return this.x === other.x && this.y === other.y;
      }
    }, {
      key: 'length',
      value: function length() {
        return Math.sqrt(this.dot(this));
      }
    }, {
      key: 'neg',
      value: function neg() {
        return new V2(-this.x, -this.y);
      }
    }, {
      key: 'add',
      value: function add(b) {
        return new V2(this.x + b.x, this.y + b.y);
      }
    }, {
      key: 'sub',
      value: function sub(b) {
        return new V2(this.x - b.x, this.y - b.y);
      }
    }, {
      key: 'multiply',
      value: function multiply(w) {
        return new V2(this.x * w, this.y * w);
      }
    }, {
      key: 'norm',
      value: function norm() {
        return this.multiply(1 / this.length());
      }
    }, {
      key: 'dot',
      value: function dot(b) {
        return this.x * b.x + this.y * b.y;
      }
    }]);

    return V2;
  }();

  exports.default = V2;
  },{}],49:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });

  var _typeof = typeof Symbol === "function" && typeof Symbol.iterator === "symbol" ? function (obj) { return typeof obj; } : function (obj) { return obj && typeof Symbol === "function" && obj.constructor === Symbol && obj !== Symbol.prototype ? "symbol" : typeof obj; };

  var _createClass = function () { function defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } } return function (Constructor, protoProps, staticProps) { if (protoProps) defineProperties(Constructor.prototype, protoProps); if (staticProps) defineProperties(Constructor, staticProps); return Constructor; }; }();

  function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

  var V3 = function () {
    function V3(x, y, z) {
      _classCallCheck(this, V3);

      if ((typeof x === 'undefined' ? 'undefined' : _typeof(x)) === 'object') {
        this.x = x.x;
        this.y = x.y;
        this.z = x.z;
      } else {
        this.x = x;
        this.y = y;
        this.z = z;
      }
    }

    _createClass(V3, [{
      key: 'equals',
      value: function equals(other, eps) {
        if (eps === undefined) {
          eps = 0;
        }
        return Math.abs(this.x - other.x) <= eps && Math.abs(this.y - other.y) <= eps && Math.abs(this.z - other.z) <= eps;
      }
    }, {
      key: 'length',
      value: function length() {
        return Math.sqrt(this.dot(this));
      }
    }, {
      key: 'neg',
      value: function neg() {
        return new V3(-this.x, -this.y, -this.z);
      }
    }, {
      key: 'add',
      value: function add(b) {
        return new V3(this.x + b.x, this.y + b.y, this.z + b.z);
      }
    }, {
      key: 'sub',
      value: function sub(b) {
        return new V3(this.x - b.x, this.y - b.y, this.z - b.z);
      }
    }, {
      key: 'multiply',
      value: function multiply(w) {
        return new V3(this.x * w, this.y * w, this.z * w);
      }
    }, {
      key: 'norm',
      value: function norm() {
        return this.multiply(1 / this.length());
      }
    }, {
      key: 'dot',
      value: function dot(b) {
        return this.x * b.x + this.y * b.y + this.z * b.z;
      }
    }, {
      key: 'cross',
      value: function cross(b) {
        return new V3(this.y * b.z - this.z * b.y, this.z * b.x - this.x * b.z, this.x * b.y - this.y * b.x);
      }
    }]);

    return V3;
  }();

  exports.default = V3;
  },{}],50:[function(require,module,exports){
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.Line3 = exports.Line2 = exports.Quaternion = exports.Plane3 = exports.Box3 = exports.Box2 = exports.V3 = exports.V2 = undefined;

  var _V = require('./V2');

  var _V2 = _interopRequireDefault(_V);

  var _V3 = require('./V3');

  var _V4 = _interopRequireDefault(_V3);

  var _Box = require('./Box2');

  var _Box2 = _interopRequireDefault(_Box);

  var _Box3 = require('./Box3');

  var _Box4 = _interopRequireDefault(_Box3);

  var _Plane = require('./Plane3');

  var _Plane2 = _interopRequireDefault(_Plane);

  var _Quaternion = require('./Quaternion');

  var _Quaternion2 = _interopRequireDefault(_Quaternion);

  var _Line = require('./Line2');

  var _Line2 = _interopRequireDefault(_Line);

  var _Line3 = require('./Line3');

  var _Line4 = _interopRequireDefault(_Line3);

  function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { default: obj }; }

  exports.V2 = _V2.default;
  exports.V3 = _V4.default;
  exports.Box2 = _Box2.default;
  exports.Box3 = _Box4.default;
  exports.Plane3 = _Plane2.default;
  exports.Quaternion = _Quaternion2.default;
  exports.Line2 = _Line2.default;
  exports.Line3 = _Line4.default;
  },{"./Box2":42,"./Box3":43,"./Line2":44,"./Line3":45,"./Plane3":46,"./Quaternion":47,"./V2":48,"./V3":49}]},{},[23])(23)
  });
