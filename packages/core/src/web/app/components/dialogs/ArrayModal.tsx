import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { Button, Checkbox, Segmented } from 'antd';
import classNames from 'classnames';
import { createPortal } from 'react-dom';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import constant from '@core/app/actions/beambox/constant';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import progressCaller from '@core/app/actions/progress-caller';
import { SELECTION_COLOR } from '@core/app/constants/canvasOverlay';
import { setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { convexHull } from '@core/app/svgedit/autoAlign/utils/getMinAreaRect';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import undoManager from '@core/app/svgedit/history/undoManager';
import { generateSelectedElementArray } from '@core/app/svgedit/operations/clipboard';
import { generateSelectedElementCircularArray } from '@core/app/svgedit/operations/clipboard/actions/circularArray';
import type { CircularOutline, Point, Rect } from '@core/app/svgedit/operations/clipboard/utils/circularArray';
import {
  CIRCULAR_ARRAY_MAX_COUNT,
  CIRCULAR_ARRAY_MIN_COUNT,
  getCircularArrayAngles,
  getCircularArrayBounds,
  getRectCorners,
  isFullTurn,
  isValidCircularCount,
} from '@core/app/svgedit/operations/clipboard/utils/circularArray';
import selectionManager from '@core/app/svgedit/selection';
import { getBBox, getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import { hasRenderedTransform, renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';
import workareaManager from '@core/app/svgedit/workarea';
import DraggableModal from '@core/app/widgets/DraggableModal';
import UnitInput from '@core/app/widgets/UnitInput';
import { cssVariable } from '@core/helpers/designTokens';
import { evaluateExpression, PLAIN_NUMBER } from '@core/helpers/evaluateExpression';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import useCanvasPointPicker from '@core/helpers/hooks/useCanvasPointPicker';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import usePreviewModal from '@core/helpers/hooks/usePreviewModal';
import type { DisplayUnit } from '@core/helpers/units';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';

import styles from './ArrayModal.module.scss';
import { calculateSheetFit, type SheetDimensions } from './arraySheetFit';

interface ArrayData {
  /** null while the field holds no number */
  column: null | number;
  dx: null | number;
  dy: null | number;
  /** null while the field holds no number */
  row: null | number;
}

type ArrayMode = 'circular' | 'rectangular';
type SpacingMode = 'gap' | 'pitch';

interface CircularData {
  /** Centre in the display unit */
  centerX: number;
  centerY: number;
  /** Total number of objects, the original included; null while the field holds no number */
  count: null | number;
  endAngle: number;
  rotateCopies: boolean;
  startAngle: number;
}

interface SelectionInfo {
  canFit?: boolean;
  /** Number of selected top-level objects (a multi-selection counts each object, a group once) */
  count: number;
  height: number;
  /** Per-object outline in canvas px for the circular size line. */
  shapes: CircularOutline[];
  width: number;
  x: number;
  y: number;
}

/** Above this many new objects the preview pauses and Confirm asks first */
const PREVIEW_LIMIT = 500;
/** Above this many new objects Confirm is disabled */
const COPY_LIMIT = 10000;

// In-memory storage for array config (persists across modal open/close, resets on page reload).
// Distances are stored in the unit active at save time; discarded if the unit changes.
let sessionConfig: null | { data: ArrayData; unit: DisplayUnit } = null;

/** Space left between neighbouring copies by the default spacing, in mm */
const DEFAULT_GAP_MM = 2;

/**
 * Default origin-to-origin spacing for one axis: the selection's size plus a small gap, so the first preview
 * never overlaps. Falls back to the fixed default when the size cannot be measured.
 */
const getDefaultSpacing = (sizeInPx: number, unit: DisplayUnit, fallback: number): number => {
  if (!Number.isFinite(sizeInPx) || sizeInPx < 0) return fallback;

  const value = units.convertUnit(sizeInPx / constant.dpmm + DEFAULT_GAP_MM, unit, 'mm');

  // round up to the next 0.01 only when there are more than two decimals
  return Math.ceil(value * 100 - 1e-9) / 100;
};

// A polygon's bounding rectangle can have unoccupied corners. Only its exterior
// vertices can contribute to extrema after a rotation. Collect these once on open.
const getOutlinePoints = (elem: SVGGraphicsElement): Point[] => {
  if (elem.localName === 'polygon' || elem.localName === 'polyline') {
    const points = (elem as SVGPolygonElement).points;

    if (points?.numberOfItems) {
      const vertices = Array.from(points, ({ x, y }): [number, number] => [x, y]);

      return (vertices.length > 4 ? convexHull(vertices) : vertices).map(([x, y]) => ({ x, y }));
    }
  }

  return getRectCorners(getBBox(elem, { ignoreTransform: true }));
};

const getTransformedOutline = (elem: SVGGraphicsElement): CircularOutline => {
  const items = elem.transform?.baseVal;
  let matrix: DOMMatrix | undefined;

  if (hasRenderedTransform(elem)) {
    matrix = renderedLocalMatrix(elem);
  } else if (items?.numberOfItems) {
    matrix = new DOMMatrix();

    for (let i = 0; i < items.numberOfItems; i++) matrix = matrix.multiply(items.getItem(i).matrix);
  }

  if (elem.localName === 'circle' || elem.localName === 'ellipse') {
    const { height, width, x, y } = getBBox(elem, { ignoreTransform: true });
    const rx = width / 2;
    const ry = height / 2;
    const { a, b, c, d, e, f } = matrix ?? new DOMMatrix();

    return {
      center: { x: a * (x + rx) + c * (y + ry) + e, y: b * (x + rx) + d * (y + ry) + f },
      u: { x: a * rx, y: b * rx },
      v: { x: c * ry, y: d * ry },
    };
  }

  const corners = getOutlinePoints(elem);

  if (!matrix) return corners;

  const { a, b, c, d, e, f } = matrix;

  return corners.map(({ x, y }) => ({ x: a * x + c * y + e, y: b * x + d * y + f }));
};

/** Union bbox of the selection in canvas coordinates, transforms and rotation included */
const measureSelection = (): SelectionInfo => {
  const unmeasured = { height: Number.NaN, width: Number.NaN, x: Number.NaN, y: Number.NaN };
  let elems: SVGGraphicsElement[] = [];

  try {
    elems = (selectionManager.getSelectedElements(true) ?? []) as SVGGraphicsElement[];

    if (!elems.length) return { count: 0, shapes: [], ...unmeasured };

    const bbox = getBBoxFromElements(elems, { ignoreRotation: false, useShapeBounds: true });
    let shapes: CircularOutline[];

    try {
      shapes = elems.map(getTransformedOutline);
    } catch (error) {
      console.error('Failed to measure the selected objects for the circular array', error);
      shapes = [getRectCorners(bbox)];
    }

    const state = useDocumentStore.getState();
    const canFit =
      elems.length === 1 &&
      ['circle', 'ellipse', 'path', 'polygon', 'polyline', 'rect'].includes(elems[0].tagName) &&
      bbox.width > 0 &&
      bbox.height > 0 &&
      !state.rotary_mode &&
      !state['auto-feeder'] &&
      !state['pass-through'] &&
      !elems[0].matches(
        '[data-lock="true"],.lock,[data-group-ids],[data-text-guide],[data-stl],[data-bitmap-instance]',
      );

    return { canFit, count: elems.length, shapes, ...bbox };
  } catch (error) {
    console.error('Failed to measure the selection for the array', error);

    return { count: elems.length, shapes: [], ...unmeasured };
  }
};

const isValidCount = (value: null | number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1;

/** Forget the remembered values, as a page reload does. Exposed for tests. */
export const resetArraySessionConfig = (): void => {
  sessionConfig = null;
};

const parseSpacing = (text: string) => {
  const normalized = text.trim().replaceAll(',', '.');

  return PLAIN_NUMBER.test(normalized) ? Number(normalized) : Number.NaN;
};

const countTheme = {
  components: { InputNumber: { handleFontSize: 10, handleVisible: true, handleWidth: 28 } },
} as const;

const subscribeZoom = (refresh: () => void) => {
  const events = eventEmitterFactory.createEventEmitter('canvas');

  events.on('zoom-changed', refresh);

  return () => {
    events.off('zoom-changed', refresh);
  };
};

const spacingLabel = (mode: SpacingMode, label: string) => (
  <span className={styles['spacing-label']}>
    <svg aria-hidden fill="none" height="20" stroke="currentColor" viewBox="0 0 44 20" width="44">
      <path d="M1 9h14v10H1zM29 9h14v10H29z" fill="currentColor" fillOpacity="0.12" />
      <path d={mode === 'gap' ? 'M15 1v6m0-3h14m0-3v6' : 'M1 1v6m0-3h28m0-3v6'} strokeWidth="1.5" />
    </svg>
    {label}
  </span>
);

// The selector overlay follows the canvas origin, but its coordinates are in screen pixels.
const CenterMarker = ({ x, y }: Point) => {
  const zoom = useSyncExternalStore(subscribeZoom, () => workareaManager.zoomRatio);
  const overlay = document.getElementById('selectorParentGroup');

  if (!overlay) return null;

  return createPortal(
    <circle
      aria-hidden
      cx={x * zoom}
      cy={y * zoom}
      fill={SELECTION_COLOR}
      id="array-center-marker"
      pointerEvents="none"
      r={5}
      stroke={cssVariable('canvas-bed')}
      strokeWidth={2}
    />,
    overlay,
  );
};

const ArrayModal = ({ onClose }: { onClose: () => void }): React.JSX.Element => {
  const {
    alert: tAlert,
    beambox: { tool_panels: t },
    global: tGlobal,
  } = useI18n();
  const isMobile = useIsMobile();
  const unit = useStorageStore((state) => (state.isInch ? 'inch' : 'mm'));

  useNewShortcutsScope();

  // Configuration based on unit
  const config = useMemo(
    () =>
      ({
        inch: { default: 1, precision: 2, step: 0.1 },
        mm: { default: 20, precision: 2, step: 1 },
      })[unit],
    [unit],
  );

  // Measured once on open, before any preview is generated
  const [selection] = useState<SelectionInfo>(measureSelection);

  const [data, setData] = useState<ArrayData>(() => {
    if (sessionConfig?.unit === unit) return { ...sessionConfig.data };

    return {
      column: 3,
      dx: getDefaultSpacing(selection.width, unit, config.default),
      dy: getDefaultSpacing(selection.height, unit, config.default),
      row: 3,
    };
  });
  const [mode, setMode] = useState<ArrayMode>('rectangular');
  // Only flush edited coordinates on blur. Formatting an untouched picked
  // center in inches would otherwise round away its exact canvas position.
  const [editedCenter, setEditedCenter] = useState<string>();
  const [spacing, setSpacing] = useState<SpacingMode>('pitch');
  /** Columns takes focus only when the dialog opens, not each time the user switches back to it */
  const [hasSwitchedMode, setHasSwitchedMode] = useState(false);
  const [circular, setCircular] = useState<CircularData>(() => {
    const { boundary } = workareaManager;
    const toUnit = (px: number) => units.convertUnit(px / constant.dpmm, unit, 'mm');

    return {
      centerX: toUnit((boundary.minX + boundary.maxX) / 2),
      centerY: toUnit((boundary.minY + boundary.maxY) / 2),
      count: 8,
      endAngle: 360,
      rotateCopies: true,
      startAngle: 0,
    };
  });
  const [fitting, setFitting] = useState(false);
  const newSheet = (): SheetDimensions => ({
    gap: units.convertUnit(DEFAULT_GAP_MM, unit, 'mm', config.precision),
    height: null,
    margin: 0,
    width: null,
  });
  const [sheet, setSheet] = useState(newSheet);
  const [invalidAngle, setInvalidAngle] = useState('');
  const pitchPrecision = unit === 'inch' ? 4 : 3;
  const fit = fitting
    ? calculateSheetFit(
        sheet,
        units.convertUnit(selection.width / constant.dpmm, unit, 'mm'),
        units.convertUnit(selection.height / constant.dpmm, unit, 'mm'),
        pitchPrecision,
      )
    : null;
  const [isCreating, setIsCreating] = useState(false);
  const creatingRef = useRef(false);
  /** True while Confirm generates the result, so a paused preview does not stop it */
  const committingRef = useRef(false);
  const progressRef = useRef<((done: number, total: number) => void) | undefined>(undefined);

  // Save config to in-memory store on change
  useEffect(() => {
    if (data.dx !== null && data.dy !== null && isValidCount(data.column) && isValidCount(data.row)) {
      sessionConfig = { data, unit };
    }
  }, [data, unit]);

  const toPixel = useCallback((val: number) => units.convertUnit(val, 'mm', unit) * constant.dpmm, [unit]);

  const isCircular = mode === 'circular';
  const isColumnValid = isValidCount(data.column);
  const isRowValid = isValidCount(data.row);
  const isCircularCountValid = isValidCircularCount(circular.count);
  const angles = useMemo(
    () =>
      getCircularArrayAngles({
        count: circular.count ?? 0,
        endAngle: circular.endAngle,
        startAngle: circular.startAngle,
      }),
    [circular.count, circular.endAngle, circular.startAngle],
  );
  // Offsets are equally spaced. Any repeated placement implies that one of the
  // offsets is a whole turn back to the original, including on partial sweeps.
  const angleError =
    Math.abs(circular.endAngle - circular.startAngle) <= 1e-9
      ? t.array_angle_range_invalid
      : angles.some(isFullTurn)
        ? t.array_angle_overlap
        : undefined;
  const isAngleRangeValid = !angleError && !invalidAngle;
  const isSelectionMeasured = Number.isFinite(selection.width) && Number.isFinite(selection.height);
  const singleCell = !isCircular && data.column === 1 && data.row === 1;
  // With no per-copy rotation an orbit of radius zero simply redraws the
  // original. Ignore subpixel noise from SVG matrix round trips.
  const stationary =
    isCircular &&
    isSelectionMeasured &&
    !circular.rotateCopies &&
    Math.hypot(
      toPixel(circular.centerX) - selection.x - selection.width / 2,
      toPixel(circular.centerY) - selection.y - selection.height / 2,
    ) < 0.001;

  const areCountsValid = isCircular
    ? isCircularCountValid && isAngleRangeValid && isSelectionMeasured && !stationary
    : !singleCell && isColumnValid && isRowValid && data.dx !== null && data.dy !== null;
  const newObjects = !areCountsValid
    ? 0
    : selection.count * (isCircular ? circular.count! - 1 : data.column! * data.row! - 1);
  const volume = newObjects > COPY_LIMIT ? 'blocked' : newObjects > PREVIEW_LIMIT ? 'confirm' : 'normal';
  const isPreviewPaused = fitting || !areCountsValid || volume !== 'normal';
  const canConfirm = areCountsValid && volume !== 'blocked' && !isCreating;

  const circularParams = useMemo(
    () => ({
      angles,
      center: { x: toPixel(circular.centerX), y: toPixel(circular.centerY) },
      rotateCopies: circular.rotateCopies,
      selectionCenter: { x: selection.x + selection.width / 2, y: selection.y + selection.height / 2 },
    }),
    [angles, circular, selection, toPixel],
  );

  // Preview generation function
  const generatePreview = useCallback(async () => {
    if (!areCountsValid) return null;

    // a paused preview generates nothing; Confirm still creates the array
    if (isPreviewPaused && !committingRef.current) return null;

    if (isCircular) {
      return generateSelectedElementCircularArray(circularParams, {
        addToHistory: false,
        onProgress: progressRef.current,
      });
    }

    return generateSelectedElementArray(
      { dx: toPixel(data.dx!), dy: toPixel(data.dy!) },
      { column: data.column!, row: data.row! },
      { addToHistory: false, onProgress: progressRef.current },
    );
  }, [areCountsValid, circularParams, data, isCircular, isPreviewPaused, toPixel]);

  const { cancelPreview, commitPreview, handlePreview, previewEnabled, setPreviewEnabled } = usePreviewModal({
    generatePreview,
    key: 'array',
    selectionMode: 'all',
  });

  // Unified state updater
  const updateValue = (key: keyof ArrayData) => (val: null | number) => {
    setData((prev) => (prev[key] === val ? prev : { ...prev, [key]: val }));
  };

  const updateCircular = (key: 'centerX' | 'centerY' | 'count' | 'endAngle' | 'startAngle') => (val: null | number) => {
    setCircular((prev) => ({ ...prev, [key]: key === 'count' ? val : (val ?? 0) }));
  };

  const toDisplayUnit = useCallback((px: number) => units.convertUnit(px / constant.dpmm, unit, 'mm'), [unit]);

  const {
    isPicking,
    startPicking,
    stopPicking: stopPickingCenter,
  } = useCanvasPointPicker(({ x, y }) => {
    setCircular((prev) => ({ ...prev, centerX: toDisplayUnit(x), centerY: toDisplayUnit(y) }));
  });

  // Generate preview on mount and when data/unit/previewEnabled changes
  useEffect(() => {
    handlePreview();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [data, unit, previewEnabled, mode, circular, fitting]);

  const totalSize = useMemo(() => {
    if (!areCountsValid || !isSelectionMeasured) return null;

    const getRect = (): null | Rect => {
      if (!isCircular) {
        return {
          height: selection.height + (data.row! - 1) * toPixel(data.dy!),
          width: selection.width + (data.column! - 1) * toPixel(data.dx!),
          x: selection.x,
          y: selection.y,
        };
      }

      // each copy's own rotated box, as getBBox would report it, from the objects measured on open
      return getCircularArrayBounds({ ...circularParams, shapes: selection.shapes });
    };
    const rect = getRect();

    if (!rect) return null;

    const { height, width, x, y } = rect;
    const { boundary } = workareaManager;
    const epsilon = 1e-6;
    const isOutside =
      x < boundary.minX - epsilon ||
      y < boundary.minY - epsilon ||
      x + width > boundary.maxX + epsilon ||
      y + height > boundary.maxY + epsilon;
    const format = (px: number) => units.convertUnit(px / constant.dpmm, unit, 'mm').toFixed(config.precision);

    return {
      isOutside,
      text: sprintf(t.array_total_size, format(width), format(height), unit === 'inch' ? 'in' : 'mm'),
    };
  }, [
    areCountsValid,
    circularParams,
    config.precision,
    data,
    isCircular,
    isSelectionMeasured,
    selection,
    t,
    toPixel,
    unit,
  ]);

  const askToCreate = (): Promise<boolean> =>
    new Promise((resolve) => {
      alertCaller.popUp({
        // Same buttons as CONFIRM_CANCEL, but Cancel has focus when the question opens
        buttons: [
          { className: 'btn-default primary', label: tAlert.confirm, onClick: () => resolve(true) },
          {
            autoFocus: true,
            className: 'btn-default',
            isDismiss: true,
            label: tAlert.cancel,
            onClick: () => resolve(false),
          },
        ],
        id: 'array-confirm-copies',
        message: sprintf(t.array_confirm_copies, newObjects.toLocaleString()),
      });
    });

  const onConfirm = async () => {
    if (!canConfirm || creatingRef.current) return;

    creatingRef.current = true;
    setIsCreating(true);

    const isLarge = volume === 'confirm';
    const progressId = 'array-progress';

    if (isLarge && !(await askToCreate())) {
      creatingRef.current = false;
      setIsCreating(false);

      return;
    }

    try {
      if (isLarge) {
        await progressCaller.openSteppingProgress({ id: progressId, message: t.grid_array });
        progressRef.current = (done, total) => {
          progressCaller.update(progressId, { percentage: Math.round((done / total) * 100) });
        };
      }

      committingRef.current = true;

      const cmd = await commitPreview();

      if (cmd && !cmd.isEmpty()) {
        undoManager.addCommandToHistory(cmd);
        currentFileManager.setHasUnsavedChanges(true);
      }
    } catch (error) {
      console.error('Failed to create the array', error);
      // leave the dialog open with Create usable again, rather than stuck disabled
      creatingRef.current = false;
      setIsCreating(false);

      return;
    } finally {
      committingRef.current = false;
      progressRef.current = undefined;

      if (isLarge) progressCaller.popById(progressId);
    }

    close();
  };

  const close = () => {
    onClose();
    setMouseMode('select');
  };

  const onCancel = () => {
    cancelPreview();
    close();
  };

  // Render Helpers
  const renderField = (
    label: string,
    key: string,
    value: null | number,
    onChange: (val: null | number) => void,
    min: number,
    precision: number,
    {
      addon,
      autoFocus,
      error,
      max,
      step,
    }: { addon?: string; autoFocus?: boolean; error?: string; max?: number; step?: number } = {},
  ) => {
    const errorId = `array-${key}-error`;
    const isCount = precision === 0;
    const isCenter = key === 'center-x' || key === 'center-y';
    const isSpacing = key === 'dx' || key === 'dy';
    const isAngle = key === 'start-angle' || key === 'end-angle';
    // Validate the raw count before UnitInput clamps to a bound or rounds
    // on blur. A partial count (e.g. the first digit of 12) stays editable.
    const parseCount = (text: string) => {
      const count = Number(text);

      return /^\d+$/.test(text.trim()) && count >= min && count <= (max ?? Number.MAX_SAFE_INTEGER)
        ? count
        : Number.NaN;
    };

    return (
      <div className={classNames(styles['field-container'], { [styles['last-center']]: key === 'center-y' })} key={key}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor={`array-${key}`}>
            {label}
          </label>
          <UnitInput
            addonAfter={addon}
            allowExpression={isCount ? parseCount : isSpacing ? parseSpacing : isAngle || undefined}
            aria-describedby={error ? errorId : undefined}
            aria-invalid={error ? true : undefined}
            autoFocus={autoFocus}
            changeOnBlur={!isCenter || editedCenter === key}
            className={classNames(styles.input, { [styles.count]: isCount, [styles.spacing]: isSpacing })}
            data-testid={key}
            displayFractionDigits={isCount || isSpacing ? precision : undefined}
            fireOnChange
            id={`array-${key}`}
            inputMode={isCount ? 'numeric' : 'decimal'}
            max={max}
            min={min}
            onBlur={isCenter ? () => setEditedCenter(undefined) : isAngle ? () => setInvalidAngle('') : undefined}
            onChange={onChange}
            onInput={(text) => {
              if (isCenter) setEditedCenter(key);

              if (isCount && Number.isNaN(parseCount(text))) onChange(null);

              if ((isSpacing || key.startsWith('sheet-')) && !Number.isFinite(parseSpacing(text))) onChange(null);

              if (isAngle) setInvalidAngle(Number.isFinite(evaluateExpression(text.replaceAll(',', '.'))) ? '' : key);
            }}
            outOfRange={isCenter ? 'clamp' : undefined}
            precision={precision}
            status={error || invalidAngle === key ? 'error' : undefined}
            step={step ?? 1}
            theme={isCount ? countTheme : undefined}
            value={value}
          />
        </div>
        {error && (
          <div className={styles.error} id={errorId}>
            {error}
          </div>
        )}
      </div>
    );
  };

  // Only edits change the pitch. A negative gap represents overlap, down to a pitch of zero.
  const spacingField = (axis: 'X' | 'Y', key: 'dx' | 'dy', size: number) => {
    const offset = spacing === 'gap' ? toDisplayUnit(size) : 0;
    const pitch = data[key];

    return renderField(
      axis,
      key,
      pitch === null ? null : pitch - offset,
      (value) => updateValue(key)(value === null ? null : value + offset),
      -offset,
      pitchPrecision,
      { addon: unit, step: config.step },
    );
  };

  const sheetField = (label: string, key: keyof SheetDimensions) =>
    renderField(
      label,
      `sheet-${key}`,
      sheet[key],
      (val) => setSheet((prev) => ({ ...prev, [key]: val })),
      0,
      config.precision,
      { addon: unit, autoFocus: key === 'width', step: config.step },
    );

  // Session spacing can be smaller than a newly selected part. A box overlap is
  // advisory only, since the art may interlock or intentionally share an area.
  const overlap = (axis: string, count: null | number, size: number, pitch: number) => {
    if (!count || count < 2) return '';

    const amount = units.convertUnit((size - toPixel(pitch)) / constant.dpmm, unit, 'mm');

    if (!Number.isFinite(amount) || amount <= 1e-8) return '';

    const shown = Number(amount.toFixed(config.precision)) || `< ${10 ** -config.precision}`;

    return `${axis} ${shown} ${unit === 'inch' ? 'in' : 'mm'}`;
  };
  const overlapText =
    !isCircular && areCountsValid && isSelectionMeasured
      ? [overlap('X', data.column, selection.width, data.dx!), overlap('Y', data.row, selection.height, data.dy!)]
          .filter(Boolean)
          .join(' · ')
      : '';

  const displayAngle = (angle: number) => String(Number(angle.toFixed(4)));

  return (
    <DraggableModal
      className={styles.modal}
      defaultPosition={isMobile ? undefined : { x: 60, y: -60 }}
      footer={
        fitting ? (
          <div className={styles.footer}>
            <Button onClick={() => setFitting(false)}>{tGlobal.back}</Button>
            <Button
              disabled={!fit || fit.total < 2 || fit.total - 1 > COPY_LIMIT}
              onClick={() => {
                if (fit) {
                  setData(fit.data);
                  setFitting(false);
                }
              }}
              type="primary"
            >
              {tGlobal.apply}
            </Button>
          </div>
        ) : (
          <div className={styles.footer}>
            <Checkbox
              checked={previewEnabled}
              className={styles.checkbox}
              onChange={(e) => setPreviewEnabled(e.target.checked)}
            >
              {tGlobal.preview}
            </Checkbox>
            <div className={styles.buttons}>
              <Button onClick={onCancel}>{t.cancel}</Button>
              <Button aria-describedby="array-status" disabled={!canConfirm} onClick={onConfirm} type="primary">
                {t.create}
              </Button>
            </div>
          </div>
        )
      }
      mask
      maskClosable={false}
      onCancel={onCancel}
      open
      scrollableContent={isMobile}
      styles={{ mask: { background: 'transparent' } }}
      title={fitting ? t.array_fit : t.grid_array}
      width={isMobile ? 280 : 320}
      wrapClassName={isPicking ? styles.picking : undefined}
      xRef={isMobile ? 'center' : 'left'}
      yRef={isMobile ? 'center' : 'bottom'}
    >
      {fitting ? (
        <>
          {sheetField(tGlobal.width, 'width')}
          {sheetField(tGlobal.height, 'height')}
          {sheetField(t.array_fit_margin, 'margin')}
          {sheetField(t.array_fit_gap, 'gap')}
          <div aria-live="polite" className={styles.status} id="array-status">
            {fit && (
              <>
                <div className={styles['total-size']}>
                  {fit.data.column} × {fit.data.row} ·{' '}
                  {fit.total ? sprintf(t.array_fit_total, fit.total, fit.total - 1) : '0'}
                </div>
                <div>
                  {t.array_fit_remaining} {fit.remainingX} × {fit.remainingY} {unit}
                </div>
                {fit.total - 1 > COPY_LIMIT && <div className={styles.error}>{t.array_copy_limit}</div>}
              </>
            )}
          </div>
        </>
      ) : (
        <>
          <Segmented<ArrayMode>
            aria-label={t.grid_array}
            block
            className={styles.mode}
            data-testid="array-mode"
            onChange={(value) => {
              stopPickingCenter();
              setHasSwitchedMode(true);
              setMode(value);
            }}
            options={[
              { label: t.array_rectangular, value: 'rectangular' },
              { label: t.array_circular, value: 'circular' },
            ]}
            value={mode}
          />
          {isCircular ? (
            <>
              {previewEnabled && !isPreviewPaused && <CenterMarker {...circularParams.center} />}
              {renderField(
                t.array_count,
                'count',
                circular.count,
                updateCircular('count'),
                CIRCULAR_ARRAY_MIN_COUNT,
                0,
                {
                  error: isCircularCountValid ? undefined : t.array_circular_count_invalid,
                  max: CIRCULAR_ARRAY_MAX_COUNT,
                },
              )}
              {renderField(
                t.array_center_x,
                'center-x',
                circular.centerX,
                updateCircular('centerX'),
                Number.MIN_SAFE_INTEGER,
                config.precision,
                { addon: unit, step: config.step },
              )}
              {renderField(
                t.array_center_y,
                'center-y',
                circular.centerY,
                updateCircular('centerY'),
                Number.MIN_SAFE_INTEGER,
                config.precision,
                { addon: unit, step: config.step },
              )}
              <div className={styles.pick}>
                <Button
                  aria-pressed={isPicking}
                  className={classNames(styles['pick-button'], { [styles.active]: isPicking })}
                  data-testid="array-pick-center"
                  onClick={isPicking ? stopPickingCenter : startPicking}
                  size="small"
                  type="link"
                >
                  {t.array_pick_center}
                </Button>
              </div>
              {isPicking && (
                <div aria-live="polite" className={styles['pick-hint']} data-testid="array-picking-hint">
                  {t.array_picking_hint}
                </div>
              )}
              {renderField(
                t.array_start_angle,
                'start-angle',
                circular.startAngle,
                updateCircular('startAngle'),
                Number.MIN_SAFE_INTEGER,
                2,
                { addon: '°' },
              )}
              {renderField(
                t.array_end_angle,
                'end-angle',
                circular.endAngle,
                updateCircular('endAngle'),
                Number.MIN_SAFE_INTEGER,
                2,
                { addon: '°', error: angleError },
              )}
              {areCountsValid && angles.length > 0 && (
                <div className={styles['pick-hint']} data-testid="array-step">
                  {sprintf(
                    t.array_step_summary,
                    displayAngle(angles[0]),
                    displayAngle(circular.startAngle + angles[angles.length - 1]),
                  )}
                </div>
              )}
              <Checkbox
                checked={circular.rotateCopies}
                data-testid="array-rotate-copies"
                onChange={(e) => setCircular((prev) => ({ ...prev, rotateCopies: e.target.checked }))}
              >
                {t.array_rotate_copies}
              </Checkbox>
            </>
          ) : (
            <>
              <div className={styles['section-header']}>
                <span className={styles['section-title']}>{t.array_dimension}</span>
                <div className={styles.line} />
              </div>
              {renderField(t.columns, 'column', data.column, updateValue('column'), 1, 0, {
                autoFocus: !hasSwitchedMode,
                error: isColumnValid ? undefined : t.array_count_invalid,
              })}
              {renderField(t.rows, 'row', data.row, updateValue('row'), 1, 0, {
                error: isRowValid ? undefined : t.array_count_invalid,
              })}

              <Segmented<SpacingMode>
                aria-label={t.array_interval}
                block
                className={styles.mode}
                data-testid="array-spacing"
                onChange={setSpacing}
                options={[
                  { label: spacingLabel('pitch', t.array_interval), value: 'pitch' },
                  { disabled: !isSelectionMeasured, label: spacingLabel('gap', t.array_fit_gap), value: 'gap' },
                ]}
                value={spacing}
              />
              {spacingField('X', 'dx', selection.width)}
              {spacingField('Y', 'dy', selection.height)}
              {selection.canFit && (
                <div className={styles.pick}>
                  <Button
                    className={styles['pick-button']}
                    onClick={() => {
                      setHasSwitchedMode(true);
                      setSheet(newSheet());
                      setFitting(true);
                    }}
                    size="small"
                    type="link"
                  >
                    {t.array_fit}
                  </Button>
                </div>
              )}
            </>
          )}
          <div aria-live="polite" className={styles.status} data-testid="array-status" id="array-status">
            {singleCell && <div className={styles.error}>{sprintf(t.array_fit_total, 1, 0)}</div>}
            {stationary && <div className={styles.error}>{t.array_stationary}</div>}
            {totalSize && <div className={styles['total-size']}>{totalSize.text}</div>}
            {overlapText && (
              <div className={styles['overlap-note']} data-testid="array-overlap">
                {t.array_overlap} {overlapText}
              </div>
            )}
            {totalSize?.isOutside && <div className={styles.error}>{t.array_outside_workarea}</div>}
            {volume === 'confirm' && <div className={styles.hint}>{t.array_preview_limit}</div>}
            {volume === 'blocked' && <div className={styles.error}>{t.array_copy_limit}</div>}
          </div>
        </>
      )}
    </DraggableModal>
  );
};

export const showArrayModal = (): void => {
  const id = 'array-modal';

  if (isIdExist(id)) return;

  addDialogComponent(id, <ArrayModal onClose={() => popDialogById(id)} />);
};

export default ArrayModal;
