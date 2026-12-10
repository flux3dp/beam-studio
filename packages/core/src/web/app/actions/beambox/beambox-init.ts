import Alert from '@core/app/actions/alert-caller';
import { migrate } from '@core/app/actions/beambox/beambox-preference';
import Tutorials from '@core/app/actions/beambox/tutorials';
import { boundaryDrawer } from '@core/app/actions/canvas/boundaryDrawer';
import Dialog from '@core/app/actions/dialog-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import tabController from '@core/app/actions/tabController';
import { registerConnectionIssueGuide } from '@core/app/components/dialogs/ConnectionIssueGuide/registerConnectionIssueGuide';
import { showFlux101Nudge } from '@core/app/components/dialogs/Flux101';
import AlertConstants from '@core/app/constants/alert-constants';
import { getGestureIntroduction } from '@core/app/constants/media-tutorials';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { isMobile } from '@core/app/stores/screenStore';
import { getStorage, setStorage } from '@core/app/stores/storageStore';
import { initCurText } from '@core/app/svgedit/text/textedit';
import alertHelper from '@core/helpers/alert-helper';
import announcementHelper from '@core/helpers/announcement-helper';
import aiExtension from '@core/helpers/api/ai-extension';
import AlertConfig from '@core/helpers/api/alert-config';
import cloud from '@core/helpers/api/cloud';
import { discoverManager } from '@core/helpers/api/discover';
import fluxId, { recordMachines } from '@core/helpers/api/flux-id';
import autoSaveHelper from '@core/helpers/auto-save-helper';
import { registerAutoFullAreaPreview } from '@core/helpers/device/camera/autoFullAreaPreview';
import { registerPromarkButtonHandler } from '@core/helpers/device/promark/promark-button-handler';
import registerPromarkInfoListener from '@core/helpers/device/promark/registerPromarkInfoListener';
import { refreshWebFontCatalog } from '@core/helpers/fonts/fontHelper';
import { initializeAllFonts } from '@core/helpers/fonts/fontInitialization';
import i18n from '@core/helpers/i18n';
import {
  askAndInitSentry,
  initializeDefaultFont,
  showFirstCalibrationDialog,
  showUpdatePathEngineDialog,
} from '@core/helpers/initialization';
import isWeb from '@core/helpers/is-web';
import { registerMaintenanceUsageTracker } from '@core/helpers/maintenance/usageTracker';
import { prefetchAiConfig } from '@core/helpers/query';
import registerImageSymbolEvents from '@core/helpers/symbol-helper/registerImageSymbolEvents';
import menu from '@core/implementations/menu';
import storage from '@core/implementations/storage';
import type { TutorialOutcome } from '@core/interfaces/ITutorial';

class BeamboxInit {
  constructor() {
    migrate();

    if (!getStorage('default-units')) {
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      const isEn = navigator.language.slice(0, 2).toLocaleLowerCase() === 'en';

      // timeZone can be undefined (e.g. unrecognized OS time zone), which crashed startup
      if (timeZone?.startsWith('America') && isEn) {
        setStorage('default-units', 'inches');
      }
    }

    // Fonts published in flux-id after this build: fetched once per start, merged into the lists when it arrives.
    // Started first so the startup scan of the open file can wait for it (remote-web-font-catalog PRD §8.3).
    refreshWebFontCatalog();

    // Initialize all fonts (local, Google, web) early in the startup process
    const activeLang = i18n.getActiveLang();

    initializeAllFonts(activeLang);
    initializeDefaultFont();

    menu.init();
    autoSaveHelper.init();
    fluxId.init().then(() => {
      prefetchAiConfig().catch((err) => {
        console.warn('[AI Config] Background prefetch failed:', err);
      });
    });
    cloud.recordActivity();
    alertHelper.registerAlertEvents();
    boundaryDrawer.registerEvents();
    registerImageSymbolEvents();
    registerPromarkInfoListener();
    registerPromarkButtonHandler();
    registerAutoFullAreaPreview();
    registerConnectionIssueGuide();
    registerMaintenanceUsageTracker();
    initCurText();

    // WebSocket for Adobe Illustrator Plug-In
    aiExtension.init();

    if (isWeb() || tabController.getIsWelcomeTab()) {
      discoverManager.setMaster(true);
      setTimeout(recordMachines, 10000);
    }
  }

