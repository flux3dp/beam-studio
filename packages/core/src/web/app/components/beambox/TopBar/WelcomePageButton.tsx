import React from 'react';

import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export';
import { hashMap } from '@core/helpers/hashHelper';
import useI18n from '@core/helpers/useI18n';

import styles from './WelcomePageButton.module.scss';

const WelcomePageButton = () => {
  const lang = useI18n().topbar;
  const showWelcomePage = async () => {
    const res = await toggleUnsavedChangedDialog();

    if (res) {
      window.location.hash = hashMap.welcome;
      currentFileManager.setHasUnsavedChanges(false);
      window.location.reload();
    }
  };

  return (
    <button
      aria-label={lang.welcome_page}
      className={styles.button}
      onClick={showWelcomePage}
      title={lang.welcome_page}
      type="button"
    >
      <TopBarIcons.Home />
    </button>
  );
};

export default WelcomePageButton;
