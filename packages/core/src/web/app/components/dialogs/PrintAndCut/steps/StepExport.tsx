import React, { useState } from 'react';

import { ExportOutlined } from '@ant-design/icons';
import { Alert, Button, Switch } from 'antd';

import useI18n from '@core/helpers/useI18n';

import styles from '../index.module.scss';
import { usePrintAndCutStore } from '../store';
import { exportPrintAndCutPdf } from '../utils/exportPdf';

const StepExport = (): React.JSX.Element => {
  const { print_and_cut: t } = useI18n();
  const [isFailed, setIsFailed] = useState(false);
  // in the store so the dialog footer blocks navigation while exporting
  const isExporting = usePrintAndCutStore((state) => state.isProcessing);
  const pdfExported = usePrintAndCutStore((state) => state.pdfExported);
  const setIsProcessing = usePrintAndCutStore((state) => state.setIsProcessing);
  const setPdfExported = usePrintAndCutStore((state) => state.setPdfExported);
  const whiteMarkBase = usePrintAndCutStore((state) => state.whiteMarkBase);
  const setWhiteMarkBase = usePrintAndCutStore((state) => state.setWhiteMarkBase);

  const handleExport = async () => {
    if (usePrintAndCutStore.getState().isProcessing) return;

    setIsProcessing(true);
    setIsFailed(false);
    try {
      // a cancelled save leaves the emphasis as it was
      if (await exportPrintAndCutPdf()) setPdfExported(true);
    } catch (error) {
      console.error('Failed to export the Print and Cut PDF', error);
      setIsFailed(true);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className={styles.content}>
      <div className={styles.desc}>{t.step_export_desc}</div>
      <div className={styles.row}>
        <span className={styles.label}>{t.white_mark_base}</span>
        <Switch checked={whiteMarkBase} onChange={setWhiteMarkBase} />
      </div>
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
