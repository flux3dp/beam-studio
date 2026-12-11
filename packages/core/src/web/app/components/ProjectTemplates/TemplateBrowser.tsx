import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getCatalogView, getViewEntries } from '@core/helpers/projectTemplates/catalog';
import type { CatalogEntry, TemplateGroup } from '@core/helpers/projectTemplates/types';

import styles from './ProjectTemplates.module.scss';
import type { TemplateBrowserContext } from './TemplateDetail';
import TemplateDetail from './TemplateDetail';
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

/** The nearest ancestor that scrolls, whose position the list gets back after the detail */
const getScrollParent = (elem: HTMLElement | null): HTMLElement | null => {
  for (let node = elem?.parentElement; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }

  return null;
};

/** Project catalog for one machine model: a list of cards, and one card's details in its place */
const TemplateBrowser = ({ context, homeModel }: TemplateBrowserProps): React.JSX.Element => {
  const [model, setModel] = useState<undefined | WorkAreaModel>(homeModel);
  const [selectedKey, setSelectedKey] = useState<null | string>(null);
  // sections opened with Show all; kept here so they stay open across a card's detail
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<TemplateGroup>>(new Set<TemplateGroup>());
  const rootRef = useRef<HTMLDivElement>(null);
  // where the list was when a card opened, given back on Back
  const returnRef = useRef<null | { key: string; scrollTop: number }>(null);
  const view = useMemo(() => getCatalogView(model), [model]);
  const selected = selectedKey ? getViewEntries(view).find(({ key }) => key === selectedKey) : null;
  const idPrefix = `project-templates-${context}`;
  const getCardId = (entry: CatalogEntry) => `${idPrefix}-${entry.key.replace(/[^\w-]/g, '-')}`;

  useLayoutEffect(() => {
    if (selectedKey || !returnRef.current) return;

    const { key, scrollTop } = returnRef.current;
    const scrollParent = getScrollParent(rootRef.current);

    returnRef.current = null;

    if (scrollParent) scrollParent.scrollTop = scrollTop;

    const entry = getViewEntries(view).find((item) => item.key === key);

    if (entry) document.getElementById(getCardId(entry))?.focus();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [selectedKey]);

  const openDetail = (entry: CatalogEntry) => {
    returnRef.current = { key: entry.key, scrollTop: getScrollParent(rootRef.current)?.scrollTop ?? 0 };
    setSelectedKey(entry.key);
  };

  return (
    <div className={styles.browser} ref={rootRef}>
      {selected ? (
        <TemplateDetail
          context={context}
          entry={selected}
          homeModel={homeModel}
          idPrefix={idPrefix}
          onBack={() => setSelectedKey(null)}
        />
      ) : (
        <TemplateList
          expandedGroups={expandedGroups}
          getCardId={getCardId}
          homeModel={homeModel}
          idPrefix={idPrefix}
          model={model}
          onModelChange={(next) => {
            setModel(next);
            setExpandedGroups(new Set<TemplateGroup>());
          }}
          onOpen={openDetail}
          onToggleGroup={(group) =>
            setExpandedGroups((groups) => {
              const next = new Set(groups);

              if (!next.delete(group)) next.add(group);

              return next;
            })
          }
          view={view}
        />
      )}
    </div>
  );
};

export default TemplateBrowser;
