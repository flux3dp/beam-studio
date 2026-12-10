import React, { useEffect, useRef, useState } from 'react';

import { FileOutlined, LeftOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { toLaunchRequest } from '@core/helpers/projectTemplates/catalog';
import { launchTemplate } from '@core/helpers/projectTemplates/launch';
import { formatOperations, formatSize, formatStock, getEntryTitle } from '@core/helpers/projectTemplates/text';
import type { CatalogEntry } from '@core/helpers/projectTemplates/types';
import useI18n from '@core/helpers/useI18n';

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
  const modelLabel = getWorkarea(entry.workarea).label;
  const titleId = `${idPrefix}-detail-title`;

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
      <div className={styles.kind}>{entry.kind === 'machine-example' ? t.kind_machine_example : t.kind_template}</div>
      <div className={styles.preview}>
        {entry.kind === 'template' ? (
          <img alt={title} src={entry.item.thumbnail} />
        ) : (
          <>
            <FileOutlined aria-hidden className={styles.icon} />
            {t.preview_unavailable}
          </>
        )}
      </div>
      <dl className={styles.facts}>
        {entry.kind === 'template' && (
          <>
            <dt>{t.finished_size}</dt>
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
            <dd>
              {formatOperations(
                entry.variant.layers.map(({ operation }) => operation),
                ' · ',
                lang,
              )}
            </dd>
          </>
        )}
      </dl>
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
