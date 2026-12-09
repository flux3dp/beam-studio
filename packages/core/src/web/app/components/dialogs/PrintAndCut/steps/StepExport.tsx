import React, { useRef, useState } from 'react';

import { ExportOutlined } from '@ant-design/icons';
import { Alert, Button, Switch } from 'antd';

import ColorPicker from '@core/app/widgets/ColorPicker';
import { getLuma } from '@core/helpers/image/luma';
import useI18n from '@core/helpers/useI18n';

import { DEFAULT_MARK_BASE_COLOR } from '../constants';
import styles from '../index.module.scss';
import { usePrintAndCutStore } from '../store';
import { exportPrintAndCutPdf } from '../utils/exportPdf';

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
  const [isExporting, setIsExporting] = useState(false);
  const markBaseColor = usePrintAndCutStore((state) => state.markBaseColor);
  const setMarkBaseColor = usePrintAndCutStore((state) => state.setMarkBaseColor);
  // the color the switch brings back: turning the base off must not lose the pick
  const lastColorRef = useRef(DEFAULT_MARK_BASE_COLOR);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await exportPrintAndCutPdf();
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className={styles.content}>
      <div className={styles.desc}>{t.step_export_desc}</div>
      <div className={styles.row}>
        <span className={styles.label}>{t.mark_base}</span>
        <Switch
          checked={Boolean(markBaseColor)}
          onChange={(checked) => {
            if (markBaseColor) lastColorRef.current = markBaseColor;

            setMarkBaseColor(checked ? lastColorRef.current : null);
          }}
        />
      </div>
      {markBaseColor && (
        <div className={styles.row}>
          <span className={styles.label}>{tColor}</span>
          <ColorPicker colorPresets={MARK_BASE_PRESETS} initColor={markBaseColor} onChange={setMarkBaseColor} />
        </div>
      )}
      {markBaseColor && isMarkBaseTooDark(markBaseColor) && (
        <Alert className={styles.row} message={t.mark_base_low_contrast} showIcon type="warning" />
      )}
      <Button block icon={<ExportOutlined />} loading={isExporting} onClick={handleExport} type="primary">
        {t.export_pdf}
      </Button>
    </div>
  );
};

export default StepExport;
