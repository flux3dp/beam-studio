/**
 * IPC Events Constants
 *
 * All IPC event names for communication between main process and renderer.
 * Uses `as const` pattern with kebab-case values for type safety.
 *
 * Usage:
 *   import { IpcEvents } from '@core/app/constants/ipcEvents';
 *   communicator.send(IpcEvents.FrontendReady);
 *   ipcMain.on(IpcEvents.FrontendReady, handler);
 */

// Tab-related events (for multi-tab synchronization)
export const TabEvents = {
  AddNewTab: 'add-new-tab',
  CloseTab: 'close-tab',
  CommitPendingBackups: 'commit-pending-backups',
  FocusTab: 'focus-tab',
  GetAllTabs: 'get-all-tabs',
  GetPendingBackups: 'get-pending-backups',
  // renderer -> main (sync): an id for this run of the app, the same in every tab (tab ids start over at each launch)
  GetSessionId: 'get-session-id',
  GetTabId: 'get-tab-id',
  GlobalPreferenceChanged: 'global-preference-changed',
  ImportFileInTab: 'import-file-in-tab',
  MoveTab: 'move-tab',
  OpenMachines: 'open-machines',
  PokeIP: 'poke-ip',
  ReloadSettings: 'reload-settings',
  SetTabIsPreviewMode: 'set-tab-is-preview-mode',
  SetTabMode: 'set-tab-mode',
  SetTabTitle: 'set-tab-title',
  StorageValueChanged: 'storage-value-changed',
  // carries only the changed ids; every tab reloads the list itself (docs/prd/symbol.md §7)
  SymbolLibraryChanged: 'symbol-library-changed',
  TabBlurred: 'tab-blurred',
  TabFocused: 'tab-focused',
  TabUpdated: 'tab-updated',
  UpdateDevices: 'tab-update-devices',
  UpdateRecentFiles: 'update-recent-files',
  UpdateUser: 'update-user',
} as const;

// Backend status events
export type ServiceFailure = 'missing' | 'permission' | 'repeated' | 'unknown';

export const BackendEvents = {
  BackendUp: 'backend-up',
  CheckBackendStatus: 'check-backend-status',
  CheckSwiftray: 'check-swiftray',
  GetSwiftrayFailure: 'get-swiftray-failure',
  NotifyBackendStatus: 'notify-backend-status',
  SwiftrayReady: 'swiftray-ready',
} as const;

// Update manager events
export const UpdateEvents = {
  CheckForUpdate: 'check-for-update',
  DownloadProgress: 'download-progress',
  DownloadUpdate: 'download-update',
  QuitAndInstall: 'quit-and-install',
  UpdateAvailable: 'update-available',
  UpdateDownloaded: 'update-downloaded',
} as const;

// Network events
export const NetworkEvents = {
  CheckIpExist: 'check-ip-exist',
  CheckIpExistResult: 'check-ip-exist-result',
  TestNetwork: 'test-network',
  TestNetworkProgress: 'test-network-progress',
  TestNetworkResult: 'test-network-result',
} as const;

// Font events
export const FontEvents = {
  FindFont: 'find-font',
  FindFonts: 'find-fonts',
  GetAvailableFonts: 'get-available-fonts',
  SubstituteFont: 'substitute-font',
} as const;

// Menu events
export const MenuEvents = {
  // renderer -> main (invoke), Find in Beam Studio: run one entry of the last snapshot by its token
  FindMenuActivate: 'find-menu-activate',
  // renderer -> main (invoke), Find in Beam Studio: the focused tab's native menu as plain entries
  FindMenuSnapshot: 'find-menu-snapshot',
  MenuClick: 'menu-click',
  NewAppMenu: 'new-app-menu',
  OpenRecentFiles: 'open-recent-files',
  UpdateCustomTitlebar: 'update-custom-titlebar',
  UpdateMenu: 'update-menu',
  UpdateRecentFilesMenu: 'update-recent-files-menu',
  // renderer -> main: the machine selected in this tab ({ source, uuid } or null), marked in the Machines menu
  UpdateSelectedDevice: 'update-selected-device',
} as const;

// SVG processing events
export const SvgEvents = {
  SvgUrlToImgUrl: 'svg-url-to-img-url',
  SvgUrlToImgUrlDone: 'svg-url-to-img-url-done',
} as const;

// Auth events
export const AuthEvents = {
  FbAuthToken: 'fb-auth-token',
  GoogleAuth: 'google-auth',
  UpdateAccount: 'update-account',
} as const;

// Misc events
export const MiscEvents = {
  AskForPermission: 'ask-for-permission',
  CloseReply: 'close-reply',
  DebugInspect: 'debug-inspect',
  DeviceUpdated: 'device-updated',
  FrontendReady: 'frontend-ready',
  NotifyLanguage: 'notify-language',
  OpenFile: 'open-file',
  SaveDialogPopped: 'save-dialog-popped',
  // renderer -> main: the saved appearance choice and the palette in use, or null to keep the native theme
  SetAppearance: 'set-appearance',
  SetDevMode: 'set-dev-mode',
  SetEditingStandardInput: 'set-editing-standard-input',
  WindowClose: 'window-close',
  WindowFocus: 'window-focus',
  WindowFullscreen: 'window-fullscreen',
  WindowMaximize: 'window-maximize',
} as const;

// Combined IpcEvents for convenience
export const IpcEvents = {
  ...TabEvents,
  ...BackendEvents,
  ...UpdateEvents,
  ...NetworkEvents,
  ...FontEvents,
  ...MenuEvents,
  ...SvgEvents,
  ...AuthEvents,
  ...MiscEvents,
} as const;

// Type exports for type-safe event handling
export type TabEventType = (typeof TabEvents)[keyof typeof TabEvents];
export type BackendEventType = (typeof BackendEvents)[keyof typeof BackendEvents];
export type UpdateEventType = (typeof UpdateEvents)[keyof typeof UpdateEvents];
export type NetworkEventType = (typeof NetworkEvents)[keyof typeof NetworkEvents];
export type FontEventType = (typeof FontEvents)[keyof typeof FontEvents];
export type MenuEventType = (typeof MenuEvents)[keyof typeof MenuEvents];
export type SvgEventType = (typeof SvgEvents)[keyof typeof SvgEvents];
export type AuthEventType = (typeof AuthEvents)[keyof typeof AuthEvents];
export type MiscEventType = (typeof MiscEvents)[keyof typeof MiscEvents];
export type IpcEventType = (typeof IpcEvents)[keyof typeof IpcEvents];

// Tab constants (non-event configuration)
export const TabConstants = {
  // zero or undefined means no limit
  machinesPath: '/studio/machines',
  maxTab: 7,
} as const;

/** The limit counts Home and editor documents. Machines is a singleton utility page. */
export const hasRoomForProject = (tabs: ReadonlyArray<{ machines?: unknown }>): boolean =>
  !TabConstants.maxTab || tabs.filter((tab) => !tab.machines).length < TabConstants.maxTab;
