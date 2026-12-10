import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button, Checkbox } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import constant from '@core/app/actions/beambox/constant';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import progressCaller from '@core/app/actions/progress-caller';
import { setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import undoManager from '@core/app/svgedit/history/undoManager';
import { generateSelectedElementArray } from '@core/app/svgedit/operations/clipboard';
import selectionManager from '@core/app/svgedit/selection';
import { getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import workareaManager from '@core/app/svgedit/workarea';
import DraggableModal from '@core/app/widgets/DraggableModal';
import UnitInput from '@core/app/widgets/UnitInput';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import usePreviewModal from '@core/helpers/hooks/usePreviewModal';
import type { DisplayUnit } from '@core/helpers/units';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';

import styles from './ArrayModal.module.scss';

interface ArrayData {
  /** null while the field holds no number */
  column: null | number;
  dx: number;
  dy: number;
  /** null while the field holds no number */
  row: null | number;
}

interface SelectionInfo {
  /** Number of selected top-level objects (a multi-selection counts each object, a group once) */
  count: number;
  height: number;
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

/** Union bbox of the selection in canvas coordinates, transforms and rotation included */
const measureSelection = (): SelectionInfo => {
  const unmeasured = { height: Number.NaN, width: Number.NaN, x: Number.NaN, y: Number.NaN };
  let elems: SVGGraphicsElement[] = [];

  try {
    elems = (selectionManager.getSelectedElements(true) ?? []) as SVGGraphicsElement[];

    if (!elems.length) return { count: 0, ...unmeasured };

    return { count: elems.length, ...getBBoxFromElements(elems, { ignoreRotation: false }) };
  } catch (error) {
    console.error('Failed to measure the selection for the array', error);

    return { count: elems.length, ...unmeasured };
  }
};

const isValidCount = (value: null | number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1;

/** Forget the remembered values, as a page reload does. Exposed for tests. */
export const resetArraySessionConfig = (): void => {
  sessionConfig = null;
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
  const [isCreating, setIsCreating] = useState(false);
  const creatingRef = useRef(false);
  /** True while Confirm generates the result, so a paused preview does not stop it */
  const committingRef = useRef(false);
  const progressRef = useRef<((done: number, total: number) => void) | undefined>(undefined);

  // Save config to in-memory store on change
  useEffect(() => {
    sessionConfig = { data, unit };
  }, [data, unit]);

  const isColumnValid = isValidCount(data.column);
  const isRowValid = isValidCount(data.row);
  const areCountsValid = isColumnValid && isRowValid;
  const newObjects = areCountsValid ? selection.count * (data.column! * data.row! - 1) : 0;
  const volume = newObjects > COPY_LIMIT ? 'blocked' : newObjects > PREVIEW_LIMIT ? 'confirm' : 'normal';
  const isPreviewPaused = !areCountsValid || volume !== 'normal';
  const canConfirm = areCountsValid && volume !== 'blocked' && !isCreating;

  const toPixel = useCallback((val: number) => units.convertUnit(val, 'mm', unit) * constant.dpmm, [unit]);

  // Preview generation function
  const generatePreview = useCallback(async () => {
    if (!areCountsValid) return null;

    // a paused preview generates nothing; Confirm still creates the array
    if (isPreviewPaused && !committingRef.current) return null;

    return generateSelectedElementArray(
      { dx: toPixel(data.dx), dy: toPixel(data.dy) },
      { column: data.column!, row: data.row! },
      { addToHistory: false, onProgress: progressRef.current },
    );
  }, [areCountsValid, data, isPreviewPaused, toPixel]);

  const { cancelPreview, commitPreview, handlePreview, previewEnabled, setPreviewEnabled } = usePreviewModal({
    generatePreview,
    key: 'array',
    selectionMode: 'all',
  });

  // Unified state updater
  const updateValue = (key: keyof ArrayData) => (val: null | number) => {
    const isCountField = key === 'column' || key === 'row';

    setData((prev) => ({ ...prev, [key]: isCountField ? val : (val ?? 0) }));
  };

  // Generate preview on mount and when data/unit/previewEnabled changes
  useEffect(() => {
    handlePreview();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [data, unit, previewEnabled]);

  const totalSize = useMemo(() => {
    if (!areCountsValid || !Number.isFinite(selection.width) || !Number.isFinite(selection.height)) return null;

    const width = selection.width + (data.column! - 1) * toPixel(data.dx);
    const height = selection.height + (data.row! - 1) * toPixel(data.dy);
    const { boundary } = workareaManager;
    const epsilon = 1e-6;
    const isOutside =
      selection.x < boundary.minX - epsilon ||
      selection.y < boundary.minY - epsilon ||
      selection.x + width > boundary.maxX + epsilon ||
      selection.y + height > boundary.maxY + epsilon;
    const format = (px: number) => units.convertUnit(px / constant.dpmm, unit, 'mm').toFixed(config.precision);

    return {
      isOutside,
      text: sprintf(t.array_total_size, format(width), format(height), unit === 'inch' ? 'in' : 'mm'),
    };
  }, [areCountsValid, config.precision, data, selection, t, toPixel, unit]);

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
    key: keyof ArrayData,
    min: number,
    precision: number,
    { addon, autoFocus, error, step }: { addon?: string; autoFocus?: boolean; error?: string; step?: number } = {},
  ) => {
    const errorId = `array-${key}-error`;

    return (
      <div className={styles['field-container']} key={key}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor={`array-${key}`}>
            {label}
          </label>
          <UnitInput
            addonAfter={addon}
            aria-describedby={error ? errorId : undefined}
            aria-invalid={error ? true : undefined}
            autoFocus={autoFocus}
            className={styles.input}
            data-testid={key}
            id={`array-${key}`}
            min={min}
            onChange={updateValue(key)}
            precision={precision}
            status={error ? 'error' : undefined}
            step={step}
            type="number"
            value={data[key] ?? undefined}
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

  return (
    <DraggableModal
      className={styles.modal}
      defaultPosition={isMobile ? undefined : { x: 60, y: -60 }}
      footer={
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
      }
      mask
      maskClosable={false}
      onCancel={onCancel}
      open
      styles={{ mask: { background: 'transparent' } }}
      title={t.grid_array}
      width={280}
      xRef={isMobile ? 'center' : 'left'}
      yRef={isMobile ? 'center' : 'bottom'}
    >
      <div className={styles['section-header']}>
        <span className={styles['section-title']}>{t.array_dimension}</span>
        <div className={styles.line} />
      </div>
      {renderField(t.columns, 'column', 1, 0, {
        autoFocus: true,
        error: isColumnValid ? undefined : t.array_count_invalid,
      })}
      {renderField(t.rows, 'row', 1, 0, { error: isRowValid ? undefined : t.array_count_invalid })}

      <div className={styles['section-header']}>
        <span className={styles['section-title']}>{t.array_interval}</span>
        <div className={styles.line} />
      </div>
      {renderField('X', 'dx', 0, config.precision, { addon: unit, step: config.step })}
      {renderField('Y', 'dy', 0, config.precision, { addon: unit, step: config.step })}
      <div aria-live="polite" className={styles.status} data-testid="array-status" id="array-status">
        {totalSize && (
          <div className={classNames(styles['total-size'], { [styles.error]: totalSize.isOutside })}>
            {totalSize.text}
          </div>
        )}
        {totalSize?.isOutside && <div className={styles.error}>{t.array_outside_workarea}</div>}
        {volume === 'confirm' && <div className={styles.hint}>{t.array_preview_limit}</div>}
        {volume === 'blocked' && <div className={styles.error}>{t.array_copy_limit}</div>}
      </div>
    </DraggableModal>
  );
};

export const showArrayModal = (): void => {
  const id = 'array-modal';

  if (isIdExist(id)) return;

  addDialogComponent(id, <ArrayModal onClose={() => popDialogById(id)} />);
};

export default ArrayModal;
