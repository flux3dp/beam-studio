import React from 'react';

import { getEntrySummary, getEntryTitle } from '@core/helpers/projectTemplates/text';
import type { CatalogEntry } from '@core/helpers/projectTemplates/types';
import useI18n from '@core/helpers/useI18n';

import EntryPreview from './EntryPreview';
import styles from './ProjectTemplates.module.scss';

interface TemplateCardProps {
  entry: CatalogEntry;
  /** Element id of the card button, to give focus back to it after the detail */
  id: string;
  onOpen: () => void;
}

/** One focusable button named for the project; size, stock and type (or "Machine example") describe it */
const TemplateCard = ({ entry, id, onOpen }: TemplateCardProps): React.JSX.Element => {
  const lang = useI18n();
  const title = getEntryTitle(entry, lang);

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
