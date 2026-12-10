import React, { useCallback, useEffect, useId, useState } from 'react';
import type { Ref } from 'react';

import { ExportOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';

import FluxIcons from '@core/app/icons/flux/FluxIcons';
import { getInfo } from '@core/helpers/api/flux-id';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import type { IUser } from '@core/interfaces/IUser';

import { AI_COST_PER_IMAGE } from '../constants';

import styles from './StickyFooter.module.scss';

interface Props {
  buyLink: string;
  className?: string;
  generateButtonRef?: Ref<HTMLButtonElement>;
  isDisabled: boolean;
  maxImages: number;
  onGenerate: () => void;
  onSignIn: () => void;
  ref?: Ref<HTMLDivElement>;
  user: IUser | null;
}

const StickyFooter = ({
  buyLink,
  className,
  generateButtonRef,
  isDisabled,
  maxImages,
  onGenerate,
  onSignIn,
  ref,
  user,
}: Props) => {
  const lang = useI18n();
  const t = lang.beambox.ai_generate;
  const descriptionId = useId();
  const credit: number | undefined = user?.info?.credit ?? undefined;
  // Signed in, but the account info has not arrived yet (sign-in publishes the email first)
  const isBalancePending = Boolean(user) && credit === undefined;
  const [isBalanceUnavailable, setIsBalanceUnavailable] = useState(false);

  const refreshBalance = useCallback(async () => {
    setIsBalanceUnavailable(false);

    const res = await getInfo({ silent: true });

    if (!res || res.status === 'error') setIsBalanceUnavailable(true);
  }, []);

  useEffect(() => {
    if (isBalancePending) refreshBalance();
    else setIsBalanceUnavailable(false);
  }, [isBalancePending, refreshBalance]);

  if (!user) {
    return (
      <div className={className || styles['button-section']} ref={ref}>
        <Button
          block
          className={styles['generate-button']}
          onClick={onSignIn}
          ref={generateButtonRef}
          size="large"
          type="primary"
        >
          {t.form.sign_in_to_generate}
        </Button>
        <div className={styles['credits-info']}>
          <span className={styles['sign-up-hint']}>{lang.welcome_page.not_login_placeholder}</span>
        </div>
      </div>
    );
  }

  const purchasePage = isWeb()
    ? lang.beambox.popup.ai_credit.purchase_page_tab
    : lang.beambox.popup.ai_credit.purchase_page_browser;

  return (
    <div className={className || styles['button-section']} ref={ref}>
      <Button
        block
        className={styles['generate-button']}
        disabled={isDisabled || isBalancePending}
        onClick={onGenerate}
        ref={generateButtonRef}
        size="large"
        type="primary"
      >
        {t.form.generate}
      </Button>
      <div className={styles['credits-info']}>
        <span className={styles['credits-required']}>
          {t.form.credit_required} <span className={styles.number}>{(AI_COST_PER_IMAGE * maxImages).toFixed(2)}</span>
        </span>
        {isBalanceUnavailable ? (
          <span className={styles['balance-unavailable']}>
            <span role="status">{t.form.balance_unavailable}</span>
            <Button onClick={refreshBalance} size="small">
              {t.retry}
            </Button>
          </span>
        ) : (
          <>
            <Tooltip title={purchasePage} trigger={['hover', 'focus']}>
              <a
                aria-busy={isBalancePending}
                aria-describedby={descriptionId}
                className={styles['credits-balance']}
                href={buyLink}
                onClick={(e) => {
                  e.preventDefault();
                  browser.open(buyLink);
                }}
              >
                <span aria-hidden className={styles['credit-icon']}>
                  <FluxIcons.FluxCredit />
                </span>
                <span className={styles['balance-label']}>{lang.beambox.ai_upscale_panel.credit_balance}</span>
                <span className={styles['ai-credit']}>{isBalancePending ? '–' : String(credit)}</span>
                <ExportOutlined aria-hidden className={styles['external-icon']} />
              </a>
            </Tooltip>
            <span hidden id={descriptionId}>
              {purchasePage}
            </span>
          </>
        )}
      </div>
    </div>
  );
};

export default StickyFooter;
