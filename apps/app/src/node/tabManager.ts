import path from 'path';
import { pathToFileURL } from 'url';

import { enable as enableRemote } from '@electron/remote/main';
import type { BaseWindow, IpcMainEvent } from 'electron';
import { ipcMain, shell, WebContentsView } from 'electron';
import ElectronStore from 'electron-store';

import type { CanvasMode } from '@core/app/constants/canvasMode';
import { hasRoomForProject, MenuEvents, MiscEvents, TabConstants, TabEvents } from '@core/app/constants/ipcEvents';
import type { PendingBackupsRecord } from '@core/helpers/autoSaveRecovery/types';
import { PENDING_BACKUPS_STORAGE_KEY } from '@core/helpers/autoSaveRecovery/types';
import type { SelectedDeviceRef } from '@core/helpers/menubar/machineMenuOrder';
import type { Tab as FrontendTab } from '@core/interfaces/Tab';

import { getNativeBackgroundColor } from './appearance';
import i18n from './helpers/i18n';
import initStore from './helpers/initStore';

// One per run of the app. Tab (webContents) ids start over at every launch, so the pair of the two
// names a tab across launches: the renderer stamps its auto-save backups with it to tell the backups
// of a run that never closed normally from those of the tabs that are open now.
const sessionId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const IMPORT_STARTUP_TIMEOUT_MS = 30_000;

interface Tab extends Omit<FrontendTab, 'id'> {
  finishImportWait?: (ready: boolean) => void;
  // machine selected in the tab, reported by the renderer for the Machines menu
  selectedDevice?: SelectedDeviceRef;
  view: WebContentsView;
}

class TabManager {
  private mainWindow: BaseWindow;
  private tabsMap: Record<number, Tab> = {};
  private tabsList: number[] = [];
  private preloadedTab: null | Tab = null;
  private focusOnReadyId = -1;
  private focusedId = -1;
  private isDebug = false;
  private focusedSelectedDeviceListener: ((device: SelectedDeviceRef) => void) | null = null;
  public welcomeTabId = -1;

  constructor(mainWindow: BaseWindow, { isDebug = false } = {}) {
    this.mainWindow = mainWindow;
    this.isDebug = isDebug;
    this.setupEvents();
  }