  async showStartUpDialogs(): Promise<void> {
    await askAndInitSentry();

    const globalPreference = useGlobalPreferenceStore.getState();
    const isNewUser = Boolean(storage.get('new-user'));

    if (isWeb() && navigator.maxTouchPoints >= 1) {
      const res = await fluxId.getPreference('did_gesture_tutorial', true);

      if (res && !res.error) {
        if (res.status === 'ok' && !res.value) {
          await Dialog.showMediaTutorial(getGestureIntroduction());
          await fluxId.setPreference({ did_gesture_tutorial: true });
        } else if (res.status === 'error' && res.info === 'NOT_LOGGED_IN' && !storage.get('did-gesture-tutorial')) {
          await Dialog.showMediaTutorial(getGestureIntroduction());
          storage.set('did-gesture-tutorial', 1);
        }
      }
    }

    await showFirstCalibrationDialog(isNewUser);

    // Not tied to a machine being in reach: that was sampled once, as this sequence started, while
    // discovery was still connecting, so the same user on the same network was asked or not by timing
    // alone, and 'new-user' is removed below either way. The new-user tutorial looks for a machine
    // itself when it starts; the interface tutorial needs none.
    if (!isMobile()) {
      await this.showTutorial(isNewUser);
    }

    if (!isMobile()) await showFlux101Nudge();

    if (!isNewUser) {
      const lastInstalledVersion = storage.get('last-installed-version');

      // no recorded version means a first run (e.g. an existing account on a new browser), not an update
      if (lastInstalledVersion && window.FLUX.version !== lastInstalledVersion) {
        await this.showChangeLog();
      }
    }

    await showUpdatePathEngineDialog(isNewUser);

    if (isNewUser && globalPreference['use-auto-exposure'] === undefined) {
      globalPreference.set('use-auto-exposure', true);
    }

    // ratingHelper.init();
    announcementHelper.init(isNewUser);
    storage.removeAt('new-user');
    storage.set('last-installed-version', window.FLUX.version);
  }

  private showTutorial(isNewUser: boolean): Promise<boolean> {
    if (!AlertConfig.read('skip-interface-tutorial')) {
      const t = i18n.lang.tutorial;

      return new Promise<boolean>((resolve) => {
        Alert.popUp({
          buttonType: AlertConstants.YES_NO,
          caption: t.welcome,
          id: 'ask-tutorial',
          message: isNewUser ? t.needNewUserTutorial : t.needNewInterfaceTutorial,
          onNo: () => {
            AlertConfig.write('skip-interface-tutorial', true);
            resolve(false);
          },
          onYes: () => {
            // finished or skipped, it is not offered again; only finishing gets the completion message
            // (a skipped interface tour shows its own "Tour skipped" message)
            const tutorialCallback = (outcome: TutorialOutcome) => {
              AlertConfig.write('skip-interface-tutorial', true);

              if (outcome === 'completed') {
                MessageCaller.openMessage({
                  content: t.tutorial_complete,
                  level: MessageLevel.SUCCESS,
                });
              }

              resolve(outcome === 'completed');
            };

            if (isNewUser) {
              // The rest of the start-up sequence waits for this promise, so it has to settle when
              // the tutorial does not start too (no machine found and skipped, or none picked). That
              // counts as "no": the tutorial stays in the Help menu and is not offered again.
              Tutorials.startNewUserTutorial(tutorialCallback, () => {
                AlertConfig.write('skip-interface-tutorial', true);
                resolve(false);
              });
            } else {
              Tutorials.startInterfaceTutorial(tutorialCallback);
            }
          },
        });
      });
    }

    return Promise.resolve(false);
  }

  private showChangeLog = () =>
    new Promise<void>((resolve) => {
      Dialog.showChangLog({ callback: resolve });
    });
}

export default BeamboxInit;
