import React from 'react';

import { Tag } from 'antd';

import en from '@core/app/lang/en';
import type { Report } from '@core/helpers/bug-report/review';
import useI18n from '@core/helpers/useI18n';

import styles from './review.module.scss';
import { label } from './summaryText';

function Facts({ rows, title }: { rows: Array<[string, string | undefined]>; title: string }) {
  const t = useI18n().bug_report_review ?? en.bug_report_review!;

  return (
    <section className={styles.facts}>
      <h3>{title}</h3>
      <dl>
        {rows.map(([key, value]) => (
          <React.Fragment key={key}>
            <dt>{key}</dt>
            <dd>{value || <span>{t.unknown}</span>}</dd>
          </React.Fragment>
        ))}
      </dl>
    </section>
  );
}

export function Summary({ report }: { report: Report }) {
  const t = useI18n().bug_report_review ?? en.bug_report_review!;
  const { app, device, devices, events, hints, issues, legacy, model, preference, system, workarea } = report;
  const latest = events.at(-1);
  const lastError = events.findLast((event) => event.status === 'failed');

  return (
    <div className={styles.scroll}>
      <section className={styles.highlights}>
        <div>
          <span>{t.engine}</span>
          <strong>{preference || t.unknown}</strong>
        </div>
        <div>
          <span>{t.evidence}</span>
          <strong>
            {latest
              ? [latest.engine, latest.stage].filter(Boolean).join(' · ') || t.unknown
              : hints.join(', ') || t.unknown}
          </strong>
          {latest && (
            <Tag color={latest.status === 'failed' ? 'error' : latest.status === 'ok' ? 'success' : 'default'}>
              {latest.status || t.unknown}
            </Tag>
          )}
          {hints.length > 0 && <small>{t.inferred}</small>}
        </div>
        <div>
          <span>{t.issues}</span>
          <strong>
            {lastError
              ? lastError.error || [lastError.engine, lastError.stage, lastError.status].join(' · ')
              : issues
                  .map(({ type }) => type)
                  .slice(0, 3)
                  .join(', ') || t.no_trace}
          </strong>
        </div>
      </section>
      <div className={styles.columns}>
        <div>
          <Facts
            rows={[
              [legacy ? t.last_version : 'Beam Studio', app.version],
              [t.language, app.language],
              ['Swiftray', app.swiftray],
              ['Swiftray WASM', app.wasm],
            ]}
            title={t.app}
          />
          <Facts
            rows={[
              [legacy ? t.matched : t.device_model, device && label(device.model)],
              [t.device_version, device?.version],
              [t.device_ip, device?.ip],
              [t.source, device?.source],
              [
                t.state,
                [
                  device?.alive === undefined ? '' : device.alive ? t.online : t.offline,
                  device?.state && 'st_id ' + device.state,
                ]
                  .filter(Boolean)
                  .join(' · '),
              ],
              ['UUID', device?.uuid],
              [t.model, label(model)],
              [t.workarea, label(workarea)],
            ]}
            title={t.collected}
          />
          {devices.length > 0 && (
            <Facts
              rows={devices.map((unit, i) => [
                '#' + (i + 1),
                [label(unit.model), unit.version, unit.ip, unit.source].filter(Boolean).join(' · '),
              ])}
              title={t.detected}
            />
          )}
        </div>
        <Facts
          rows={[
            [t.os, [system.os, system.version].filter(Boolean).join(' ')],
            [t.kernel, system.release],
            ['CPU', system.cpu],
            [t.arch, system.arch],
            [t.cores, system.cores],
            [t.memory, system.memory],
            ...(system.estimate ? [[t.estimate, system.estimate + ' GiB'] as [string, string]] : []),
            [t.free, system.free],
            [t.host_ip, system.ips],
            [t.antivirus, system.antivirus],
            [t.timezone, system.timezone],
            ['User-Agent', system.userAgent],
          ]}
          title={t.system}
        />
      </div>
    </div>
  );
}

export function Diagnostics({ report }: { report: Report }) {
  const t = useI18n().bug_report_review ?? en.bug_report_review!;
  const { events, hints, issues } = report;

  return (
    <div className={styles.scroll}>
      <h3>{t.recorded}</h3>
      {events.length === 0 && <p>{hints.length ? t.inferred : t.unknown}</p>}
      {hints.map((hint) => (
        <p key={hint}>{hint}</p>
      ))}
      {[...events].reverse().map(({ at, durationMs, engine, error, stage, status }, i) => (
        <div className={styles.row} key={i}>
          <time>{at}</time>
          <strong>{engine || t.unknown}</strong>
          <code>{stage || t.unknown}</code>
          <Tag color={status === 'failed' ? 'error' : status === 'ok' ? 'success' : 'default'}>
            {status || t.unknown}
          </Tag>
          <span>{durationMs && durationMs + ' ms'}</span>
          {error && <pre>{error}</pre>}
        </div>
      ))}
      <h3>{t.issues}</h3>
      {!issues.length && <p>{t.no_trace}</p>}
      {issues.map(({ count, detail, source, type }) => (
        <details key={source + '/' + type}>
          <summary>
            <Tag>{source}</Tag> <strong>{type}</strong> × {count}
          </summary>
          <pre>{detail}</pre>
        </details>
      ))}
    </div>
  );
}
