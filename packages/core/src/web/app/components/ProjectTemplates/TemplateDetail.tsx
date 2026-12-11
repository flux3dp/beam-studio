import React, { useEffect, useRef, useState } from 'react';

import { LeftOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { toLaunchRequest } from '@core/helpers/projectTemplates/catalog';
import { launchTemplate } from '@core/helpers/projectTemplates/launch';
import {
  formatOperations,
  formatSize,
  formatStock,
  getEntryTitle,
  getTemplatePitch,
} from '@core/helpers/projectTemplates/text';
import type { CatalogEntry } from '@core/helpers/projectTemplates/types';
import useI18n from '@core/helpers/useI18n';

import EntryPreview from './EntryPreview';
import styles from './ProjectTemplates.module.scss';

export type TemplateBrowserContext = 'editor' | 'welcome';

interface TemplateDetailProps {
  context: TemplateBrowserContext;
  entry: CatalogEntry;
  /** The model of the current project (editor) or the preferred one (welcome) */
  homeModel?: WorkAreaModel;
  idPrefix: string;
  onBack: () => void;
}

/** One project's details and its single Open action. Browsing here never touches the open document. */
const TemplateDetail = ({ context, entry, homeModel, idPrefix, onBack }: TemplateDetailProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.project_templates;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [status, setStatus] = useState('');
  const title = getEntryTitle(entry, lang);
  const workarea = getWorkarea(entry.workarea);
  const modelLabel = workarea.label;
  const titleId = `${idPrefix}-detail-title`;
  const sheets = entry.kind === 'template' ? (entry.variant.sheets ?? 1) : 1;
  const pitch = entry.kind === 'template' ? getTemplatePitch(entry.item, lang) : '';
  // each operation once, in the order the layers run (a project of many sheets repeats its layers)
  const operations =
    entry.kind === 'template' ? [...new Set(entry.variant.layers.map(({ operation }) => operation))] : [];

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const actionLabel = match(context)
    .with('editor', () => t.open_in_new_tab)
    .with('welcome', () => (entry.kind === 'machine-example' ? t.open_example : t.open_project))
    .exhaustive();

  const open = () => {
    const result = launchTemplate(toLaunchRequest(entry), { newTab: context === 'editor' });

    // a refused tab keeps this view, with the reason; the open project is never replaced instead
    setStatus(
      match(result)
        .with('blocked', () => t.allow_new_tab)
        .with('tab-limit', () => t.tab_limit)
        .with('busy', 'opened', () => '')
        .exhaustive(),
    );
  };

  return (
    <section
      aria-labelledby={titleId}
      className={styles.detail}
      onKeyDown={(e) => {
        // Esc goes back to the list before it closes the drawer
        if (e.key !== 'Escape') return;

        e.stopPropagation();
        onBack();
      }}
    >
      <Button className={styles.back} icon={<LeftOutlined aria-hidden />} onClick={onBack} type="text">
        {t.back}
      </Button>
      <h3 className={styles.title} id={titleId} ref={titleRef} tabIndex={-1}>
        {title}
      </h3>
      {pitch && <p className={styles.pitch}>{pitch}</p>}
      <div className={styles.kind}>{entry.kind === 'machine-example' ? t.kind_machine_example : t.kind_template}</div>
      <EntryPreview entry={entry} size="detail" title={title} />
      <dl className={styles.facts}>
        {entry.kind === 'template' && (
          <>
            {entry.item.sizeOf === 'largest-part' ? (
              <>
                <dt>{t.sheets_label}</dt>
                <dd>
                  {sheets > 1
                    ? sprintf(t.sheet_detail, { count: sheets, height: workarea.height, width: workarea.width })
                    : t.one_sheet}
                </dd>
                <dt>{t.largest_part}</dt>
              </>
            ) : (
              <dt>{t.finished_size}</dt>
            )}
            <dd>{formatSize(entry.item, lang)}</dd>
            <dt>{t.material}</dt>
            <dd>{formatStock(entry.item, lang)}</dd>
          </>
        )}
        <dt>{t.machine_model}</dt>
        <dd>{modelLabel}</dd>
        {entry.kind === 'template' && (
          <>
            <dt>{t.layers}</dt>
            <dd>{formatOperations(operations, ' · ', lang)}</dd>
          </>
        )}
      </dl>
      {entry.kind === 'template' && entry.variant.status === 'unverified' && (
        <p className={classNames(styles.note, styles.caution)}>{t.unverified_note}</p>
      )}
      {sheets > 1 && <p className={styles.note}>{sprintf(t.opens_as_canvases, sheets)}</p>}
      <p className={styles.note}>{t.check_settings}</p>
      {entry.workarea !== homeModel && <p className={styles.note}>{sprintf(t.opens_in_workarea, modelLabel)}</p>}
      <div aria-live="polite" className={styles.status} role="status">
        {status}
      </div>
      <div className={styles.actions}>
        <Button onClick={open} type="primary">
          {actionLabel}
        </Button>
      </div>
    </section>
  );
};

export default TemplateDetail;