  setupEvents = (): void => {
    ipcMain.on(TabEvents.FocusTab, (e, id: number) => {
      this.focusTab(id);
    });

    ipcMain.on(TabEvents.AddNewTab, () => {
      this.addNewTab();
    });

    ipcMain.on(TabEvents.OpenMachines, ({ sender }) => {
      const source = this.tabsMap[sender.id];

      if (!source || source.machines) return;

      const existing = this.tabsList.find((id) => this.tabsMap[id].machines);
      const tab = existing === undefined ? this.createTab(true) : this.tabsMap[existing];
      const { id } = tab.view.webContents;

      tab.machines = { selected: source.selectedDevice ?? null };

      if (existing === undefined) this.tabsList.push(id);

      if (tab.isLoading) {
        // A newly created view is on top. Keep the project visible until React signals readiness.
        this.focusTab(this.focusedId);
        this.focusOnReadyId = id;
      } else {
        this.focusTab(id);
      }

      this.notifyTabUpdated();
    });

    ipcMain.on(TabEvents.CloseTab, (e, id: number) => {
      this.closeTab(id, { allowEmpty: true, shouldCloseWindow: true });
    });

    ipcMain.on(TabEvents.MoveTab, (e, srcIdx: number, dstIdx: number) => {
      this.moveTab(srcIdx, dstIdx);
    });

    ipcMain.on(TabEvents.GetTabId, (e) => {
      e.returnValue = e.sender.id;
    });

    ipcMain.on(TabEvents.GetSessionId, (e) => {
      e.returnValue = sessionId;
    });

    // Preference writes replace all of config.json, even when changing a single key.
    // Keep the index in its own file and only ever modify it here in main.
    let backupStore: ElectronStore | undefined;
    const readIndex = () => {
      backupStore ??= new ElectronStore({ name: 'auto-save-recovery' });

      const store = backupStore;
      const current = store.get(PENDING_BACKUPS_STORAGE_KEY);

      if (current !== undefined) return { current, store };

      // An empty record also marks migration complete. Never delete the key on last removal.
      const initial = new ElectronStore().get(PENDING_BACKUPS_STORAGE_KEY) ?? { backups: [] };

      store.set(PENDING_BACKUPS_STORAGE_KEY, initial);

      return { current: initial, store };
    };

    ipcMain.on(TabEvents.GetPendingBackups, (event) => {
      try {
        event.returnValue = readIndex().current;
      } catch (error) {
        console.error('Failed to read the backup index', error);
        event.returnValue = null;
      }
    });

    ipcMain.on(TabEvents.CommitPendingBackups, (event, previous: unknown, next: PendingBackupsRecord) => {
      try {
        const { current, store } = readIndex();

        if (JSON.stringify(current) !== JSON.stringify(previous)) {
          event.returnValue = 'conflict';

          return;
        }

        store.set(PENDING_BACKUPS_STORAGE_KEY, next);
      } catch (error) {
        console.error('Failed to persist the backup index', error);
        event.returnValue = 'failed';

        return;
      }

      event.returnValue = 'committed';
      this.sendToAllViews(TabEvents.StorageValueChanged, PENDING_BACKUPS_STORAGE_KEY, next);
    });

    ipcMain.on(TabEvents.SetTabMode, (e, mode: CanvasMode) => {
      if (this.tabsMap[e.sender.id]) {
        this.tabsMap[e.sender.id].mode = mode;
        this.notifyTabUpdated();
      }
    });

    ipcMain.on(TabEvents.SetTabTitle, (e, title: string, isCloud: boolean, hasUnsavedChanges: boolean) => {
      this.onTabTitleChanged(e.sender.id, title, isCloud, hasUnsavedChanges);
    });

    ipcMain.on(TabEvents.SetTabIsPreviewMode, (e, isPreviewMode: boolean) => {
      if (this.tabsMap[e.sender.id]) {
        this.tabsMap[e.sender.id].isPreviewMode = isPreviewMode;
        this.notifyTabUpdated();
      }
    });

    ipcMain.on(MenuEvents.UpdateSelectedDevice, (e, device: SelectedDeviceRef) => {
      const tab = this.tabsMap[e.sender.id];

      if (!tab) return;

      tab.selectedDevice = device;

      if (e.sender.id === this.focusedId) this.notifyFocusedSelectedDevice();
    });

    ipcMain.on(TabEvents.GetAllTabs, (e) => {
      e.returnValue = this.serializeTabs();
    });

    ipcMain.on(TabEvents.UpdateUser, (e, data) => {
      this.sendToOtherViews(e.sender.id, TabEvents.UpdateUser, data);
    });

    ipcMain.on(MiscEvents.FrontendReady, (e) => {
      const { id } = e.sender;
      let tab: null | Tab = null;

      if (this.tabsMap[id]) {
        tab = this.tabsMap[id];
      }

      if (tab) {
        tab.isLoading = false;
        this.updateTabBounds([tab]);

        if (id === this.focusOnReadyId) {
          this.focusTab(id);
        }

        this.sendToView(id, id === this.focusedId ? TabEvents.TabFocused : TabEvents.TabBlurred);
        this.sendToView(id, MiscEvents.WindowFullscreen, this.mainWindow.isFullScreen());
        this.notifyTabUpdated();
        tab.finishImportWait?.(true);
      }
    });

    // Create and address the destination together. Neither focus nor renderer startup order
    // identifies which tab belongs to an open request.
    ipcMain.handle(TabEvents.ImportFileInTab, async ({ sender }, data: unknown) => {
      if (!this.tabsList.includes(sender.id)) return false;

      const target = this.addNewTab();

      if (!target) return false;

      const { webContents } = target.view;
      const { id } = webContents;

      if (target.isLoading) {
        const ready = await new Promise<boolean>((resolve) => {
          // A failed renderer can remain alive without mounting React. The file read itself
          // is not timed: this deadline ends as soon as the renderer signals FrontendReady.
          const timer = setTimeout(() => target.finishImportWait?.(false), IMPORT_STARTUP_TIMEOUT_MS);

          target.finishImportWait = (loaded) => {
            clearTimeout(timer);
            delete target.finishImportWait;

            if (!loaded && this.focusOnReadyId === id) this.focusOnReadyId = -1;

            resolve(loaded);
          };
        });

        if (!ready) return false;
      }

      if (webContents.isDestroyed() || this.tabsMap[id] !== target) return false;

      webContents.send(TabEvents.ImportFileInTab, data);

      return true;
    });

    ipcMain.on(TabEvents.GlobalPreferenceChanged, (e, key, value) => {
      this.sendToOtherViews(e.sender.id, TabEvents.GlobalPreferenceChanged, key, value);
    });

    ipcMain.on(TabEvents.StorageValueChanged, (e, key, value) => {
      this.sendToOtherViews(e.sender.id, TabEvents.StorageValueChanged, key, value);
    });

    ipcMain.on(TabEvents.SymbolLibraryChanged, (e, ids: string[]) => {
      this.sendToOtherViews(e.sender.id, TabEvents.SymbolLibraryChanged, ids);
    });

    ipcMain.on(TabEvents.UpdateDevices, (e, data) => {
      this.sendToOtherViews(e.sender.id, TabEvents.UpdateDevices, data);
    });

    ipcMain.on(TabEvents.PokeIP, (e, targetIP: string, options = {}) => {
      this.sendToView(this.welcomeTabId, TabEvents.PokeIP, targetIP, options);
    });

    const handleWindowSizeChanged = () => {
      const tabs = Object.values(this.tabsMap);

      this.updateTabBounds(tabs);
    };

    this.mainWindow.on('resize', handleWindowSizeChanged);
    this.mainWindow.on('resized', handleWindowSizeChanged);
    this.mainWindow.on('enter-full-screen', handleWindowSizeChanged);
    this.mainWindow.on('leave-full-screen', handleWindowSizeChanged);
    this.mainWindow.on('maximize', handleWindowSizeChanged);
    this.mainWindow.on('unmaximize', handleWindowSizeChanged);
    this.mainWindow.on('closed', () => {
      ipcMain.removeHandler(TabEvents.ImportFileInTab);
      this.tabsList.forEach((id) => {
        const tab = this.tabsMap[id];

        tab?.finishImportWait?.(false);
        tab?.view?.webContents?.close();
      });
    });
  };

