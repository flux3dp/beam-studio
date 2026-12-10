import React from 'react';

import AlertIcons from '@core/app/icons/alerts/AlertIcons';
import { DEFAULT_ERROR_REPORT_PREFERENCE } from '@core/helpers/error-report/preference';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import { SettingSelect, SettingSwitch, useSettingStore } from '../shared';

import styles from './Privacy.module.scss';

const POLICY_EXTERNAL_ID = 'privacy-policy-external';

function Privacy(): React.JSX.Element {
  const lang = useI18n();
  const { getConfig, setConfig } = useSettingStore();

  return (
    <>
      <SettingSwitch
        checked={getConfig('enable-sentry')}
        description={lang.settings.share_with_flux_description}
        id="set-sentry"
        label={lang.settings.share_with_flux}
        onChange={(e) => setConfig('enable-sentry', e)}
      />
      <SettingSelect
        description={lang.error_report.setting_description}
        id="set-error-report-upload"
        label={lang.error_report.setting_label}
        onChange={(value) => setConfig('error-report-upload', value)}
        options={[
          { label: lang.error_report.always, value: 'always' },
          { label: lang.error_report.ask, value: 'ask' },
          { label: lang.error_report.never, value: 'never' },
        ]}
        value={getConfig('error-report-upload') ?? DEFAULT_ERROR_REPORT_PREFERENCE}
      />
      <div className={styles.policy}>
        <a
          aria-describedby={POLICY_EXTERNAL_ID}
          className={styles['policy-link']}
          href={lang.machine_linking.privacy_policy_link}
          onClick={(e) => {
            e.preventDefault();
            browser.open(lang.machine_linking.privacy_policy_link);
          }}
        >
          {lang.machine_linking.privacy_policy}
          <span aria-hidden className={styles['policy-icon']}>
            <AlertIcons.ExtLink />
          </span>
        </a>
        <span className={styles['visually-hidden']} id={POLICY_EXTERNAL_ID}>
          {lang.settings.help_opens_externally}
        </span>
      </div>
    </>
  );
}

export default Privacy;
