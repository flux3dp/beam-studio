import React, { useRef, useState } from 'react';

import { sprintf } from 'sprintf-js';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getEntrySummary, getEntryTitle, getTemplatePitch } from '@core/helpers/projectTemplates/text';
import type { CatalogEntry } from '@core/helpers/projectTemplates/types';
import useI18n from '@core/helpers/useI18n';

import EntryPreview from './EntryPreview';
import styles from './ProjectTemplates.module.scss';
import type { TemplateBrowserContext } from './TemplateDetail';
import TemplateDetail from './TemplateDetail';

interface TemplateCardProps {
  context: TemplateBrowserContext;
  entry: CatalogEntry;
  homeModel?: WorkAreaModel;
  /** Element id of the card button, to give focus back to it after the detail */
  id: string;
  /** `photo`: a grouped template, its photo above the words; `row`: a small picture beside them */
  layout?: 'photo' | 'row';
}

/** One focusable button named for the project; size or sheets, stock and type (or "Machine example") describe it */
const TemplateCard = ({ context, entry, homeModel, id, layout = 'row' }: TemplateCardProps): React.JSX.Element => {
  const lang = useI18n();
  const title = getEntryTitle(entry, lang);

  const [previewing, setPreviewing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const isPhoto = layout === 'photo' && entry.kind === 'template';
  const sheets = isPhoto ? (entry.variant.sheets ?? 1) : 1;
  const pitch = isPhoto ? getTemplatePitch(entry.item, lang) : '';

  const closePreview = () => {
    setPreviewing(false);
    trigger.current?.focus({ preventScroll: true });
  };

  return (
    <li>
      <button
        aria-describedby={`${id}-summary`}
        aria-haspopup="dialog"
        aria-label={title}
        className={isPhoto ? styles['photo-card'] : styles.card}
        id={id}
        onClick={() => setPreviewing(true)}
        ref={trigger}
        type="button"
      >
        {isPhoto ? (
          <span aria-hidden className={styles.photo}>
            <EntryPreview entry={entry} size="photo" title={title} />
            {sheets > 1 && (
              <span className={styles.sheets}>{sprintf(lang.project_templates.sheets_badge, sheets)}</span>
            )}
          </span>
        ) : (
          <EntryPreview entry={entry} size="card" title={title} />
        )}
        <span className={isPhoto ? styles['photo-text'] : styles.text}>
          <span className={styles.name}>{title}</span>
          {pitch && <span className={styles.pitch}>{pitch}</span>}
          <span className={styles.summary} id={`${id}-summary`}>
            {getEntrySummary(entry, lang)}
          </span>
        </span>
        {entry.kind === 'machine-example' && (
          <span aria-hidden className={styles.action}>
            {lang.project_templates.view_example}
          </span>
        )}
      </button>
      {previewing && <TemplateDetail context={context} entry={entry} homeModel={homeModel} onBack={closePreview} />}
    </li>
  );
};

export default TemplateCard;
