import React, { useEffect, useState } from 'react';

import { Alert, Button, Modal, Spin, Tabs, Tag } from 'antd';

import en from '@core/app/lang/en';
import { readReport, type Report } from '@core/helpers/bug-report/review';
import { ReviewError } from '@core/helpers/bug-report/review/zip';
import useI18n from '@core/helpers/useI18n';

import styles from './review.module.scss';
import Sections from './Sections';
import { Diagnostics, Summary } from './Summary';
import { safeSummary } from './summaryText';

interface BugReportReviewProps {
  file: File;
  onClose: () => void;
}

export default function BugReportReview({ file, onClose }: BugReportReviewProps) {
  const lang = useI18n();
  const t = lang.bug_report_review ?? en.bug_report_review!;
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState<ReviewError['code']>();
  const [tab, setTab] = useState('overview');
  const [log, setLog] = useState('backend');
  const [copy, setCopy] = useState<'copied' | 'copy' | 'copy_failed'>('copy');

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const parsed = await readReport(file, controller.signal);

        if (!controller.signal.aborted) setReport(parsed);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof ReviewError ? err.code : 'invalid');
      }
    }

    void load();

    return () => controller.abort();
  }, [file]);

  const copySummary = async () => {
    if (!report) return;

    try {
      await navigator.clipboard.writeText(safeSummary(report));
      setCopy('copied');
    } catch {
      setCopy('copy_failed');
    }
  };

  return (
    <Modal
      centered
      className={styles.review}
      footer={
        <div className={styles.footer}>
          {report && <small>{t.privacy}</small>}
          {report && <Button onClick={copySummary}>{t[copy]}</Button>}
          <Button onClick={onClose} type="primary">
            {lang.alert.close}
          </Button>
        </div>
      }
      onCancel={onClose}
      open
      title={
        <div className={styles.title}>
          {t.title}
          {report && <Tag>{report.legacy ? t.legacy : 'ZIP · v2'}</Tag>}
          <small>
            {[file.name.split(/[/\\]/).pop(), report?.app.platform, report?.createdAt].filter(Boolean).join(' · ')}
          </small>
        </div>
      }
      width={1040}
    >
      {error && <Alert message={t[error]} showIcon type="warning" />}
      {!error && !report && (
        <div role="status">
          <Spin /> {t.loading}
        </div>
      )}
      {report && (
        <>
          {(report.truncated || report.firmware.some((item) => item.reason === 'truncated')) && (
            <Alert message={t.truncated} showIcon type="warning" />
          )}
          <Tabs
            activeKey={tab}
            items={[
              { children: <Summary report={report} />, key: 'overview', label: t.overview },
              { children: <Diagnostics report={report} />, key: 'diagnostics', label: t.evidence + ' / ' + t.issues },
              {
                children: <Sections data={report.storage} initial="beambox-preference" />,
                key: 'settings',
                label: t.settings + ' · ' + report.storage.size,
              },
              {
                children: <Sections data={report.logs} initial={log} key={log} />,
                key: 'logs',
                label: t.logs + ' · ' + report.logs.size,
              },
              {
                children: (
                  <div className={styles.scroll}>
                    {!report.firmware.length && <p>{t.no_logs}</p>}
                    {report.firmware.map(({ bytes, name, reason, status }) => (
                      <div className={styles.row} key={name}>
                        {status === 'saved' ? (
                          <Button
                            onClick={() => {
                              setLog('firmware/' + name);
                              setTab('logs');
                            }}
                            type="link"
                          >
                            {name}
                          </Button>
                        ) : (
                          <span>{name}</span>
                        )}
                        <Tag color={status === 'saved' ? 'success' : status === 'failed' ? 'error' : 'default'}>
                          {status || t.unknown}
                        </Tag>
                        <span>{reason}</span>
                        {status === 'saved' && <span>{bytes.toLocaleString()} B</span>}
                      </div>
                    ))}
                  </div>
                ),
                key: 'firmware',
                label: t.firmware + ' · ' + report.firmware.length,
              },
            ]}
            onChange={setTab}
            tabBarGutter={20}
          />
        </>
      )}
    </Modal>
  );
}
