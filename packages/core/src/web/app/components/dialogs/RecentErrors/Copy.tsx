import React, { useEffect, useRef, useState } from 'react';

import { CheckOutlined, CopyOutlined, ExportOutlined } from '@ant-design/icons';
import { Button, Input, Modal } from 'antd';

import { type SupportEvent, supportText } from '@core/helpers/error/supportEvent';
import i18n from '@core/helpers/i18n';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './styles.module.scss';

export function Copy({ label, text }: { label?: string; text: string }) {
  const lang = useI18n();
  const field = useRef<React.ComponentRef<typeof Input.TextArea>>(null);
  const action = label ?? lang.recent_errors.copy;
  const [feedback, setFeedback] = useState<{ state: 'copied' | 'manual'; text: string }>();
  const state = feedback?.text === text ? feedback.state : undefined;

  useEffect(() => {
    if (feedback && feedback.text !== text) {
      setFeedback(undefined);

      return;
    }

    if (state !== 'copied') return;

    const timer = setTimeout(() => setFeedback(undefined), 2200);

    return () => clearTimeout(timer);
  }, [feedback, state, text]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ state: 'copied', text });
    } catch {
      setFeedback({ state: 'manual', text });
    }
  };

  return (
    <>
      <Button
        aria-live="polite"
        icon={state === 'copied' ? <CheckOutlined aria-hidden /> : <CopyOutlined aria-hidden />}
        onClick={copy}
      >
        {state === 'copied' ? lang.beamy.copied : action}
      </Button>
      {state === 'manual' && (
        <Modal
          afterOpenChange={(open) => {
            if (open) field.current?.focus({ cursor: 'all' });
          }}
          centered
          footer={null}
          onCancel={() => setFeedback(undefined)}
          open
          title={lang.bug_report_review.copy_failed}
        >
          <Input.TextArea
            aria-label={action}
            autoSize={{ maxRows: 12, minRows: 2 }}
            onFocus={(e) => e.target.select()}
            readOnly
            ref={field}
            value={text}
          />
        </Modal>
      )}
    </>
  );
}

export function EmailPreview({ event }: { event: SupportEvent }) {
  const lang = useI18n();
  const t = lang.recent_errors;
  const locale = i18n.getActiveLang() === 'zh-tw' ? 'zh-tw' : 'en-us';
  const { body, subject } = supportText(event, lang);

  return (
    <details className={styles.preview}>
      <summary>{t.preview}</summary>
      <div className={styles.row}>
        <span className={styles.value}>support@flux3dp.com</span>
        <Button
          icon={<ExportOutlined aria-hidden />}
          onClick={() => browser.open(`https://support.flux3dp.com/hc/${locale}/requests/new`)}
          type="link"
        >
          {lang.welcome_page.help_center.submit_request}
        </Button>
      </div>
      {[
        [t.subject, subject],
        [t.message, body],
      ].map(([label, text]) => (
        <div className={styles.field} key={label}>
          <div className={styles.row}>
            <strong>{label}</strong>
            <Copy label={lang.topbar.menu.copy + ' · ' + label} text={text} />
          </div>
          <div className={styles.value}>{text}</div>
        </div>
      ))}
    </details>
  );
}
