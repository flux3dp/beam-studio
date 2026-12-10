import React from 'react';

import { useDocumentStore } from '@core/app/stores/documentStore';

import styles from './ProjectTemplates.module.scss';
import TemplateBrowser from './TemplateBrowser';

/**
 * Elements > Templates: the catalog for the document's work area. A project always opens in a new
 * tab, so the drawing, selection, undo history and work area of this one stay as they are.
 */
const EditorTemplates = (): React.JSX.Element => {
  const workarea = useDocumentStore((state) => state.workarea);

  return (
    <div className={styles['drawer-section']}>
      <TemplateBrowser context="editor" homeModel={workarea} />
    </div>
  );
};

export default EditorTemplates;
