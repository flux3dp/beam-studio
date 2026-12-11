import React from 'react';

import { sprintf } from 'sprintf-js';

import { getEntrySummary, getEntryTitle, getTemplatePitch } from '@core/helpers/projectTemplates/text';
import type { CatalogEntry } from '@core/helpers/projectTemplates/types';
import useI18n from '@core/helpers/useI18n';

import EntryPreview from './EntryPreview';
import styles from './ProjectTemplates.module.scss';

interface TemplateCardProps {
  entry: CatalogEntry;
  /** Element id of the card button, to give focus back to it after the detail */
  id: string;
  /** `photo`: a grouped template, its photo above the words; `row`: a small picture beside them */
  layout?: 'photo' | 'row';
  onOpen: () => void;
}

/** One focusable button named for the project; size or sheets, stock and type (or "Machine example") describe it */
const TemplateCard = ({ entry, id, layout = 'row', onOpen }: TemplateCardProps): React.JSX.Element => {
  const lang = useI18n();
  const title = getEntryTitle(entry, lang);

  if (layout === 'photo' && entry.kind === 'template') {
    const sheets = entry.variant.sheets ?? 1;
    const pitch = getTemplatePitch(entry.item, lang);

    return (
      <li>
        <button
          aria-describedby={`${id}-summary`}
          aria-label={title}
          className={styles['photo-card']}
          id={id}
          onClick={onOpen}
          type="button"
        >
          <span aria-hidden className={styles.photo}>
            <EntryPreview entry={entry} size="photo" title={title} />
            {sheets > 1 && (
              <span className={styles.sheets}>{sprintf(lang.project_templates.sheets_badge, sheets)}</span>
            )}
          </span>
          <span className={styles['photo-text']}>
            <span className={styles.name}>{title}</span>
            {pitch && <span className={styles.pitch}>{pitch}</span>}
            <span className={styles.summary} id={`${id}-summary`}>
              {getEntrySummary(entry, lang)}
            </span>
          </span>
        </button>
      </li>
    );
  }

  return (
    <li>
      <button
        aria-describedby={`${id}-summary`}
        aria-label={title}
        className={styles.card}
        id={id}
        onClick={onOpen}
        type="button"
      >
        <EntryPreview entry={entry} size="card" title={title} />
        <span className={styles.text}>
          <span className={styles.name}>{title}</span>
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
    </li>
  );
};

export default TemplateCard;
