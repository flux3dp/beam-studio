import React, { useMemo } from 'react';

import { AppstoreOutlined, RightOutlined } from '@ant-design/icons';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import projectTemplateStyles from '@core/app/components/ProjectTemplates/ProjectTemplates.module.scss';
import TemplateCard from '@core/app/components/ProjectTemplates/TemplateCard';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { getCatalogView, getViewEntries } from '@core/helpers/projectTemplates/catalog';
import useI18n from '@core/helpers/useI18n';

import styles from './MachineTemplates.module.scss';

/** One row of cards on a wide page, two rows of two on a narrow one */
export const MACHINE_TEMPLATE_COUNT = 4;

interface MachineTemplatesProps {
  /** Shows one project's details in the Templates tab */
  onOpen: (key: string) => void;
  /** Shows the Templates tab */
  onShowAll: () => void;
}

/**
 * Welcome > Recent Files, under the user's files once Start is no longer shown: the first projects of the
 * Templates catalog for the user's machine (the preferred model, set when the machine was added), the in-season
 * ones first, as the catalog orders them. Hidden when the catalog has none for that model.
 */
const MachineTemplates = ({ onOpen, onShowAll }: MachineTemplatesProps): React.ReactNode => {
  const { project_templates: tTemplates, welcome_page: t } = useI18n();
  const model = useGlobalPreferenceStore((state) => state.model);
  const templates = useMemo(
    () => getViewEntries(getCatalogView(model)).filter((entry) => entry.kind === 'template'),
    [model],
  );

  if (templates.length === 0) return null;

  const titleId = 'welcome-machine-templates-title';

  return (
    <section aria-labelledby={titleId} className={styles.container}>
      <div className={styles.head}>
        <h2 className={styles.title} id={titleId}>
          <AppstoreOutlined aria-hidden /> {sprintf(t.templates_for_machine, getWorkarea(model).label)}
        </h2>
        {templates.length > MACHINE_TEMPLATE_COUNT && (
          <button className={styles['show-all']} id="welcome-machine-templates-all" onClick={onShowAll} type="button">
            {sprintf(tTemplates.show_all, templates.length)}
            <RightOutlined aria-hidden className={styles.chevron} />
          </button>
        )}
      </div>
      <ul className={classNames(projectTemplateStyles['photo-cards'], styles.cards)}>
        {templates.slice(0, MACHINE_TEMPLATE_COUNT).map((entry) => (
          <TemplateCard
            entry={entry}
            id={`welcome-machine-template-${entry.key.replace(/[^\w-]/g, '-')}`}
            key={entry.key}
            layout="photo"
            onOpen={() => onOpen(entry.key)}
          />
        ))}
      </ul>
    </section>
  );
};

export default MachineTemplates;