  private updateTabBounds = (tabs: Tab[]): void => {
    const bound = this.mainWindow?.getContentBounds();

    if (bound) {
      const { height, width } = bound;
      const topBarHeight = process.platform === 'win32' ? 70 : 40;
      const isAnyTabReady = this.tabsList.some((id) => !this.tabsMap[id].isLoading);

      tabs.forEach(({ isLoading, view }) => {
        const shouldSetY = isLoading && isAnyTabReady;

        view.setBounds({
          height,
          width,
          x: 0,
          y: shouldSetY ? topBarHeight : 0,
        });
      });
    }
  };

  private onTabTitleChanged = (id: number, title: string, isCloud: boolean, hasUnsavedChanges: boolean): void => {
    if (this.tabsMap[id] && !this.tabsMap[id].machines) {
      this.tabsMap[id].title = title;
      this.tabsMap[id].isCloud = isCloud;
      this.tabsMap[id].hasUnsavedChanges = hasUnsavedChanges;
      this.notifyTabUpdated();
    }
  };

  private serializeTabs = (): FrontendTab[] =>
    this.tabsList.map((id: number) => {
      const { hasUnsavedChanges, isCloud, isLoading, isPreviewMode, isWelcomeTab, mode, title } = this.tabsMap[id];

      return {
        hasUnsavedChanges,
        id,
        isCloud,
        isFocused: id === this.focusedId,
        isLoading,
        isPreviewMode,
        isWelcomeTab,
        machines: this.tabsMap[id].machines,
        mode,
        title,
      };
    });

