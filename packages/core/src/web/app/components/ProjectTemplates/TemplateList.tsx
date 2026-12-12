import React, { useMemo, useRef } from 'react';

import type { RefSelectProps } from 'antd';
import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import MachineModelIcon, { GenericMachineIcon } from '@core/app/components/common/MachineModelIcon';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import Select from '@core/app/widgets/AntdSelect';
import type { CatalogSection, CatalogView } from '@core/helpers/projectTemplates/catalog';
import { getCatalogModels } from '@core/helpers/projectTemplates/catalog';
import type { CatalogEntry, TemplateGroup } from '@core/helpers/projectTemplates/types';
import useI18n from '@core/helpers/useI18n';

import styles from './ProjectTemplates.module.scss';
import TemplateCard from './TemplateCard';
import type { TemplateBrowserContext } from './TemplateDetail';

/** A long section shows this many cards and a Show all button */
export const SECTION_PREVIEW_COUNT = 10;

/** Folding is worth it only when it hides at least this many cards */
const MIN_HIDDEN = 3;

interface TemplateListProps {
  context: TemplateBrowserContext;
  /** Sections showing all their cards; the others show the first SECTION_PREVIEW_COUNT */
  expandedGroups: ReadonlySet<TemplateGroup>;
  /** Kept in the model list even when the build would not offer it */
  homeModel?: WorkAreaModel;
  /** Prefix for the ids in this list, unique per surface */
  idPrefix: string;
  model: undefined | WorkAreaModel;
  onModelChange: (model: WorkAreaModel) => void;
  onToggleGroup: (group: TemplateGroup) => void;
  view: CatalogView;
}

const TemplateList = ({
  context,
  expandedGroups,
  homeModel,
  idPrefix,
  model,
  onModelChange,
  onToggleGroup,
  view,
}: TemplateListProps): React.JSX.Element => {
  const t = useI18n().project_templates;
  const selectRef = useRef<RefSelectProps>(null);
  const options = useMemo(() => {
    const models = getCatalogModels();

    if (homeModel && !models.includes(homeModel)) models.unshift(homeModel);

    // each model with its silhouette, as in Document Settings
    return models.map((value) => {
      const { label } = getWorkarea(value);

      return {
        label: (
          <span className={styles['model-option']}>
            <MachineModelIcon
              className={styles['model-icon']}
              fallback={<GenericMachineIcon className={styles['model-icon']} />}
              model={value}
            />
            <span className={styles['model-name']}>{label}</span>
          </span>
        ),
        title: label,
        value,
      };
    });
  }, [homeModel]);
  const selectId = `${idPrefix}-model`;
  const isEmpty = view.sections.length === 0 && view.templates.length === 0 && view.examples.length === 0;

  const renderCards = (entries: CatalogEntry[], layout: 'photo' | 'row' = 'row', listId?: string) => (
    <ul className={layout === 'photo' ? styles['photo-cards'] : styles.cards} id={listId}>
      {entries.map((entry) => (
        <TemplateCard
          context={context}
          entry={entry}
          homeModel={homeModel}
          id={`${idPrefix}-${entry.key.replace(/[^\w-]/g, '-')}`}
          key={entry.key}
          layout={layout}
        />
      ))}
    </ul>
  );

  const isCollapsible = ({ entries }: CatalogSection) => entries.length >= SECTION_PREVIEW_COUNT + MIN_HIDDEN;

  const sectionTitle = ({ entries, group }: CatalogSection) => {
    if (group !== 'seasonal') return t.groups[group];

    const seasons = [
      ...new Set(
        entries.flatMap((entry) => (entry.kind === 'template' && entry.item.season ? [entry.item.season] : [])),
      ),
    ];

    return seasons.length
      ? sprintf(t.in_season, seasons.map((season) => t.seasons[season]).join(t.list_joiner))
      : t.groups.seasonal;
  };

  return (
    <>
      <div className={styles.filter}>
        <label className={styles.label} htmlFor={selectId}>
          {t.machine_model}
        </label>
        <Select
          className={styles.select}
          id={selectId}
          onChange={onModelChange}
          options={options}
          placeholder={t.choose_model}
          ref={selectRef}
          value={model}
        />
      </div>
      {model ? (
        <>
          {view.sections.map((section) => {
            const headingId = `${idPrefix}-group-${section.group}`;

            return (
              <section
                aria-labelledby={headingId}
                className={classNames(styles.section, { [styles.seasonal]: section.group === 'seasonal' })}
                key={section.group}
              >
                <div className={styles['section-head']}>
                  <h3 className={styles['section-title']} id={headingId}>
                    {sectionTitle(section)}
                  </h3>
                  <span className={styles['section-note']}>{t.group_notes[section.group]}</span>
                </div>
                {renderCards(
                  isCollapsible(section) && !expandedGroups.has(section.group)
                    ? section.entries.slice(0, SECTION_PREVIEW_COUNT)
                    : section.entries,
                  'photo',
                  `${headingId}-cards`,
                )}
                {isCollapsible(section) && (
                  <Button
                    aria-controls={`${headingId}-cards`}
                    aria-expanded={expandedGroups.has(section.group)}
                    className={styles['show-all']}
                    onClick={() => onToggleGroup(section.group)}
                  >
                    {expandedGroups.has(section.group) ? t.show_fewer : sprintf(t.show_all, section.entries.length)}
                  </Button>
                )}
              </section>
            );
          })}
          {(view.templates.length > 0 || view.sections.length === 0) && (
            <section aria-labelledby={`${idPrefix}-templates`} className={styles.section}>
              <h3 className={styles['section-title']} id={`${idPrefix}-templates`}>
                {t.project_templates}
              </h3>
              {view.templates.length > 0 ? (
                renderCards(view.templates)
              ) : (
                <p className={styles.empty}>{sprintf(t.no_templates, getWorkarea(model).label)}</p>
              )}
            </section>
          )}
          {view.examples.length > 0 && (
            <section aria-labelledby={`${idPrefix}-examples`} className={styles.section}>
              <h3 className={styles['section-title']} id={`${idPrefix}-examples`}>
                {t.machine_examples}
              </h3>
              {renderCards(view.examples)}
            </section>
          )}
          {isEmpty && (
            <Button className={styles['choose-another']} onClick={() => selectRef.current?.focus()}>
              {t.choose_another_model}
            </Button>
          )}
        </>
      ) : (
        <p className={styles.empty}>{t.choose_model}</p>
      )}
    </>
  );
};

export default TemplateList;
