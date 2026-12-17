import type { Flux101Storage } from '@core/app/components/dialogs/Flux101/progress';
import type { PncOffset } from '@core/app/components/dialogs/PrintAndCut/calibration/offsetStore';
import type { MarkBase } from '@core/app/components/dialogs/PrintAndCut/utils/markBase';
import type { ColorConfig } from '@core/app/constants/color-constants';
import type { History } from '@core/app/contexts/ElementPanelContext';
import type { SetupProgress } from '@core/app/pages/InitializeMachine/utils/setupProgress';
import type { IRecord as AnnouncementRecord } from '@core/helpers/announcement-helper';
import type { AppearanceChoice } from '@core/helpers/appearance/constants';
import type { PendingBackupsRecord } from '@core/helpers/autoSaveRecovery/types';
import type { DeviceStore } from '@core/helpers/device/deviceStore';
import type { CooldownEntry } from '@core/helpers/error-report/throttle';
import type { MachineOnboardingData } from '@core/helpers/machineChecklist/types';
import type { MachineMaintenanceRecord } from '@core/helpers/maintenance/records';
import type { IRecord as RatingRecord } from '@core/helpers/rating-helper';

import type { AutoSaveConfig } from './AutoSaveConfig';
import type { IDefaultFont, WebFontCatalogEntry } from './IFont';
import type { Preset } from './ILayerConfig';
import type { MaterialRecentEntry, MaterialUserData } from './IMaterial';
import type { BeamboxPreference } from './Preference';
import type { PromarkStore } from './Promark';

export type ErrorReportUploadPreference = 'always' | 'ask' | 'never';

export interface Storage {
  'active-lang': string;
  'ador-backup-path': string;
  'alert-config': any;
  'announcement-record': AnnouncementRecord;
  /** Preferences → General → Appearance, the choice only (design-tokens-and-dark-mode PRD §8); absent means System */
  appearance?: AppearanceChoice;
  'auto-save-config'?: AutoSaveConfig;
  /** Desktop: auto-save backups of documents whose unsaved state has not ended normally (helpers/autoSaveRecovery) */
  'auto-save-pending-backups'?: PendingBackupsRecord;
  auto_check_update: boolean;
  auto_connect: boolean;
  'beambox-preference': BeamboxPreference;
  'beamgo-framing-power'?: number;
  'beamgo-watts'?: Record<string, 10 | 20>;
  'black-list': string;
  /** device uuid -> true once the user accepted the 'laser head will move' notice before Camera Preview */
  'camera-preview-motion-acknowledged'?: Record<string, true>;
  /** the Canvases tab was added to the saved dock layout automatically; read once to take it out again */
  'canvases-pane-introduced'?: boolean;
  /** @deprecated Customized laser configurations for version <= 2.3.9 */
  customizedLaserConfigs: any;
  'default-font': IDefaultFont;
  /** Config keys displayed on newly created params labels */
  'default-params-label-keys'?: string[];
  'default-units': 'inches' | 'mm';
  /** @deprecated Customized laser configurations for version <= 2.3.9 */
  defaultLaserConfigsInUse: any;
  'device-store': Record<string, DeviceStore>;
  /** 1 for done */
  'did-gesture-tutorial': number;
  /** JSON string for dockview-react layout */
  dockviewLayout: string;
  'elements-history': History[];
  'enable-sentry': boolean | null;
  /** per-fingerprint cooldown for the automatic error report, see helpers/error-report/throttle.ts */
  'error-report-cooldown': Record<string, CooldownEntry>;
  /** successful automatic error-report uploads per serial for one local day */
  'error-report-counter': { counts: Record<string, number>; date: string };
  /** random per-install id used when the OS machine id is unavailable (web, or failure) */
  'error-report-install-id': string;
  /**
   * automatic error report preference, Settings → Privacy. null = never chosen: behaves as 'ask'
   * and the one-time "Always send automatically?" prompt may still show; 'ask' = chosen (no prompt).
   */
  'error-report-upload': ErrorReportUploadPreference | null;
  /** FLUX 101 course progress, bucketed by owner (FLUX ID email or 'anonymous') */
  'flux-101': Flux101Storage;
  'flux-rsa-key': string;
  'font-history': string[];
  /** font name to display name */
  'font-name-map': Record<string, string>;
  guessing_poke: boolean;
  'keep-flux-id-login': boolean;
  'last-beamgo-serial'?: string;
  'last-installed-version': string;
  'last-promark-serial': string;
  'last-record-activity': string;
  'layer-color-config': { array: ColorConfig[]; dict: Record<string, number> };
  'layer-panel-height': number;
  loop_compensation: number;
  /** Getting-started checklist progress per physical machine, local to this profile (machine-newcomer-checklist PRD §8) */
  'machine-onboarding'?: MachineOnboardingData;
  /** Per-machine maintenance records, keyed by serial (fallback UUID). */
  'maintenance-records': Record<string, MachineMaintenanceRecord>;
  /** Material Browser: favorited material ids (local only) */
  'material-favorites'?: string[];
  /** Material Browser: recently applied material/preset refs, most recent first */
  'material-recents'?: MaterialRecentEntry[];
  /** Material Browser user data; the legacy 'presets' key is never written by the new system */
  materials?: MaterialUserData;
  'new-user': boolean;
  notification: boolean;
  /** one-shot: desktop first-run setup finished with a machine, the welcome tab opens an editor tab once */
  'open-editor-after-setup'?: boolean;
  'pnc-mark-base'?: MarkBase;
  'pnc-offset-store': Record<string, PncOffset>;
  'poke-ip-addr': string;
  /** For version > 2.3.9, replace 'customizedLaserConfigs' & 'defaultLaserConfigsInUse' */
  presets: Preset[];
  'printer-is-ready': boolean;
  'promark-store': Record<string, PromarkStore>;
  'questionnaire-version': number;
  'rating-record': RatingRecord;
  recent_files: string[];
  /** array of registered machine serial */
  'registered-devices': string[];
  'selected-device'?: string;
  /** map with key: device uuid value: firmware version */
  'sentry-send-devices'?: Record<string, string>;
  /** Last page of an interrupted first-run setup, offered as "Continue Setup" on the first-run Home page */
  'setup-last-route'?: SetupProgress;
  /** Maintenance reminder card after finished jobs, for every machine in this profile; absent means on */
  should_remind_maintenance?: boolean;
  /** machine serial list that should not ask for linking */
  skip_machine_linking?: string[];
  /** Last good flux-id web font catalog, read synchronously at startup (remote-web-font-catalog PRD §8.1) */
  'web-font-catalog'?: { fetchedAt: number; fonts: WebFontCatalogEntry[] };
  /** Record if a Yongli device default delay table has been written */
  'yongli-written-serials': string[];
}

export type StorageKey = keyof Storage;

export interface StorageManager {
  clearAll(): StorageManager;
  clearAllExceptIP(): StorageManager;
  get<K extends StorageKey>(name: K, useCache?: boolean): Storage[K];
  getStore(): Storage;
  isExisting(key: StorageKey, useCache?: boolean): boolean;
  removeAt(name: StorageKey): StorageManager;
  set<K extends StorageKey>(name: K, val: Storage[K], shouldNotifyOthers?: boolean): StorageManager;
}

export interface DerivedStates {
  isInch: boolean;
}

export type StorageStoreState = DerivedStates & Storage;