  private notifyTabUpdated = (): void => {
    this.sendToAllViews(TabEvents.TabUpdated, this.serializeTabs());
  };

  private createTab = (machines = false): Tab => {
    const isWelcomeTab = this.tabsList.length < 1;
    const tabView = new WebContentsView({
      webPreferences: {
        contextIsolation: false,
        nodeIntegration: true,
        preload: path.join(__dirname, '../../../src/node', 'main-window-entry.js'),
      },
    });

    // the saved appearance's surface until the document paints; without one, as before
    const background = getNativeBackgroundColor();

    if (background) tabView.setBackgroundColor(background);

    this.mainWindow.contentView.addChildView(tabView);

    const { webContents } = tabView;

    webContents.setBackgroundThrottling(false);
    enableRemote(webContents);
    webContents.setWindowOpenHandler(({ url: openUrl }) => {
      // Never a child window: early input files (file://) are dropped, every other target
      // (target="_blank" links in alerts, "Watch on YouTube" from the FLUX 101 iframe, deep links)
      // opens in the system browser / handler.
      if (!openUrl.startsWith('file://') && !openUrl.startsWith('about:')) shell.openExternal(openUrl);

      return { action: 'deny' };
    });

    const url = pathToFileURL(path.join(__dirname, '../../index.html'));

    if (machines) url.hash = TabConstants.machinesPath;

    initStore(webContents, isWelcomeTab, machines);
    webContents.loadURL(url.toString());

    if (!process.argv.includes('--test') && (process.defaultApp || this.isDebug)) {
      webContents.openDevTools();
    }

    const title = machines ? i18n.lang.topbar.menu.machines : i18n.lang.topbar.untitled;
    const tab: Tab = {
      isCloud: false,
      isLoading: !isWelcomeTab,
      isPreviewMode: false,
      isWelcomeTab,
      title,
      view: tabView,
    };

    webContents.on('devtools-closed', () => {
      this.updateTabBounds([tab]);
    });
    // Log why a renderer died (oom / crashed / killed ...) — invaluable when diagnosing white-screen crashes
    webContents.on('render-process-gone', (_event, details) => {
      tab.finishImportWait?.(false);
      console.error(`Tab ${webContents.id} render process gone:`, JSON.stringify(details));
    });
    webContents.on('did-fail-load', (_event, _code, _description, _url, isMainFrame) => {
      if (isMainFrame) tab.finishImportWait?.(false);
    });
    webContents.on('destroyed', () => {
      tab.finishImportWait?.(false);

      const { id } = webContents;

      if (tabView === this.preloadedTab?.view) {
        this.preloadedTab = null;
        console.log('Preloaded tab destroyed');
      }

      if (id) {
        if (this.tabsMap[id]) {
          console.log(`Tab ${id} destroyed unexpectedly`);
        }

        if (id === this.focusedId && !this.tabsMap[this.welcomeTabId]?.view?.webContents?.isDestroyed()) {
          this.focusTab(this.welcomeTabId);
        }

        delete this.tabsMap[id];
        this.tabsList = this.tabsList.filter((tabId) => tabId !== id);
        this.notifyTabUpdated();
      }
    });
    this.updateTabBounds([tab]);
    this.tabsMap[tabView.webContents.id] = tab;

    if (isWelcomeTab) {
      this.welcomeTabId = tabView.webContents.id;
    }

    return tab;
  };

  private preloadTab = (): void => {
    if (!this.preloadedTab && hasRoomForProject(this.serializeTabs())) {
      this.preloadedTab = this.createTab();
      this.focusTab(this.focusedId);
    }
  };

