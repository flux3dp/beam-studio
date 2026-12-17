import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button, Checkbox } from 'antd';
import { sprintf } from 'sprintf-js';

import constant from '@core/app/actions/beambox/constant';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import undoManager from '@core/app/svgedit/history/undoManager';
import Select from '@core/app/widgets/AntdSelect';
import DraggableModal from '@core/app/widgets/DraggableModal';
import UnitInput from '@core/app/widgets/UnitInput';
import offsetElements, { type InwardLoss } from '@core/helpers/clipper/offset';
import type { CornerType, OffsetMode } from '@core/helpers/clipper/offset/constants';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import usePreviewModal from '@core/helpers/hooks/usePreviewModal';
import type { DisplayUnit } from '@core/helpers/units';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';

import styles from './OffsetModal.module.scss';

interface OffsetData {
  cornerType: CornerType;
  distances: Record<OffsetMode, null | number>;
  mode: OffsetMode;
}

const unitSettings: Record<DisplayUnit, { precision: number }> = {
  inch: { precision: 2 },
  mm: { precision: 2 },
};

const defaultDistances: Record<DisplayUnit, Record<OffsetMode, number>> = {
  inch: { expand: 0.002, inward: 0.2, outward: 0.2, shrink: 0.002 },
  mm: { expand: 0.05, inward: 3, outward: 3, shrink: 0.05 },
};

// In-memory storage for offset config (persists across modal open/close, resets on page reload).
// Distances are stored in the unit active at save time; discarded if the unit changes.
let sessionConfig: null | { data: OffsetData; unit: DisplayUnit } = null;

interface Props {
  onClose: () => void;
}

