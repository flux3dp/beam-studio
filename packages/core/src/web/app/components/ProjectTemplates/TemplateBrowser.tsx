import React, { useMemo, useState } from 'react';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getCatalogView } from '@core/helpers/projectTemplates/catalog';
import type { TemplateGroup } from '@core/helpers/projectTemplates/types';

import styles from './ProjectTemplates.module.scss';
import type { TemplateBrowserContext } from './TemplateDetail';
import TemplateList from './TemplateList';

interface TemplateBrowserProps {
  /** `editor`: the Elements drawer, which opens projects in a new tab; `welcome`: the Templates tab */
  context: TemplateBrowserContext;
  /**
   * Where browsing starts: the document's work area in the editor, the preferred model on Welcome.
   * Picking another model only filters the catalog.
   */
  homeModel?: WorkAreaModel;
}

/** Model selection and expanded groups remain mounted while a card is previewed. */
const TemplateBrowser = ({ context, homeModel }: TemplateBrowserProps): React.JSX.Element => {
  const [model, setModel] = useState<undefined | WorkAreaModel>(homeModel);
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<TemplateGroup>>(new Set<TemplateGroup>());
  const view = useMemo(() => getCatalogView(model), [model]);

  return (
    <div className={styles.browser}>
      <TemplateList
        context={context}
        expandedGroups={expandedGroups}
        homeModel={homeModel}
        idPrefix={`project-templates-${context}`}
        model={model}
        onModelChange={(next) => {
          setModel(next);
          setExpandedGroups(new Set<TemplateGroup>());
        }}
        onToggleGroup={(group) =>
          setExpandedGroups((groups) => {
            const next = new Set(groups);

            if (!next.delete(group)) next.add(group);

            return next;
          })
        }
        view={view}
      />
    </div>
  );
};

export default TemplateBrowser;
