import React, { useMemo } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Input } from 'antd';
import classNames from 'classnames';

import GridGuide from '@core/app/components/welcome/GridGuide';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './TabHelpCenter.module.scss';
import ThemedButton from './ThemedButton';

interface Guide {
  category: number;
  /** Work area models this guide is about, to bring the user's own machine to the front */
  models?: WorkAreaModel[];
  name: string;
  src: string;
}

// The software guide applies to everyone, so it leads the list
const softwareGuide: Guide = {
  category: 360000126835,
  name: 'Beam Studio',
  src: 'core-img/BeamStudio-logo.png',
};

const machineGuides: Guide[] = [
  {
    category: 14101381797647,
    models: ['fhx2rf'],
    name: 'HEXA RF',
    src: 'core-img/init-panel/hexa-rf-real.webp',
  },
  {
    category: 13025863120655,
    models: ['fbm2'],
    name: 'beamo II',
    src: 'core-img/init-panel/beamo2-real.webp',
  },
  {
    category: 10647778378639,
    models: ['fbb2'],
    name: 'Beambox II',
    src: 'core-img/init-panel/beambox-2-real.png',
  },
  {
    category: 10552359659535,
    models: ['fpm1'],
    name: 'Promark',
    src: 'core-img/init-panel/promark-series-real.png',
  },
  {
    category: 7104732498447,
    models: ['ado1'],
    name: 'Ador',
    src: 'core-img/init-panel/ador-real.png',
  },
  {
    category: 360000108616,
    models: ['fbm1'],
    name: 'beamo',
    src: 'core-img/init-panel/beamo-real.webp',
  },
  {
    category: 360000121176,
    models: ['fbb1b', 'fbb1p'],
    name: 'Beambox (Pro)',
    src: 'core-img/init-panel/beambox-pro-real.png',
  },
  {
    category: 4406510807823,
    models: ['fhexa1'],
    name: 'HEXA',
    src: 'core-img/init-panel/hexa-real.webp',
  },
  {
    category: 360000142376,
    name: 'Beam Air',
    src: 'core-img/init-panel/beam-air-real.png',
  },
  {
    category: 9071046535567,
    name: 'Beam Air Pro',
    src: 'core-img/init-panel/beam-air-pro-real.png',
  },
];

const TabHelpCenter = () => {
  const {
    recent_errors: recent,
    topbar: { menu: tMenu },
    welcome_page: { help_center: t },
  } = useI18n();
  const activeLang = useStorageStore((state) => state['active-lang']);
  const workarea = useDocumentStore((state) => state.workarea);
  const helpCenterUrl = useMemo(() => {
    return activeLang === 'zh-tw' ? 'https://support.flux3dp.com/hc/zh-tw' : 'https://support.flux3dp.com/hc/en-us';
  }, [activeLang]);
  // Software first, then the machine the user works with, then the rest in catalogue order
  const guides = useMemo(() => {
    const isOwn = (guide: Guide) => Boolean(guide.models?.includes(workarea));

    return [softwareGuide, ...machineGuides.filter(isOwn), ...machineGuides.filter((guide) => !isOwn(guide))];
  }, [workarea]);

  const search = (value: string) => {
    const query = value.trim();

    if (query) browser.open(`${helpCenterUrl}/search?query=${encodeURIComponent(query)}`);
  };

  return (
    <div>
      <div className={styles.title}>
        <QuestionCircleOutlined /> {tMenu.help_center}
      </div>
      <div className={styles.subtitle}>{t.subtitle}</div>
      <div className={classNames(styles.content, styles.actions)}>
        <Input.Search
          allowClear
          aria-label={t.search_placeholder}
          className={styles.search}
          onSearch={search}
          placeholder={t.search_placeholder}
        />
        <div className={styles.buttons}>
          <ThemedButton onClick={() => browser.open(helpCenterUrl)} theme="yellow">
            {t.visit_help_center}
          </ThemedButton>
          <ThemedButton onClick={() => browser.open(`${helpCenterUrl}/requests/new`)} theme="outline">
            {t.submit_request}
          </ThemedButton>
          <ThemedButton
            onClick={async () => {
              const { showRecentErrors } = await import('@core/app/components/dialogs/RecentErrors/open');

              showRecentErrors();
            }}
            theme="outline"
          >
            {recent.title}
          </ThemedButton>
        </div>
      </div>
      <div className={styles.title}>{t.guides}</div>
      <div className={styles.subtitle}>{t.guides_subtitle}</div>
      <div className={classNames(styles.content, styles.guides)}>
        {guides.map((guide) => (
          <GridGuide baseUrl={helpCenterUrl} guide={guide} key={guide.category} />
        ))}
      </div>
    </div>
  );
};

export default TabHelpCenter;
