import React from 'react';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import RetentionSetting from '@core/app/components/JobHistory/RetentionSetting';
import { isAppearanceDevEnabled } from '@core/helpers/appearance/system';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import enableJobNotifications from '@core/helpers/notification/enableJobNotifications';
import useI18n from '@core/helpers/useI18n';

import { AboutInfo, SettingsCard, SettingSelect, SettingSwitch, useSettingStore } from '../shared';

import AppearanceSetting from './AppearanceSetting';

interface Props {
  changeActiveLang: (val: string) => void;
  supportedLangs: Record<string, string>;
  wrapped?: boolean;
}

function General({ changeActiveLang, supportedLangs, wrapped = false }: Props): React.JSX.Element {
  const lang = useI18n();
  const { getConfig, getPreference, setConfig, setPreference } = useSettingStore();
  const langOptions = Object.keys(supportedLangs).map((value) => ({ label: supportedLangs[value], value }));

  const Wrapper = wrapped ? SettingsCard : React.Fragment;

  const handleNotificationChange = async (checked: boolean): Promise<void> => {
    if (!checked) {
      setConfig('notification', false);

      return;
    }

    // asked here, in the click: Firefox only shows the permission prompt for a user gesture
    const result = await enableJobNotifications((enabled) => setConfig('notification', enabled));

    if (result !== 'granted' && result !== 'error') {
      // denied before or just now: the switch stays off, so say why instead of doing nothing
      MessageCaller.openMessage({ content: lang.settings.notification_blocked, level: MessageLevel.WARNING });
    }
  };

  return (
    <>
      {!isWeb() && (
        <Wrapper>
          <AboutInfo />
          <SettingSwitch
            checked={getConfig('auto_check_update')}
            id="set-auto-update"
            label={lang.settings.check_updates}
            onChange={(e) => setConfig('auto_check_update', e)}
          />
        </Wrapper>
      )}
      <Wrapper>
        <SettingSelect
          ariaLabel={lang.settings.language}
          defaultValue={i18n.getActiveLang()}
          id="select-lang"
          label={lang.settings.language}
          onChange={changeActiveLang}
          options={langOptions}
        />
        {/* not public yet: only with the appearance development setting (design-tokens-and-dark-mode PRD) */}
        {isAppearanceDevEnabled() && <AppearanceSetting />}
      </Wrapper>
      {typeof Notification !== 'undefined' && (
        <Wrapper>
          <SettingSwitch
            checked={getConfig('notification')}
            id="set-notifications"
            label={lang.settings.notifications}
            onChange={handleNotificationChange}
          />
        </Wrapper>
      )}
      <Wrapper>
        <SettingSwitch
          checked={getPreference('show_banners')}
          id="set-show-banners"
          label={lang.settings.show_banners}
          onChange={(e) => setPreference('show_banners', e)}
        />
      </Wrapper>
      <Wrapper>
        <RetentionSetting />
      </Wrapper>
    </>
  );
}

export default General;
