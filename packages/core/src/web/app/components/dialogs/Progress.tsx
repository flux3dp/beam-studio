import React, { use, useEffect } from 'react';

import { Progress as AntdProgress, Modal } from 'antd';

import Tips from '@core/app/components/dialogs/Tips';
import { AlertProgressContext } from '@core/app/contexts/AlertProgressContext';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';
import type { IProgressDialog } from '@core/interfaces/IProgress';

import { HideProgressBlock, useHideProgress } from './HideProgress';
import styles from './Progress.module.scss';

interface ProgressProps {
  data: IProgressDialog;
  /** False while another alert or progress is above this one */
  isTopmost?: boolean;
}

const Progress = ({ data, isTopmost = true }: ProgressProps): React.JSX.Element => {
  const lang = useI18n();
  const isMobile = useIsMobile();
  const { popById } = use(AlertProgressContext);
  const { caption, id, key, message, onCancel, percentage, progressKey, timeout } = data;
  const hideState = useHideProgress(data);

  useEffect(() => {
    if (timeout) {
      setTimeout(() => popById(id!), timeout);
    }
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  const renderMessage = (): React.JSX.Element => {
    if (typeof message === 'string') {
      return <div className="message" dangerouslySetInnerHTML={{ __html: message }} />;
    }

    return <div className="message">{message}</div>;
  };

  return (
    <Modal
      cancelText={lang.alert.cancel}
      centered
      closable={false}
      // A Cancel button that only hides the dialog reads as "stopped" while the work (a firmware
      // upload, a calibration cut) carries on, so it is offered only when the caller can cancel.
      footer={onCancel ? undefined : null}
      key={`${key}-${id}`}
      maskClosable={false}
      okButtonProps={{ style: { display: 'none' } }}
      onCancel={() => {
        // Without a real cancel, Esc must not make the bar disappear: it only offers Hide Progress
        if (hideState.canHide) {
          hideState.handleEscape();

          return;
        }

        popById(id!);
        onCancel?.();
      }}
      open
      style={{
        minWidth: isMobile ? window.innerWidth - 40 : 520,
      }}
      title={caption}
      width={isMobile ? window.innerWidth - 40 : 520}
    >
      {renderMessage()}
      <AntdProgress
        className={styles.progress}
        key={progressKey}
        percent={Number(Number(percentage).toFixed(2))}
        status="active"
        strokeColor={{ '0%': '#108ee9', '100%': '#87d068' }}
      />
      {data.showTips && <Tips />}
      <HideProgressBlock align="end" data={data} isTopmost={isTopmost} state={hideState} />
    </Modal>
  );
};

export default Progress;
