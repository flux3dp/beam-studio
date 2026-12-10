import React, { use } from 'react';

import { DownloadOutlined, UploadOutlined } from '@ant-design/icons';

import { ItemType, Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import useI18n from '@core/helpers/useI18n';

import styles from './MonitorTabExtraContent.module.scss';

const MonitorTabExtraContent = (): React.ReactNode => {
  const lang = useI18n();
  const { currentPath, highlightedItem, mode, onDownload, showUploadDialog } = use(MonitorContext);

  if (mode !== Mode.FILE) {
    return null;
  }

  const canDownload = highlightedItem?.type === ItemType.FILE;
  const canUpload = currentPath.length > 0;

  return (
    <>
      <button
        aria-label={lang.monitor.upload}
        className={styles.btn}
        disabled={!canUpload}
        onClick={showUploadDialog}
        title={lang.monitor.upload}
        type="button"
      >
        <UploadOutlined />
      </button>
      <button
        aria-label={lang.monitor.download}
        className={styles.btn}
        disabled={!canDownload}
        onClick={onDownload}
        title={lang.monitor.download}
        type="button"
      >
        <DownloadOutlined />
      </button>
    </>
  );
};

export default MonitorTabExtraContent;
