import React, { type ReactNode, useMemo } from 'react';

import { Avatar, Flex, Tag } from 'antd';
import { sprintf } from 'sprintf-js';

import dialogCaller from '@core/app/actions/dialog-caller';
import ThemedButton from '@core/app/components/welcome/ThemedButton';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import type { IUser } from '@core/interfaces/IUser';

import styles from './UserInfo.module.scss';

interface Props {
  user: IUser | null;
}

const UserInfo = ({ user }: Props): ReactNode => {
  const {
    beambox: {
      ai_upscale_panel: { credit_amount: tCreditAmount },
    },
    topbar: { menu: tMenu },
    welcome_page: t,
  } = useI18n();
  const isMobile = useIsMobile();
  const nickname: string | undefined = useMemo(() => user?.info?.nickname ?? user?.email, [user]);
  // AI credits only: the subscription's credits are a separate balance, shown in the credit dialog
  const credit = user?.info?.credit;
  const creditText = Number.isFinite(credit) ? sprintf(tCreditAmount, credit) : null;
  // the email doubles as the nickname when there is none: say it once
  const profileLabel = [...new Set([tMenu.my_account, nickname, user?.email, creditText].filter(Boolean))].join(', ');

  return (
    <div className={styles.info}>
      {user ? (
        <button
          aria-haspopup="dialog"
          aria-label={profileLabel}
          className={styles['user-profile-btn']}
          onClick={() => dialogCaller.showFluxCreditDialog()}
          type="button"
        >
          <Flex align="center" gap={isMobile ? 16 : 12}>
            <Avatar
              alt=""
              className={styles.avatar}
              icon={<TopBarIcons.Account className={styles['default-avatar']} />}
              size={isMobile ? 40 : 44}
              src={user?.info?.avatar || undefined}
            />
            <Flex align="start" className={styles.text} justify="center" vertical>
              <div className={styles.nickname} title={isMobile ? undefined : nickname}>
                {nickname}
              </div>
              <div className={styles.email} title={isMobile ? undefined : user.email}>
                {user.email}
              </div>
              {creditText && (
                <Tag bordered={false} className={styles.credits}>
                  {creditText}
                </Tag>
              )}
            </Flex>
          </Flex>
        </button>
      ) : (
        <div className={styles['login-hint']}>{t.not_login_placeholder}</div>
      )}

      <div className={styles['action-section']}>
        {user ? (
          <ThemedButton
            block
            icon={<TopBarIcons.Account />}
            onClick={() => browser.open(t.member_center_url)}
            size="large"
            theme="outline"
          >
            {t.member_center}
          </ThemedButton>
        ) : (
          <ThemedButton block onClick={() => dialogCaller.showLoginDialog()} size="large" theme="outline">
            {tMenu.login_or_register}
          </ThemedButton>
        )}
      </div>
    </div>
  );
};

export default UserInfo;
