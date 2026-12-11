import React from 'react';

import { Button, Modal } from 'antd';

import ReportGlyph from '@core/app/icons/alerts/error-report.svg';
import useI18n from '@core/helpers/useI18n';

import styles from './ErrorReportingConsent.module.scss';

interface ErrorReportingConsentProps {
  onAnswer: (enabled: boolean) => void;
}

const ErrorReportingConsent = ({ onAnswer }: ErrorReportingConsentProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.beambox.popup.sentry;

  return (
    <Modal
      centered
      classNames={{ content: styles.card, footer: styles.footer, header: styles.header }}
      closable={false}
      footer={
        <div className={styles.actions}>
          <Button onClick={() => onAnswer(false)}>{t.dont_send ?? lang.alert.no}</Button>
          <Button onClick={() => onAnswer(true)}>{t.send_reports ?? lang.alert.yes}</Button>
        </div>
      }
      keyboard={false}
      maskClosable={false}
      open
      title={
        <>
          <span aria-hidden className={styles.glyph}>
            <ReportGlyph />
          </span>
          <h2 className={styles.title}>{t.title}</h2>
        </>
      }
      width={420}
    >
      <p className={styles.message}>{t.message}</p>
      <p className={styles.hint}>
        {t.privacy_hint ?? `${lang.topbar.menu.preferences} › ${lang.settings.groups.privacy}`}
      </p>
    </Modal>
  );
};

export default ErrorReportingConsent;
