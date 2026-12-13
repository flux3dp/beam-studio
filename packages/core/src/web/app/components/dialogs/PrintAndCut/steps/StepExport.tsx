import React, { useState } from 'react';

import { ExportOutlined } from '@ant-design/icons';
import { Alert, Button, Switch } from 'antd';

import ColorPicker from '@core/app/widgets/ColorPicker';
import { getLuma } from '@core/helpers/image/luma';
import useI18n from '@core/helpers/useI18n';

import styles from '../index.module.scss';
import { usePrintAndCutStore } from '../store';
import { exportPrintAndCutPdf } from '../utils/exportPdf';
import type { MarkBase } from '../utils/markBase';
import { setMarkBase, useMarkBase } from '../utils/markBase';

/**
 * Darkest base (gray level, 0–255) the black marks are trusted on. The blob
 * detector thresholds from 10 to 200 and a printed black sits around 30–60, so
 * mid gray leaves the mark separable at about half of the thresholds. A screen
 * color, not what the camera sees (ink, exposure): tune against real sheets.
 */
const MARK_BASE_MIN_LUMA = 128;

/**
 * Whether the black marks may be lost on a base of this color
 * @param color `#rrggbb`, as the color picker emits it
 */
const isMarkBaseTooDark = (color: string): boolean => {
  const value = Number.parseInt(color.slice(1), 16);

  // rounded: the weights do not sum to exactly 1 in floating point, so the darkest preset would read 127.99…
  return Math.round(getLuma(value >> 16, (value >> 8) & 0xff, value & 0xff)) < MARK_BASE_MIN_LUMA;
};

const MARK_BASE_PRESET_COUNT = 10;

/** Evenly spaced grays from white down to the darkest base that raises no warning */
const MARK_BASE_PRESETS = Array.from({ length: MARK_BASE_PRESET_COUNT }, (_, i) => {
  const level = Math.round(255 - (i * (255 - MARK_BASE_MIN_LUMA)) / (MARK_BASE_PRESET_COUNT - 1));

  return `#${level.toString(16).padStart(2, '0').repeat(3)}`;
});

const StepExport = (): React.JSX.Element => {
  const {
    beambox: {
      layer_color_config_panel: { color: tColor },
    },
    print_and_cut: t,
  } = useI18n();
  const [isFailed, setIsFailed] = useState(false);
  // in the store so the dialog footer blocks navigation while exporting
  const isExporting = usePrintAndCutStore((state) => state.isProcessing);
  const pdfExported = usePrintAndCutStore((state) => state.pdfExported);
  const setIsProcessing = usePrintAndCutStore((state) => state.setIsProcessing);
  const setPdfExported = usePrintAndCutStore((state) => state.setPdfExported);
  const markBase = useMarkBase();

  // The base is printed on the sheet, so a change asks for the export again. It lives in the app
  // storage rather than the store, so the store's own invalidation does not see it.
  const changeMarkBase = (next: MarkBase) => {
    if (next.enabled !== markBase.enabled || next.color !== markBase.color) setPdfExported(false);

    setMarkBase(next);
  };

  const handleExport = async () => {
    if (usePrintAndCutStore.getState().isProcessing) return;

    setIsProcessing(true);
    setIsFailed(false);

    const sheet = usePrintAndCutStore.getState();

    try {
      // The user can close this dialog or change the mark base while the file dialog is open.
      if ((await exportPrintAndCutPdf()) && usePrintAndCutStore.getState() === sheet) setPdfExported(true);
    } catch (error) {
      console.error('Failed to export the Print and Cut PDF', error);
      setIsFailed(true);
    } finally {
      // Fresh runs collect a new snapshot array. Never unlock a new run's pending operation.
      if (usePrintAndCutStore.getState().printingContentsElements === sheet.printingContentsElements) {
        setIsProcessing(false);
      }
    }
  };

  return (
    <div className={styles.content}>
      <div className={styles.desc}>{t.step_export_desc}</div>
      <div className={styles.row}>
        <span className={styles.label}>{t.mark_base}</span>
        <Switch checked={markBase.enabled} onChange={(enabled) => changeMarkBase({ ...markBase, enabled })} />
      </div>
      {markBase.enabled && (
        <div className={styles.row}>
          <span className={styles.label}>{tColor}</span>
          <ColorPicker
            colorPresets={MARK_BASE_PRESETS}
            initColor={markBase.color}
            onChange={(color) => changeMarkBase({ ...markBase, color })}
          />
        </div>
      )}
      {markBase.enabled && isMarkBaseTooDark(markBase.color) && (
        <Alert className={styles.row} message={t.mark_base_low_contrast} showIcon type="warning" />
      )}
      {/* the sole primary action until the sheet is exported; Next takes over after */}
      <Button
        aria-busy={isExporting}
        block
        icon={<ExportOutlined />}
        loading={isExporting}
        onClick={handleExport}
        type={pdfExported ? 'default' : 'primary'}
      >
        {t.export_pdf}
      </Button>
      {isFailed && <Alert message={t.export_pdf_failed} showIcon type="error" />}
    </div>
  );
};

export default StepExport;
