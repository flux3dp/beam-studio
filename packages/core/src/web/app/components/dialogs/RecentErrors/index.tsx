import React, { useEffect, useState } from 'react';

import { SearchOutlined } from '@ant-design/icons';
import { Button, Empty, Input, Modal, Typography } from 'antd';

import { clearEvents, recentEvents, subscribeEvents, updateChecks } from '@core/helpers/error/recentErrors';
import { eventFacts, receiptRows, supportText } from '@core/helpers/error/supportEvent';
import { describeIssue } from '@core/helpers/error/supportMessages';
import { hasGuide } from '@core/helpers/troubleshooting/guides';
import useI18n from '@core/helpers/useI18n';

import { Copy, EmailPreview } from './Copy';
import { Help } from './Help';
import styles from './styles.module.scss';

export default function RecentErrors({ onClose }: { onClose: () => void }) {
  const lang = useI18n();
  const t = lang.recent_errors;
  const [entries, setEntries] = useState(recentEvents);
  const [confirming, setConfirming] = useState(false);
  const [checkedId, setCheckedId] = useState<string>();
  const [filter, setFilter] = useState('');
  const query = filter.trim().toLowerCase();

  useEffect(() => subscribeEvents(() => setEntries(recentEvents())), []);

  const codeFilter = /^#?(\d{3})$/.exec(query)?.[1];

  const rows = entries
    .map(({ event, id, temporary }) => {
      const needsCheck =
        checkedId !== id && event.issues.some(({ code }) => code === 912) && hasGuide(event.model, 912);
      const headings = event.issues.map((issue) => `#${issue.code} ${describeIssue(issue, lang, event.model).title}`);
      const facts = [new Date(event.time).toLocaleString(), ...eventFacts(event, lang), ...receiptRows(event, lang)];
      const { body } = supportText(event, lang);

      // An exact number must not match a timestamp or a camera count.
      const matches = codeFilter
        ? event.issues.some(({ code }) => String(code) === codeFilter)
        : [...headings, ...facts, body].join(' ').toLowerCase().includes(query);

      if (!matches) return null;

      return (
        <article aria-label={headings.join(' · ')} className={styles.entry} key={id}>
          <div className={styles.row}>
            <strong>{headings.join(' · ')}</strong>
            <Copy text={body} />
          </div>
          <Typography.Text type="secondary">{facts.join(' · ')}</Typography.Text>
          {temporary && <Typography.Text type="warning"> · {t.session}</Typography.Text>}
          {event.issues.map(({ code }, i) => (
            <Help
              blocked={needsCheck && code !== 912}
              code={code}
              event={event}
              key={i}
              onCheck={(checked) => setCheckedId(checked ? id : undefined)}
              onProgress={(progress) => updateChecks(id, code, progress)}
            />
          ))}
          <EmailPreview event={event} />
        </article>
      );
    })
    .filter(Boolean);

  return (
    <Modal centered footer={null} onCancel={onClose} open title={t.title} width={680}>
      <div className={styles.search}>
        <Input
          allowClear
          aria-label={lang.noun_project_panel.search}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={lang.noun_project_panel.search + ' · #830'}
          prefix={<SearchOutlined />}
          value={filter}
        />
        <Button disabled={!entries.length} onClick={() => setConfirming(true)}>
          {t.clear}
        </Button>
        {confirming && (
          <Modal
            cancelText={lang.alert.cancel}
            centered
            okButtonProps={{ danger: true }}
            okText={t.clear}
            onCancel={() => setConfirming(false)}
            onOk={() => {
              setConfirming(false);
              clearEvents();
            }}
            open
            title={t.confirm}
          />
        )}
      </div>
      <div className={styles.scroll}>{rows.length ? rows : <Empty description={t.empty} />}</div>
    </Modal>
  );
}