  get isAtWelcomeTab(): boolean {
    return this.focusedId === this.welcomeTabId;
  }

  addNewTab = (): Tab | undefined => {
    if (!hasRoomForProject(this.serializeTabs())) return;

    if (this.preloadedTab) this.preloadedTab.view.webContents.send(TabEvents.ReloadSettings);

    let newTab = this.preloadedTab ?? this.createTab();

    this.preloadedTab = null;

    // Fix unexpected tab destruction
    while (!newTab.view.webContents) {
      newTab = this.createTab();
    }

    const { id } = newTab.view.webContents;

    this.tabsList.push(id);
    this.preloadTab();

    if (!newTab.isLoading || this.focusedId < 0) {
      this.focusTab(id);
    } else {
      this.focusTab(this.focusedId);
      this.focusOnReadyId = id;
    }

    this.notifyTabUpdated();

    return newTab;
  };

  focusTab = (id: number): void => {
    if (this.tabsMap[id]) {
      const oldId = this.focusedId;
      const { view } = this.tabsMap[id];

      this.focusedId = id;
      this.mainWindow.contentView.addChildView(view);
      view.webContents.focus();

      if (oldId !== id) this.sendToView(oldId, TabEvents.TabBlurred);

      view.webContents.send(TabEvents.TabFocused);
      this.focusOnReadyId = -1;
      this.notifyFocusedSelectedDevice();
    }
  };

  getFocusedSelectedDevice = (): SelectedDeviceRef => this.tabsMap[this.focusedId]?.selectedDevice ?? null;

  /**
   * Called with the focused tab's selected machine whenever it may have changed (focus moved, or the
   * focused tab reported a new selection).
   */
  onFocusedSelectedDeviceChange = (listener: (device: SelectedDeviceRef) => void): void => {
    this.focusedSelectedDeviceListener = listener;
    listener(this.getFocusedSelectedDevice());
  };

  private notifyFocusedSelectedDevice = (): void => {
    this.focusedSelectedDeviceListener?.(this.getFocusedSelectedDevice());
  };

  getFocusedView = (): null | WebContentsView => {
    const { focusedId, tabsMap } = this;

    if (tabsMap[focusedId]) {
      return tabsMap[focusedId].view;
    }

    return null;
  };

  getAllViews = (): WebContentsView[] => {
    const res = Object.values(this.tabsMap).map(({ view }) => view);

    return res;
  };

  private closeWebContentsView = (view: WebContentsView, force = false) => {
    const { id } = view.webContents;

    return new Promise<boolean>((resolve) => {
      const closeHandler = () => {
        this.mainWindow?.contentView.removeChildView(view);
        view.webContents.close();
        resolve(true);
      };

      if (force) {
        closeHandler();

        return;
      }

      const saveDialogPoppedHandler = (evt: IpcMainEvent) => {
        if (evt.sender === view.webContents) {
          clearTimeout(timeout);
          ipcMain.removeListener(MiscEvents.SaveDialogPopped, saveDialogPoppedHandler);

          if (this.focusedId !== id) {
            this.focusTab(id);
          }
        }
      };
      const closeReplyHandler = (event: IpcMainEvent, reply: boolean) => {
        if (event.sender === view.webContents) {
          clearTimeout(timeout);

          if (reply) {
            closeHandler();
          } else {
            resolve(false);
          }

          ipcMain.removeListener(MiscEvents.CloseReply, closeReplyHandler);
          ipcMain.removeListener(MiscEvents.SaveDialogPopped, saveDialogPoppedHandler);
        }
      };

      ipcMain.on(MiscEvents.CloseReply, closeReplyHandler);
      ipcMain.on(MiscEvents.SaveDialogPopped, saveDialogPoppedHandler);

      // No answer at all. A save prompt cancels this deadline until the user replies.
      const timeout = setTimeout(() => {
        ipcMain.removeListener(MiscEvents.CloseReply, closeReplyHandler);
        ipcMain.removeListener(MiscEvents.SaveDialogPopped, saveDialogPoppedHandler);
        closeHandler();
      }, 10000);

      view.webContents.send(MiscEvents.WindowClose);
    });
  };

