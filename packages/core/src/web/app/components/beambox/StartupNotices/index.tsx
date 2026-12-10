import React from 'react';

import { Button } from 'antd';

import useI18n from '@core/helpers/useI18n';

import FirstEditorLink from './FirstEditorLink';
import styles from './index.module.scss';
import { useStartupNoticeStore } from './useStartupNoticeStore';

/**
 * Passive first-visit information in normal page flow under the editor header: the checklist link
 * and any notice that would otherwise interrupt the first visit with a dialog. Nothing here takes
 * focus or overlays the canvas.
 */
const StartupNotices = (): React.JSX.Element => {
  const lang = useI18n();
  const notices = useStartupNoticeStore((state) => state.notices);
  const remove = useStartupNoticeStore((state) => state.remove);

  return (
    <>
      {notices.map(({ id, message, onDontShowAgain }) => (
        <div className={styles.notice} data-testid={`startup-notice-${id}`} key={id} role="status">
          <span className={styles.message}>{message}</span>
          <span className={styles.actions}>
            {onDontShowAgain && (
              <Button
                onClick={() => {
                  onDontShowAgain();
                  remove(id);
                }}
                size="small"
                type="link"
              >
                {lang.alert.dont_show_again}
              </Button>
            )}
            <Button onClick={() => remove(id)} size="small" type="text">
              {lang.alert.close}
            </Button>
          </span>
        </div>
      ))}
      <FirstEditorLink />
    </>
  );
};

export default StartupNotices;
