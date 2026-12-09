import React, { useEffect, useState } from 'react';

import dialogCaller from '@core/app/actions/dialog-caller';
import { fluxIDEvents, getCurrentUser } from '@core/helpers/api/flux-id';
import useI18n from '@core/helpers/useI18n';
import type { IUser } from '@core/interfaces/IUser';

import styles from './Cards.module.scss';

/**
 * Signing in is offered once the machine works, not before: it is optional, and by now the user has
 * what they came for. Hidden when already signed in.
 */
const AccountCard = (): React.ReactNode => {
  const {
    initialize: { account: t },
    topbar: { menu: tMenu },
  } = useI18n();
  const [user, setUser] = useState<IUser | null>(getCurrentUser());

  useEffect(() => {
    fluxIDEvents.on('update-user', setUser);
    setUser(getCurrentUser());

    return () => {
      fluxIDEvents.off('update-user', setUser);
    };
  }, []);

  if (user) return null;

  return (
    <section className={styles.card}>
      <h2 className={styles.title}>
        {t.title}
        <span className={styles.optional}>{t.optional}</span>
      </h2>
      <p className={styles.text}>{t.description}</p>
      <div className={styles.actions}>
        <button className={styles.action} onClick={() => dialogCaller.showLoginDialog(undefined, true)} type="button">
          {tMenu.login_or_register}
        </button>
      </div>
    </section>
  );
};

export default AccountCard;