  /**
   * @param id tab webcontents id
   * @param opts options
   * @param opts.allowEmpty whether allow to close the last tab
   * @param opts.shouldCloseWindow whether close the window when the tab is closed
   * @returns boolean whether the tab is closed
   */
  closeTab = async (
    id: number,
    {
      allowEmpty = false,
      shouldCloseWindow = false,
    }: {
      allowEmpty?: boolean;
      shouldCloseWindow?: boolean;
    } = {},
  ): Promise<boolean> => {
    const { focusedId, tabsMap } = this;
    let isClosable: boolean;

    if (!tabsMap[id]) return false;

    if (this.welcomeTabId === id) {
      isClosable = allowEmpty && this.tabsList.length === 1;
    } else {
      isClosable = allowEmpty || this.tabsList.length > 1;
    }

    if (isClosable) {
      tabsMap[id].finishImportWait?.(false);

      const res = await this.closeWebContentsView(
        tabsMap[id]?.view,
        tabsMap[id].isLoading || tabsMap[id] === this.preloadedTab,
      );

      if (res) {
        delete this.tabsMap[id];

        const origIdx = this.tabsList.indexOf(id);

        this.tabsList = this.tabsList.filter((tabId) => tabId !== id);

        if (focusedId === id) {
          if (this.tabsList.length) {
            this.focusTab(this.tabsList[origIdx] || this.tabsList[origIdx - 1]);
          }
        } else {
          this.focusTab(focusedId);
        }
      }

      if (this.tabsList.length > 0) {
        this.notifyTabUpdated();
        this.preloadTab();
      } else if (shouldCloseWindow) {
        this.mainWindow.close();
      }

      return res;
    }

    return false;
  };

  closeFocusedTab = async (
    opts: {
      allowEmpty?: boolean;
      shouldCloseWindow?: boolean;
    } = {},
  ): Promise<boolean> => this.closeTab(this.focusedId, opts);

  /**
   * @param opts.closeWindow whether close the window when the tab is closed
   * @returns boolean whether all tabs are closed
   */
  closeAllTabs = async ({
    shouldCloseWindow = false,
  }: {
    shouldCloseWindow?: boolean;
  } = {}): Promise<boolean> => {
    const ids = Object.keys(this.tabsMap);

    for (let i = ids.length - 1; i >= 0; i -= 1) {
      const id = Number.parseInt(ids[i], 10);

      const res = await this.closeTab(id, { allowEmpty: true, shouldCloseWindow });

      if (!res) {
        return false;
      }
    }

    return true;
  };

  moveTab = (srcIdx: number, dstIdx: number): void => {
    const { tabsList } = this;

    if (srcIdx !== dstIdx) {
      const [tabId] = tabsList.splice(srcIdx, 1);

      tabsList.splice(dstIdx, 0, tabId);
      this.notifyTabUpdated();
    }
  };

  sendToView = (id: number, event: string, ...data: unknown[]): void => {
    if (this.tabsMap[id]) {
      this.tabsMap[id].view.webContents.send(event, ...data);
    }
  };

  sendToOtherViews = (senderId: number, event: string, ...data: unknown[]): void => {
    const views = this.getAllViews();

    views.forEach((view) => {
      if (view.webContents.id !== senderId) {
        view.webContents.send(event, ...data);
      }
    });
  };

  sendToAllViews = (event: string, ...data: unknown[]): void => {
    const views = this.getAllViews();

    views.forEach((view) => view.webContents?.send(event, ...data));
  };

  sendToFocusedView = (event: string, ...data: unknown[]): void => {
    const { focusedId, tabsMap } = this;

    if (tabsMap[focusedId]) {
      tabsMap[focusedId].view.webContents?.send(event, ...data);
    }
  };
}

export default TabManager;