const OffsetModal = ({ onClose }: Props): React.JSX.Element => {
  const {
    beambox: { tool_panels: lang },
    global: tGlobal,
    unit_input: tInput,
  } = useI18n();
  const unit = useStorageStore((state) => (state.isInch ? 'inch' : 'mm'));
  const { precision } = useMemo(() => unitSettings[unit], [unit]);
  const isMobile = useIsMobile();

  useNewShortcutsScope();

  const [data, setData] = useState<OffsetData>(() =>
    sessionConfig?.unit === unit
      ? sessionConfig.data
      : { cornerType: 'round', distances: { ...defaultDistances[unit] }, mode: 'outward' },
  );

  const distanceMm = +units.convertUnit(data.distances[data.mode] ?? 0, 'mm', unit).toFixed(2);
  const validDistance = distanceMm > 0;

  // Save config to in-memory store on change
  useEffect(() => {
    if (validDistance) sessionConfig = { data, unit };
  }, [data, unit, validDistance]);

  const [loss, setLoss] = useState<InwardLoss | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const active = useRef(true);
  const previewOn = useRef(false);
  const confirming = useRef(false);
  const key = JSON.stringify([unit, data.mode, data.cornerType, data.distances[data.mode]]);
  const current = useRef(key);
  const approved = useRef<InwardLoss | null>(null);

  const generatePreview = useCallback(async () => {
    if (!validDistance || !active.current || (!previewOn.current && !confirming.current)) return null;

    const { cornerType, mode } = data;
    const isPreview = previewOn.current;

    setBusy(true);
    try {
      return await offsetElements(mode, distanceMm * constant.dpmm, cornerType, undefined, {
        acceptResult: (result) => {
          if (!active.current || current.current !== key || previewOn.current !== isPreview) return false;

          setLoss(result);

          if (!result) return true;

          if (result.missing.length === result.total) return false;

          // A preview is reversible. With preview off, stop before inserting until this exact subset is approved.
          const prior = approved.current;

          return (
            isPreview ||
            Boolean(
              prior &&
                prior.total === result.total &&
                prior.contours === result.contours &&
                prior.missing.length === result.missing.length &&
                result.missing.every(
                  (label, index) =>
                    label === prior.missing[index] && result.missingIndices[index] === prior.missingIndices[index],
                ),
            )
          );
        },
        addToHistory: false,
      });
    } finally {
      if (active.current) setBusy(false);
    }
  }, [data, distanceMm, key, validDistance]);

  const { cancelPreview, commitPreview, handlePreview, previewEnabled, setPreviewEnabled } = usePreviewModal({
    generatePreview,
    key: 'offset',
    selectionMode: 'inserted',
  });

  useEffect(() => {
    active.current = true;

    return () => {
      active.current = false;
    };
  }, []);

  useEffect(() => {
    current.current = key;
    previewOn.current = previewEnabled;
    approved.current = null;
    setLoss(null);
    void handlePreview();
  }, [handlePreview, key, previewEnabled]);

  const close = () => {
    onClose();
    setMouseMode('select');
  };

  const onOk = async () => {
    if (!validDistance || busy || submitting) return;

    confirming.current = true;
    approved.current = loss;
    setSubmitting(true);
    try {
      const cmd = await commitPreview();

      if (!cmd || cmd.isEmpty() || !active.current) return;

      undoManager.addCommandToHistory(cmd);
      currentFileManager.setHasUnsavedChanges(true);
      close();
    } finally {
      confirming.current = false;

      if (active.current) setSubmitting(false);
    }
  };

  const handleCancel = () => {
    active.current = false;
    cancelPreview();
    close();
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
            disabled={submitting}
            onChange={(e) => setPreviewEnabled(e.target.checked)}
          >
            {tGlobal.preview}
          </Checkbox>
          <div className={styles.buttons}>
            <Button onClick={handleCancel}>{lang.cancel}</Button>
            <Button
              disabled={!validDistance || busy || submitting || Boolean(loss && loss.missing.length === loss.total)}
              onClick={onOk}
              type="primary"
            >
              {loss && loss.missing.length < loss.total
                ? `${lang._offset.create_available} (${loss.contours})`
                : lang.create}
            </Button>
          </div>
        </div>
      }
      maskClosable={false}
      onCancel={handleCancel}
      open
      title={lang.offset}
      width={350}
      xRef={isMobile ? 'center' : 'left'}
      yRef={isMobile ? 'center' : 'bottom'}
    >
      <div className={styles.field}>
        <span className={styles.label}>{lang._offset.direction}</span>
        <Select
          className={styles.select}
          disabled={submitting}
          onChange={(val: OffsetMode) => setData((prev) => ({ ...prev, mode: val }))}
          options={[
            { label: lang._offset.outward, value: 'outward' },
            { label: lang._offset.inward, value: 'inward' },
          ]}
          popupMatchSelectWidth={false}
          value={data.mode}
        />
      </div>
      <div className={styles.field}>
        <span className={styles.label}>{lang._offset.corner_type}</span>
        <Select
          className={styles.select}
          data-testid="offset-corner"
          disabled={submitting}
          onChange={(val) => setData((prev) => ({ ...prev, cornerType: val }))}
          options={[
            { label: lang._offset.round, value: 'round' },
            { label: lang._offset.sharp, value: 'sharp' },
          ]}
          popupMatchSelectWidth={false}
          value={data.cornerType}
        />
      </div>
      <div className={styles.divider} />
      <div className={styles.field}>
        <span className={styles.label}>{lang._offset.dist}</span>
        <UnitInput
          addonAfter={unit}
          className={styles.input}
          data-testid="offset-distance"
          disabled={submitting}
          fireOnChange
          min={0}
          onChange={(dist) => {
            setData((prev) => ({ ...prev, distances: { ...prev.distances, [prev.mode]: dist } }));
          }}
          onInput={(raw) => {
            // InputNumber parses an empty draft as NaN, so onChange may never run.
            if (!raw.trim()) setData((prev) => ({ ...prev, distances: { ...prev.distances, [prev.mode]: null } }));
          }}
          precision={precision}
          type="number"
          value={data.distances[data.mode]}
        />
      </div>
      {!validDistance && (
        <div className={styles.loss} role="alert">
          {tInput.positive_size}
        </div>
      )}
      {loss && (
        <div className={styles.loss} role="status">
          <strong>{sprintf(lang._offset.missing_inward, loss.missing.length, loss.total)}</strong>
          <div>{loss.missing.join(' · ')}</div>
        </div>
      )}
    </DraggableModal>
  );
};

export const showOffsetModal = (): void => {
  const id = 'offset-modal';

  if (isIdExist(id)) return;

  addDialogComponent(id, <OffsetModal onClose={() => popDialogById(id)} />);
};

export default OffsetModal;
