import React, { useEffect, useId, useRef, useState } from 'react';

import { ExportOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { Button, Space, Tooltip } from 'antd';
import { sprintf } from 'sprintf-js';

import FluxIcons from '@core/app/icons/flux/FluxIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import { getCurrentUser, signOut } from '@core/helpers/api/flux-id';
import isFluxPlusActive from '@core/helpers/is-flux-plus-active';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './FluxCredit.module.scss';
import FluxPlusModal from './FluxPlusModal';

export type FluxCreditReason = 'account' | 'signed-in';

interface CreditRowProps {
  amount: number;
  amountClassName: string;
  buyLink: string;
  descriptionId: string;
  helpLabel: string;
  label: string;
  tooltip: string;
}

const CreditRow = ({ amount, amountClassName, buyLink, descriptionId, helpLabel, label, tooltip }: CreditRowProps) => {
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  return (
    <div className={styles['credit-container']}>
      <Tooltip onOpenChange={setIsHelpOpen} open={isHelpOpen} title={tooltip} trigger={['hover', 'focus', 'click']}>
        <Button
          aria-label={helpLabel}
          className={styles['help-button']}
          icon={<QuestionCircleOutlined />}
          onKeyDown={(e) => {
            // Escape dismisses the explanation before the dialog
            if (e.key === 'Escape' && isHelpOpen) {
              e.stopPropagation();
              setIsHelpOpen(false);
            }
          }}
          size="small"
          type="text"
        />
      </Tooltip>
      <a
        aria-describedby={descriptionId}
        className={styles['credit-link']}
        href={buyLink}
        onClick={(e) => {
          e.preventDefault();
          browser.open(buyLink);
        }}
      >
        <span>{label}</span>
        <span aria-hidden className={styles['credit-icon']}>
          <FluxIcons.FluxCredit />
        </span>
        <span className={amountClassName}>{amount}</span>
        <ExportOutlined aria-hidden className={styles['external-icon']} />
      </a>
    </div>
  );
};

interface Props {
  onClose: () => void;
  /** 'signed-in' right after an ordinary sign-in; 'account' when opened from the avatar or profile */
  reason?: FluxCreditReason;
}

const FluxCredit = ({ onClose, reason = 'account' }: Props): React.JSX.Element => {
  const LANG = useI18n();
  const lang = LANG.flux_id_login;
  const isMobile = useIsMobile();
  const { email, info } = getCurrentUser()!;
  const headingRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const descriptionId = useId();
  const isSignedIn = reason === 'signed-in';
  const buyLink = LANG.beambox.popup.ai_credit.buy_link;
  const purchasePage = isWeb()
    ? LANG.beambox.popup.ai_credit.purchase_page_tab
    : LANG.beambox.popup.ai_credit.purchase_page_browser;

  useEffect(() => {
    const heading = headingRef.current;

    if (!heading) return;

    // Name the dialog from its visible heading and start there
    heading.closest('[role="dialog"]')?.setAttribute('aria-labelledby', headingId);
    heading.focus();
  }, [headingId]);

  return (
    <FluxPlusModal onClose={onClose}>
      <div className={styles.content}>
        {isSignedIn && !isMobile && <img alt="" src="core-img/flux-plus/man-high-five.jpg" />}
        <div className={styles.head}>
          <div aria-level={2} className={styles.title} id={headingId} ref={headingRef} role="heading" tabIndex={-1}>
            {isSignedIn ? lang.login_success : LANG.topbar.menu.my_account}
          </div>
          {isSignedIn && <div className={styles.subtitle}>{lang.flux_plus.thank_you}</div>}
        </div>
        <div className={styles.info}>
          <div>
            {lang.email}: <span className={styles.email}>{email}</span>
          </div>
          {info?.subscription?.is_valid && (
            <CreditRow
              amount={info?.subscription?.credit || 0}
              amountClassName={styles['flux-credit']}
              buyLink={buyLink}
              descriptionId={descriptionId}
              helpLabel={sprintf(lang.flux_plus.credit_help, lang.flux_plus.flux_credit_label)}
              label={lang.flux_plus.flux_credit_label}
              tooltip={lang.flux_plus.flux_credit_tooltip}
            />
          )}
          <CreditRow
            amount={info?.credit || 0}
            amountClassName={styles['ai-credit']}
            buyLink={buyLink}
            descriptionId={descriptionId}
            helpLabel={sprintf(lang.flux_plus.credit_help, lang.flux_plus.ai_credit_label)}
            label={lang.flux_plus.ai_credit_label}
            tooltip={lang.flux_plus.ai_credit_tooltip}
          />
          <span hidden id={descriptionId}>
            {purchasePage}
          </span>
        </div>
        <Space className={styles.footer} direction="vertical">
          {isFluxPlusActive && (
            <Button block onClick={() => browser.open(lang.flux_plus.member_center_url)} type="primary">
              {lang.flux_plus.goto_member_center}
            </Button>
          )}
          <Button
            block
            onClick={async () => {
              await signOut();
              onClose();
            }}
            type="default"
          >
            {LANG.topbar.menu.logout}
          </Button>
        </Space>
      </div>
    </FluxPlusModal>
  );
};

export default FluxCredit;
