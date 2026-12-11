import React, { useEffect, useRef, useState } from 'react';

import Icon, { InfoCircleOutlined, LeftOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import MachineModelIcon, { GenericMachineIcon } from '@core/app/components/common/MachineModelIcon';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import TabBarIcons from '@core/app/icons/tab-bar/TabBarIcons';
import { toLaunchRequest } from '@core/helpers/projectTemplates/catalog';
import { launchTemplate } from '@core/helpers/projectTemplates/launch';
import { formatSize, formatStock, getEntryTitle, getTemplatePitch } from '@core/helpers/projectTemplates/text';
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

/**
 * One project's details and its single Open action. Browsing here never touches the open document.
 * Wide (the Welcome page): the photo on the left, the project and its action on the right. Narrow (the
 * Elements drawer): the same in one column, the action right under the title, never over the photo.
 */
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
      <div className={styles['detail-body']}>
        <EntryPreview entry={entry} size="detail" title={title} />
        <div className={styles.info}>
          <div className={styles.heading}>
            <div className={styles.kind}>
              {entry.kind === 'machine-example' ? t.kind_machine_example : t.kind_template}
            </div>
            <h3 className={styles.title} id={titleId} ref={titleRef} tabIndex={-1}>
              {title}
            </h3>
            {pitch && <p className={styles.pitch}>{pitch}</p>}
          </div>
          <div className={styles.cta}>
            <Button block className={styles.open} onClick={open} size="large" type="primary">
              {actionLabel}
            </Button>
            {sheets > 1 && (
              <p className={styles.note}>
                <Icon aria-hidden className={styles['note-icon']} component={TabBarIcons.Canvases} />
                {sprintf(t.opens_as_canvases, sheets)}
              </p>
            )}
            {entry.workarea !== homeModel && (
              <p className={styles.note}>
                <InfoCircleOutlined aria-hidden className={styles['note-icon']} />
                {sprintf(t.opens_in_workarea, modelLabel)}
              </p>
            )}
            <div aria-live="polite" className={styles.status} role="status">
              {status}
            </div>
          </div>
          <dl className={styles.specs}>
            {entry.kind === 'template' && (
              <>
                {entry.item.sizeOf === 'largest-part' && (
                  <div className={styles.spec}>
                    <dt>{t.sheets_label}</dt>
                    <dd>
                      {sheets > 1
                        ? sprintf(t.sheet_detail, { count: sheets, height: workarea.height, width: workarea.width })
                        : t.one_sheet}
                    </dd>
                  </div>
                )}
                <div className={styles.spec}>
                  <dt>{entry.item.sizeOf === 'largest-part' ? t.largest_part : t.finished_size}</dt>
                  <dd>{formatSize(entry.item, lang)}</dd>
                </div>
                <div className={styles.spec}>
                  <dt>{t.material}</dt>
                  <dd>{formatStock(entry.item, lang)}</dd>
                </div>
              </>
            )}
            <div className={styles.spec}>
              <dt>{t.machine_model}</dt>
              <dd className={styles.machine}>
                <MachineModelIcon
                  className={styles['machine-icon']}
                  fallback={<GenericMachineIcon className={styles['machine-icon']} />}
                  model={entry.workarea}
                />
                {modelLabel}
              </dd>
            </div>
            {operations.length > 0 && (
              <div className={styles.spec}>
                <dt>{t.layers}</dt>
                <dd>
                  <ul className={styles.operations}>
                    {operations.map((operation) => (
                      <li key={operation}>{t.operations[operation]}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
          </dl>
        </div>
      </div>
    </section>
  );
};

export default TemplateDetail;
