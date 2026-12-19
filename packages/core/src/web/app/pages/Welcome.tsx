import React, { type DragEvent, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';

import {
  AppstoreOutlined,
  CloudOutlined,
  ExportOutlined,
  FolderOpenOutlined,
  LikeOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  SettingOutlined,
  ShoppingOutlined,
} from '@ant-design/icons';
import { Tooltip } from 'antd';
import { CapsuleTabs } from 'antd-mobile';
import classNames from 'classnames';

import beamboxGlobalInteraction from '@core/app/actions/beambox/beambox-global-interaction';
import funcs from '@core/app/actions/beambox/svgeditor-function-wrapper';
import tabController from '@core/app/actions/tabController';
import Tabs from '@core/app/components/beambox/TopBar/tabs/Tabs';
import RecentFilesPanel from '@core/app/components/browserCopies/RecentFilesPanel';
import useBrowserCopiesLanding from '@core/app/components/browserCopies/useBrowserCopiesLanding';
import WelcomeNotice from '@core/app/components/browserCopies/WelcomeNotice';
import Chat from '@core/app/components/Chat';
import { isPcbCandidate, openPcbSet } from '@core/app/components/dialogs/PcbPrototype/entry';
import WelcomeTemplates from '@core/app/components/ProjectTemplates/WelcomeTemplates';
import { showSettingsModal } from '@core/app/components/settings/modal/SettingsModal';
import type { IBanner } from '@core/app/components/welcome/Banners';
import Banners from '@core/app/components/welcome/Banners';
import MachineTemplates from '@core/app/components/welcome/MachineTemplates';
import StartSection from '@core/app/components/welcome/StartSection';
import TabFlux101 from '@core/app/components/welcome/TabFlux101';
import TabFollowUs from '@core/app/components/welcome/TabFollowUs';
import TabHelpCenter from '@core/app/components/welcome/TabHelpCenter';
import TabMyCloud from '@core/app/components/welcome/TabMyCloud';
import TabRecentFiles from '@core/app/components/welcome/TabRecentFiles';
import ThemedButton from '@core/app/components/welcome/ThemedButton';
import UserInfo from '@core/app/components/welcome/UserInfo';
import useWelcomeAudience from '@core/app/components/welcome/useWelcomeAudience';
import { MenuEvents, MiscEvents } from '@core/app/constants/ipcEvents';
import FluxIcons from '@core/app/icons/flux/FluxIcons';
import { DmktIcon } from '@core/app/icons/icons';
import LeftPanelIcons from '@core/app/icons/left-panel/LeftPanelIcons';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { axiosFluxId, fluxIDEvents, getCurrentUser } from '@core/helpers/api/flux-id';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { checkTabCount, setFileInAnotherTab } from '@core/helpers/fileImportHelper';
import { hashMap } from '@core/helpers/hashHelper';
import isWeb from '@core/helpers/is-web';
import localeHelper from '@core/helpers/locale-helper';
import { isMac } from '@core/helpers/system-helper';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import communicator from '@core/implementations/communicator';
import storage from '@core/implementations/storage';
import type { IUser } from '@core/interfaces/IUser';

import styles from './Welcome.module.scss';

type MenuKey = 'beamy' | 'dmkt' | 'flux-101' | 'follow' | 'help-center' | 'my-cloud' | 'recent-files' | 'templates';

/** `select-tab` (MenuKey): the Help menu's FLUX 101 item switches to the embedded tab instead of opening the window. */
const welcomeEvents = eventEmitterFactory.createEventEmitter('welcome');

/**
 * The tab last chosen in this session, restored when the page is shown again (on the web, Home reloads
 * the page). Kept in sessionStorage rather than the URL: `isAtPage('welcome')` compares the whole hash,
 * so a `?tab=` query would make every caller think the app is elsewhere.
 */
const LAST_TAB_KEY = 'welcome-last-tab';
const RESTORABLE_TABS: ReadonlyArray<MenuKey> = [
  'beamy',
  'flux-101',
  'follow',
  'help-center',
  'my-cloud',
  'recent-files',
  'templates',
];

const getLastTab = (): MenuKey | null => {
  try {
    const key = sessionStorage.getItem(LAST_TAB_KEY);

    return RESTORABLE_TABS.find((tab) => tab === key) ?? null;
  } catch {
    return null;
  }
};

const rememberTab = (key: MenuKey): void => {
  try {
    sessionStorage.setItem(LAST_TAB_KEY, key);
  } catch {
    // storage unavailable: the page then opens on its default tab, as before
  }
};

interface MenuItem {
  icon: ReactNode;
  /** Leaves the app for a website instead of switching the tab */
  isExternal?: boolean;
  key: MenuKey;
  label: string;
}

// Session restoration can precede the account loading, which changes the space left for navigation.
const keepCurrentItemVisible = (button: HTMLButtonElement | null) => {
  const menu = button?.closest('nav');

  if (!button || !menu?.parentElement) return;

  const sidebar = menu.parentElement;
  const reveal = () => {
    if (sidebar.contains(document.activeElement) && document.activeElement !== button) return;

    // Compare with the unscrolled position so a growing profile cannot leave half a button at either edge.
    const bottom = button.getBoundingClientRect().bottom + sidebar.scrollTop;

    if (bottom > sidebar.getBoundingClientRect().bottom && menu.scrollHeight <= sidebar.clientHeight) {
      menu.scrollIntoView?.({ block: 'start' });
    } else {
      button.scrollIntoView?.({ block: 'nearest' });
    }
  };

  reveal();

  if (typeof ResizeObserver === 'undefined') return;

  const observer = new ResizeObserver(reveal);

  observer.observe(sidebar);
  observer.observe(menu);

  if (menu.previousElementSibling) observer.observe(menu.previousElementSibling);

  return () => observer.disconnect();
};

const twBanner: IBanner = {
  image_desktop: 'core-img/welcome-page/banner_tw_desktop.png',
  image_mobile: 'core-img/welcome-page/banner_tw_mobile.png',
  url: 'https://tw-shop.flux3dp.com/',
};

const naBanner: IBanner = {
  image_desktop: 'core-img/welcome-page/banner_na_desktop.jpg',
  image_mobile: 'core-img/welcome-page/banner_na_mobile.jpg',
  url: 'https://shop.flux3dp.com/',
};

const Welcome = (): ReactNode => {
  const {
    beamy: tBeamy,
    flux_101: tFlux101,
    my_cloud: tMyCloud,
    project_templates: tTemplates,
    topbar: { menu: tMenu },
    welcome_page: t,
  } = useI18n();
  const activeLang = useStorageStore((state) => state['active-lang']) ?? 'en';
  const showBanners = useGlobalPreferenceStore((state) => state.show_banners);
  const isMobile = useIsMobile();
  const [currentUser, setCurrentUser] = useState<IUser | null>(getCurrentUser());
  const [banners, setBanners] = useState<IBanner[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const setUser = useCallback((user: IUser | null) => setCurrentUser(user ? { ...user } : user), []);
  const isDesktopMac = useMemo(() => !isWeb() && isMac(), []);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const { hasMachine, isNewcomer } = useWelcomeAudience();
  // A tab chosen earlier in this session comes back. Otherwise the desktop lands on Recent Files, the page's
  // home. The web lands there too for someone who has not added a machine (Start is there); with a machine it
  // lands on My Cloud unless there is a draft or copies are kept (useBrowserCopiesLanding).
  const [lastTab] = useState(getLastTab);
  const [activeKey, setActiveKey] = useState<MenuKey>(
    () => lastTab ?? (isWeb() && useStorageStore.getState()['selected-device'] ? 'my-cloud' : 'recent-files'),
  );

  useBrowserCopiesLanding(() => {
    if (!lastTab) setActiveKey((key) => (key === 'my-cloud' ? 'recent-files' : key));
  });

  // Every choice of a tab (the sidebar, the Help menu, the course card) is remembered; the landing above is not
  const selectTab = useCallback((key: MenuKey) => {
    setActiveKey(key);
    rememberTab(key);
  }, []);

  const defaultShopBanner = useMemo(() => {
    if (localeHelper.isTw) return twBanner;
    else if (localeHelper.isNorthAmerica) return naBanner;
    else return null;
  }, []);

  const fetchBanners = useCallback(async () => {
    if (!showBanners) {
      setBanners([]);

      return;
    }

    try {
      let lang = activeLang;

      if (localeHelper.isNorthAmerica) lang = '_na';
      else if (localeHelper.isTw) lang = '_tw';

      const resp = await axiosFluxId.get(`/api/beam-studio/banners?locale=${lang}`);

      if (resp.data.banners.length > 0) {
        setBanners(resp.data.banners);

        return;
      }
    } catch (error) {
      console.error('Failed to fetch banners:', error);
    }
    setBanners(defaultShopBanner ? [defaultShopBanner] : []);
  }, [showBanners, activeLang, defaultShopBanner]);

  useEffect(() => {
    fetchBanners();
  }, [fetchBanners]);

  useEffect(() => {
    if (!isWeb() && !tabController.getIsWelcomeTab()) {
      // Fix tab content after reset
      window.location.hash = hashMap.editor;
    } else {
      const onFullScreenChange = (_: unknown, isFullScreen: boolean) => setIsFullScreen(isFullScreen);

      communicator.on(MiscEvents.WindowFullscreen, onFullScreenChange);
      communicator.on(MenuEvents.NewAppMenu, beamboxGlobalInteraction.attach);
      beamboxGlobalInteraction.attach();
      welcomeEvents.on('select-tab', selectTab);
      window.homePage = hashMap.welcome;
      setIsLoading(false);
      communicator.send(MiscEvents.FrontendReady);

      // First-run setup ended with "Start Creating!": open the editor tab it promised, once.
      // The flag is consumed before acting so a reload or second mount never opens another tab.
      if (!isWeb() && storage.get('open-editor-after-setup')) {
        storage.removeAt('open-editor-after-setup');

        if (checkTabCount()) tabController.addNewTab();
      }

      return () => {
        welcomeEvents.off('select-tab', selectTab);
        beamboxGlobalInteraction.detach();
        communicator.off(MenuEvents.NewAppMenu, beamboxGlobalInteraction.attach);
        communicator.off(MiscEvents.WindowFullscreen, onFullScreenChange);
      };
    }
  }, [selectTab]);

  useEffect(() => {
    fluxIDEvents.on('update-user', setUser);
    // Init user again in case it was updated before fluxIDEvents.on
    setUser(getCurrentUser());

    return () => {
      fluxIDEvents.off('update-user', setUser);
    };
  }, [setUser]);

  const sections: Array<{ items: MenuItem[]; key: keyof typeof t.sections }> = [
    {
      items: [
        { icon: <FolderOpenOutlined />, key: 'recent-files', label: t.recent_files },
        { icon: <CloudOutlined />, key: 'my-cloud', label: tMyCloud.title },
        { icon: <AppstoreOutlined />, key: 'templates', label: tTemplates.templates },
      ],
      key: 'documents',
    },
    {
      items: [
        { icon: <LeftPanelIcons.Book className={styles['book-icon']} />, key: 'flux-101', label: tFlux101.title },
        {
          icon: <QuestionCircleOutlined className={isMobile ? undefined : styles['help-icon']} />,
          key: 'help-center',
          label: tMenu.help_center,
        },
        { icon: <LeftPanelIcons.Beamy className={styles['beamy-icon']} />, key: 'beamy', label: tBeamy.ask },
      ],
      key: 'resources',
    },
    {
      items: [
        { icon: <LikeOutlined />, key: 'follow', label: tMenu.follow_us },
        {
          icon: <DmktIcon className={styles['dmkt-icon']} />,
          isExternal: true,
          key: 'dmkt',
          label: 'Design Market',
        },
      ],
      key: 'community',
    },
  ];
  const menuItems = sections.flatMap(({ items }) => items);

  // Once opened, Beamy stays mounted (hidden) so switching tabs does not reload the chat and lose the conversation
  const [hasOpenedBeamy, setHasOpenedBeamy] = useState(false);

  if (activeKey === 'beamy' && !hasOpenedBeamy) setHasOpenedBeamy(true);

  const onChangeActiveKey = (key: 'shop' | MenuKey) => {
    if (key === 'dmkt') {
      browser.open(tMenu.link.design_market);
    } else if (key === 'shop') {
      browser.open(defaultShopBanner!.url);
    } else {
      selectTab(key);
    }
  };

  const contents = {
    beamy: null,
    dmkt: null,
    'flux-101': <TabFlux101 />,
    follow: <TabFollowUs />,
    'help-center': <TabHelpCenter />,
    'my-cloud': <TabMyCloud user={currentUser} />,
    'recent-files': isWeb() ? <RecentFilesPanel /> : <TabRecentFiles />,
    templates: <WelcomeTemplates />,
  };

  // Without these the browser opens a dropped file itself and leaves the app; open it in the editor like Open does
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;

    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const onDrop = async (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;

    e.preventDefault();

    const file = e.dataTransfer.files[0];

    if (!file) return;

    try {
      const files = Array.from(e.dataTransfer.files);

      if (files.some(isPcbCandidate) && (await openPcbSet(files))) return;

      await setFileInAnotherTab({ data: file, type: 'normal' });
    } catch (error) {
      console.error('Failed to open the dropped file:', error);
    }
  };

  const isFullTab = useMemo(() => activeKey === 'beamy' || activeKey === 'flux-101', [activeKey]);
  // Recent Files is the page's home and the only tab with Start, the machine's templates and promotions: every
  // other tab opens on what it is named for, not on the same blocks to scroll past. Start is for someone new
  // (no machine, no files); anyone else sees their files first, then projects for their machine, then news.
  const isHome = activeKey === 'recent-files';
  const showsStart = isHome && isNewcomer;
  const showsMachineTemplates = isHome && hasMachine;

  return isLoading ? (
    <div />
  ) : (
    <div className={styles.container} onDragOver={onDragOver} onDrop={onDrop}>
      {!isWeb() && (
        <div
          className={classNames(styles['top-bar'], {
            [styles.draggable]: isDesktopMac,
            [styles.mac]: isDesktopMac,
            [styles.space]: isDesktopMac && !isFullScreen,
          })}
        >
          <Tabs inverse />
        </div>
      )}
      <div className={styles.header}>
        <div className={styles.logo}>
          <FluxIcons.FluxLogo />
        </div>
        {isWeb() && (
          // The desktop app reaches Preferences from its menu; the web app has no menu, so it gets a button here
          <Tooltip title={tMenu.preferences}>
            <ThemedButton
              aria-haspopup="dialog"
              aria-label={tMenu.preferences}
              className={classNames({ [styles['touch-target']]: isMobile })}
              ghost
              icon={<SettingOutlined />}
              id="welcome-preferences"
              onClick={() =>
                showSettingsModal(undefined, undefined, () =>
                  setTimeout(() => document.getElementById('welcome-preferences')?.focus()),
                )
              }
              theme="white"
            />
          </Tooltip>
        )}
        {/* icon-only on mobile: name them there; on desktop the visible text is the name */}
        <ThemedButton
          aria-label={isMobile ? tMenu.open : undefined}
          className={classNames({ [styles['touch-target']]: isMobile })}
          ghost
          icon={<FolderOpenOutlined />}
          onClick={funcs.importImage}
          theme="white"
          title={isMobile ? tMenu.open : undefined}
        >
          {!isMobile && tMenu.open}
        </ThemedButton>
        <ThemedButton
          aria-label={isMobile ? t.new_project : undefined}
          className={classNames({ [styles['touch-target']]: isMobile })}
          icon={<PlusOutlined />}
          onClick={funcs.clearScene}
          theme="yellow"
          title={isMobile ? t.new_project : undefined}
        >
          {!isMobile && t.new_project}
        </ThemedButton>
      </div>
      <div className={styles.content}>
        <div className={styles.sidebar}>
          <UserInfo user={currentUser} />
          {isMobile ? (
            <CapsuleTabs
              activeKey={activeKey}
              className={styles.tabs}
              onChange={(key) => onChangeActiveKey(key as MenuKey)}
            >
              {menuItems.map((item) => (
                <CapsuleTabs.Tab
                  key={item.key}
                  title={
                    <button
                      aria-current={activeKey === item.key ? 'page' : undefined}
                      className={styles['menu-item']}
                      type="button"
                    >
                      {item.icon} {item.label}
                      {item.isExternal && <ExportOutlined aria-hidden className={styles.external} />}
                    </button>
                  }
                />
              ))}
              {defaultShopBanner && (
                <CapsuleTabs.Tab
                  key="shop"
                  title={
                    <button className={styles['menu-item']} type="button">
                      <ShoppingOutlined /> {t.shop}
                      <ExportOutlined aria-hidden className={styles.external} />
                    </button>
                  }
                />
              )}
            </CapsuleTabs>
          ) : (
            <nav className={styles.menu}>
              {sections.map(({ items, key }) => (
                <div aria-labelledby={`welcome-section-${key}`} key={key} role="group">
                  <h2 className={styles['section-title']} id={`welcome-section-${key}`}>
                    {t.sections[key]}
                  </h2>
                  {items.map((item) => (
                    <button
                      aria-current={activeKey === item.key ? 'page' : undefined}
                      className={classNames(styles['menu-item'], { [styles.active]: activeKey === item.key })}
                      id={`welcome-tab-${item.key}`}
                      key={item.key}
                      onClick={() => onChangeActiveKey(item.key)}
                      ref={activeKey === item.key ? keepCurrentItemVisible : undefined}
                      type="button"
                    >
                      <span aria-hidden className={styles.icon}>
                        {item.icon}
                      </span>
                      {item.label}
                      {item.isExternal && <ExportOutlined aria-hidden className={styles.external} />}
                    </button>
                  ))}
                </div>
              ))}
            </nav>
          )}
          {!isMobile && defaultShopBanner && (
            <div className={styles.shop}>
              <button className={styles['shop-link']} onClick={() => browser.open(defaultShopBanner.url)} type="button">
                <span aria-hidden className={styles.icon}>
                  <ShoppingOutlined />
                </span>
                {t.shop_products}
                <ExportOutlined aria-hidden className={styles.external} />
              </button>
            </div>
          )}
        </div>
        <div className={classNames(styles.main, { [styles['no-padding']]: isFullTab })}>
          {!isFullTab && (isWeb() || showsStart) && (
            <div className={styles.start}>
              {/* drafts and this browser's copies are not what Templates is for */}
              {isWeb() && activeKey !== 'templates' && <WelcomeNotice isRecentFilesOpen={isHome} />}
              {showsStart && <StartSection onOpenCourse={() => selectTab('flux-101')} />}
            </div>
          )}
          {activeKey !== 'beamy' && <div className={styles[activeKey]}>{contents[activeKey]}</div>}
          {showsMachineTemplates && <MachineTemplates onShowAll={() => selectTab('templates')} />}
          {hasOpenedBeamy && (
            <div className={styles.beamy} hidden={activeKey !== 'beamy'}>
              <Chat />
            </div>
          )}
          {isHome && <Banners banners={banners} />}
        </div>
      </div>
    </div>
  );
};

export default Welcome;
