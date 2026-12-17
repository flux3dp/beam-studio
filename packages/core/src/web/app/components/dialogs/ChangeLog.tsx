import type { ReactNode } from 'react';
import React, { useMemo } from 'react';

import { Button } from 'antd';

import DraggableModal from '@core/app/widgets/DraggableModal';
import { getActiveLang } from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import changelog from '@core/implementations/changelog';
import type { IChangeLogContent } from '@core/interfaces/IChangeLog';

import styles from './ChangeLog.module.scss';

interface Props {
  onClose: () => void;
}

function ChangeLog({ onClose }: Props): ReactNode {
  const {
    change_logs: t,
    global: tGlobal,
    topbar: { menu: tMenu },
  } = useI18n();
  const changeLogs = useMemo(() => {
    // `t` changes whenever the language does; getActiveLang also covers the default language
    // when no 'active-lang' has been saved yet.
    // Intentional: every Chinese UI (zh-tw and zh-cn) gets the Traditional Chinese notes, all others English.
    const isTw = getActiveLang()?.startsWith('zh');
    const CHANGES = isTw ? changelog.CHANGES_TW : changelog.CHANGES_EN;
    const logLang = isTw ? 'zh-Hant' : 'en';
    // the web shares the desktop app's list and leaves out what only concerns the desktop app
    const web = isWeb();
    const logs: React.JSX.Element[] = [];

    for (const key of Object.keys(CHANGES) as Array<keyof IChangeLogContent>) {
      const entries = CHANGES[key]
        .filter((entry) => !(web && typeof entry === 'object' && entry.desktopOnly))
        .map((entry) => (typeof entry === 'string' ? entry : entry.text));

      if (entries.length > 0) {
        logs.push(<strong key={key}>{t[key]}</strong>);
        entries.forEach((entry, i) => {
          logs.push(
            <div className={styles.item} key={`${key}-${i}`}>
              <span className={styles.index}>{`${i + 1}.`}</span>
              <span className={styles.log} lang={logLang}>
                {entry}
              </span>
            </div>,
          );
        });
      }
    }

    return logs;
  }, [t]);

  if (changeLogs.length === 0) {
    onClose();

    return null;
  }

  const renderVersion = () => {
    const { version } = window.FLUX;

    // Web has no app version; use a plain title
    if (isWeb()) return tMenu.change_logs;

    return (
      <div className="app">
        {`📖 Beam Studio ${version.replace('-', ' ')} `}
        {t.change_log}
      </div>
    );
  };

  return (
    <DraggableModal
      centered
      footer={[
        <Button key="older-version" onClick={() => browser.open(t.help_center_url)}>
          {t.see_older_version}
        </Button>,
        <Button key="ok" onClick={onClose} type="primary">
          {tGlobal.ok}
        </Button>,
      ]}
      onCancel={onClose}
      open
      scrollableContent
      title={renderVersion()}
    >
      <div>{changeLogs}</div>
    </DraggableModal>
  );
}

export default ChangeLog;
