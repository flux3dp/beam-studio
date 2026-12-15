import { migrate } from '@core/app/actions/beambox/beambox-preference';
import { boundaryDrawer } from '@core/app/actions/canvas/boundaryDrawer';
import Dialog from '@core/app/actions/dialog-caller';
import tabController from '@core/app/actions/tabController';
import { registerConnectionIssueGuide } from '@core/app/components/dialogs/ConnectionIssueGuide/registerConnectionIssueGuide';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { getStorage, setStorage } from '@core/app/stores/storageStore';
import { initCurText } from '@core/app/svgedit/text/textedit';
import alertHelper from '@core/helpers/alert-helper';
import announcementHelper from '@core/helpers/announcement-helper';
import aiExtension from '@core/helpers/api/ai-extension';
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
import { askAndInitSentry, initializeDefaultFont, showUpdatePathEngineDialog } from '@core/helpers/initialization';
import isWeb from '@core/helpers/is-web';
import { markFirstLinkPending } from '@core/helpers/machineChecklist/progress';
import { registerMaintenanceUsageTracker } from '@core/helpers/maintenance/usageTracker';
import { initMaterialBrowser } from '@core/helpers/materials/material-apply';
import { prefetchAiConfig } from '@core/helpers/query';
import { warmUpSvgEngine } from '@core/helpers/svg-preprocessing/client';
import registerImageSymbolEvents from '@core/helpers/symbol-helper/registerImageSymbolEvents';
import menu from '@core/implementations/menu';
import storage from '@core/implementations/storage';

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
    // Before anything can call postPresetChange (file import, Promark source change, the layer
    // panel): its legacy body would overwrite layers that carry Material Browser refs
    initMaterialBrowser();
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

  /**
   * The first editor visit of this profile: right after first-run setup, or with no installed
   * version recorded (an existing account on a new browser). Set as `showStartUpDialogs` starts.
   */
  protected isFirstVisit = false;

  /**
   * Startup contract shared by the machine checklist and the first project guide
   * (docs/prd/machine-newcomer-checklist.md §7): after setup the only discretionary question before the
   * canvas is usable is the existing, unanswered error-reporting consent. The calibration question,
   * tutorial invitation, touch lesson and FLUX 101 nudge are no longer offered automatically, on any
   * visit; Help and the machine menu keep them, and no dismissal flag is written for them. A first
   * visit gets no announcement or upgrade question either; later updates keep their change log.
   */
  async showStartUpDialogs(): Promise<void> {
    if (isWeb() && useGlobalPreferenceStore.getState()['svg-preprocessing']) warmUpSvgEngine();

    const isNewUser = Boolean(storage.get('new-user'));

    this.isFirstVisit = isNewUser || !storage.get('last-installed-version');

    // the passive "Getting started" link of the first connected, untouched editor after setup
    if (isNewUser) markFirstLinkPending();

    await askAndInitSentry();

    const globalPreference = useGlobalPreferenceStore.getState();

    if (!this.isFirstVisit) {
      const lastInstalledVersion = storage.get('last-installed-version');

      if (window.FLUX.version !== lastInstalledVersion) {
        await this.showChangeLog();
      }
    }

    // a first visit gets the new-user path engine without the upgrade question
    await showUpdatePathEngineDialog(this.isFirstVisit);

    if (isNewUser && globalPreference['use-auto-exposure'] === undefined) {
      globalPreference.set('use-auto-exposure', true);
    }

    // ratingHelper.init();
    // promotional announcements wait for a later visit; a first visit includes every new user
    if (!this.isFirstVisit) announcementHelper.init(false);

    storage.removeAt('new-user');
    storage.set('last-installed-version', window.FLUX.version);
  }

  private showChangeLog = () =>
    new Promise<void>((resolve) => {
      Dialog.showChangLog({ callback: resolve });
    });
}

export default BeamboxInit;
