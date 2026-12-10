import React, { use, useEffect, useId, useState } from 'react';

import { Modal } from 'antd';

import Tips from '@core/app/components/dialogs/Tips';
import { AlertProgressContext } from '@core/app/contexts/AlertProgressContext';
import useI18n from '@core/helpers/useI18n';
import type { IProgressDialog } from '@core/interfaces/IProgress';

import styles from './AlertAndProgress.module.scss';
import { HideProgressBlock, useHideProgress } from './HideProgress';

const SLOW_HINT_DELAY = 10000;

interface NonStopProgressProps {
  data: IProgressDialog;
  /** False while another alert or progress is above this one */
  isTopmost?: boolean;
}

const NonStopProgress = ({ data, isTopmost = true }: NonStopProgressProps): React.JSX.Element => {
  const lang = useI18n();
  const { popById } = use(AlertProgressContext);
  const { caption, id, key, onCancel, slowHint, timeout } = data;
  const [isSlow, setIsSlow] = useState(false);
  const hideState = useHideProgress(data);
  const { canHide } = hideState;
  const captionId = useId();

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

  // antd's Modal has no prop for aria-labelledby on its dialog element: name the dialog by its caption from here
  const nameDialog =
    canHide && caption
      ? (el: HTMLDivElement | null) => el?.closest('[role="dialog"]')?.setAttribute('aria-labelledby', captionId)
      : undefined;

  return (
    <Modal
      cancelText={lang.alert.cancel}
      centered
      className={styles.nonstop}
      closable={false}
      footer={onCancel ? undefined : null}
      key={`${key}-${id}`}
      maskClosable={false}
      okButtonProps={{ style: { display: 'none' } }}
      onCancel={() => {
        // Without a real cancel, Esc only offers Hide Progress: closing would look like stopping
        if (canHide) {
          hideState.handleEscape();

          return;
        }

        popById(id);
        onCancel?.();
      }}
      open
      style={{ maxWidth: 'calc(100vw - 32px)', minWidth: 0 }}
      width={data.showTips ? 520 : 240}
    >
      <div>
        <div className={styles['spinner-container']}>
          <div aria-hidden className={styles.spinner} />
        </div>
        <div aria-live="polite" role="status">
          <div className={styles.caption} id={nameDialog ? captionId : undefined} ref={nameDialog}>
            {caption}
          </div>
          {(slowHint || isSlow) && (
            <div className={styles['slow-hint']}>{slowHint || lang.alert.taking_longer_than_usual}</div>
          )}
        </div>
        {data.showTips && (
          <div className={styles.hints}>
            <Tips />
          </div>
        )}
        <HideProgressBlock align="center" data={data} isTopmost={isTopmost} state={hideState} />
      </div>
    </Modal>
  );
};

export default NonStopProgress;
