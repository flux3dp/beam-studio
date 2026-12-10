import React, { useMemo, useRef } from 'react';

import type { RefSelectProps } from 'antd';
import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import Select from '@core/app/widgets/AntdSelect';
import type { CatalogView } from '@core/helpers/projectTemplates/catalog';
import { getCatalogModels } from '@core/helpers/projectTemplates/catalog';
import type { CatalogEntry } from '@core/helpers/projectTemplates/types';
import useI18n from '@core/helpers/useI18n';

import styles from './ProjectTemplates.module.scss';
import TemplateCard from './TemplateCard';

interface TemplateListProps {
  /** Element id of an entry's card */
  getCardId: (entry: CatalogEntry) => string;
  /** Kept in the model list even when the build would not offer it */
  homeModel?: WorkAreaModel;
  /** Prefix for the ids in this list, unique per surface */
  idPrefix: string;
  model: undefined | WorkAreaModel;
  onModelChange: (model: WorkAreaModel) => void;
  onOpen: (entry: CatalogEntry) => void;
  view: CatalogView;
}

const TemplateList = ({
  getCardId,
  homeModel,
  idPrefix,
  model,
  onModelChange,
  onOpen,
  view,
}: TemplateListProps): React.JSX.Element => {
  const t = useI18n().project_templates;
  const selectRef = useRef<RefSelectProps>(null);
  const options = useMemo(() => {
    const models = getCatalogModels();

    if (homeModel && !models.includes(homeModel)) models.unshift(homeModel);

    return models.map((value) => ({ label: getWorkarea(value).label, value }));
  }, [homeModel]);
  const selectId = `${idPrefix}-model`;
  const isEmpty = view.templates.length === 0 && view.examples.length === 0;

  const renderCards = (entries: CatalogEntry[]) => (
    <ul className={styles.cards}>
      {entries.map((entry) => (
        <TemplateCard entry={entry} id={getCardId(entry)} key={entry.key} onOpen={() => onOpen(entry)} />
      ))}
    </ul>
  );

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
