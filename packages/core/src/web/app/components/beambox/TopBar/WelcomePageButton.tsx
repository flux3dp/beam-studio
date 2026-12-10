import React from 'react';

import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import useI18n from '@core/helpers/useI18n';

import showWelcomePage from './showWelcomePage';
import styles from './WelcomePageButton.module.scss';

const WelcomePageButton = () => {
  const lang = useI18n().topbar;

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
