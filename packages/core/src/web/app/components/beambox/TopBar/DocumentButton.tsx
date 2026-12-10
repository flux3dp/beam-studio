import React from 'react';

import dialogCaller from '@core/app/actions/dialog-caller';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import styles from './DocumentButton.module.scss';

const DocumentButton = (): React.ReactNode => {
  const lang = useI18n().topbar.menu;
  const isMobile = useIsMobile();

  // phones open Document Settings from the bottom tab bar (CanvasTabBar)
  if (isMobile) return null;

  return (
    <button
      aria-label={lang.document_setting}
      className={styles.button}
      onClick={() => dialogCaller.showDocumentSettings()}
      title={lang.document_setting}
      type="button"
    >
      <TopBarIcons.Document />
    </button>
  );
};

export default DocumentButton;
