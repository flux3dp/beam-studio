import React, { use, useEffect, useState } from 'react';

import { Modal } from 'antd';
import { SpinLoading } from 'antd-mobile';

import Tips from '@core/app/components/dialogs/Tips';
import { AlertProgressContext } from '@core/app/contexts/AlertProgressContext';
import useI18n from '@core/helpers/useI18n';
import type { IProgressDialog } from '@core/interfaces/IProgress';

import styles from './AlertAndProgress.module.scss';

const SLOW_HINT_DELAY = 10000;

const NonStopProgress = ({ data }: { data: IProgressDialog }): React.JSX.Element => {
  const lang = useI18n();
  const { popById } = use(AlertProgressContext);
  const { caption, id, key, onCancel, timeout } = data;
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    if (timeout) {
      setTimeout(() => popById(id), timeout);
    }
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_HINT_DELAY);

    return () => clearTimeout(timer);
  }, []);

  return (
    <Modal
      cancelButtonProps={onCancel ? undefined : { style: { display: 'none' } }}
      cancelText={lang.alert.cancel}
      centered
      className={styles.nonstop}
      closable={false}
      key={`${key}-${id}`}
      maskClosable={false}
      okButtonProps={{ style: { display: 'none' } }}
      onCancel={() => {
        popById(id);
        onCancel?.();
      }}
      open
      style={{
        minWidth: 150,
      }}
      width="fit-content"
    >
      <div>
        <div className={styles['spinner-container']}>
          <SpinLoading color="primary" style={{ '--size': '48px' }} />
        </div>
        <div aria-live="polite" role="status">
          <div className={styles.caption}>{caption}</div>
          {isSlow && <div className={styles['slow-hint']}>{lang.alert.taking_longer_than_usual}</div>}
        </div>
        {data.showTips && <Tips />}
      </div>
    </Modal>
  );
};

export default NonStopProgress;
