import type { Flux101Storage } from '@core/app/components/dialogs/Flux101/progress';
import type { PncOffset } from '@core/app/components/dialogs/PrintAndCut/calibration/offsetStore';
import type { ColorConfig } from '@core/app/constants/color-constants';
import type { GalvoDevOverrides } from '@core/app/constants/galvo-dev-settings';
import type { History } from '@core/app/contexts/ElementPanelContext';
import type { IRecord as AnnouncementRecord } from '@core/helpers/announcement-helper';
import type { DeviceStore } from '@core/helpers/device/deviceStore';
import type { GalvoWorkRange } from '@core/helpers/device/galvoWorkRange';
import type { CooldownEntry } from '@core/helpers/error-report/throttle';
import type { MachineMaintenanceRecord } from '@core/helpers/maintenance/records';
import type { IRecord as RatingRecord } from '@core/helpers/rating-helper';

import type { AutoSaveConfig } from './AutoSaveConfig';
import type { IDefaultFont, WebFontCatalogEntry } from './IFont';
import type { Preset } from './ILayerConfig';
import type { BeamboxPreference } from './Preference';
import type { PromarkStore } from './Promark';

export type ErrorReportUploadPreference = 'always' | 'ask' | 'never';

export interface Storage {
  'active-lang': string;
  'ador-backup-path': string;
  'alert-config': any;
  'announcement-record': AnnouncementRecord;
  'auto-save-config'?: AutoSaveConfig;
  auto_check_update: boolean;
  auto_connect: boolean;
  'beambox-preference': BeamboxPreference;
  'black-list': string;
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
  /**
   * Developer overrides for the HEXA II galvo path, keyed the way swiftray's exporter reads
   * them. Only keys the user actually changed are stored; the rest fall through to swiftray's
   * own defaults instead of being pinned here, where they could drift.
   */
  'galvo-dev-settings'?: GalvoDevOverrides;
  /**
   * DEVELOPMENT ONLY. Whether the galvo calibration's gantry moves approach every target from
   * the negative side, to take the gantry's backlash out of the picture. Not sent to swiftray.
   */
  'galvo-fix-backlash'?: boolean;
  /**
   * DEVELOPMENT ONLY. The near edges of the HEXA II gantry's travel, which the machine does not
   * store. Goes away with the rest of the work-range path; see helpers/device/galvoWorkRange.
   */
  'galvo-work-range-min'?: GalvoWorkRange;
  guessing_poke: boolean;
  'keep-flux-id-login': boolean;
  'last-installed-version': string;
  'last-promark-serial': string;
  'last-record-activity': string;
  'layer-color-config': { array: ColorConfig[]; dict: Record<string, number> };
  'layer-panel-height': number;
  loop_compensation: number;
  /** Per-machine maintenance records, keyed by serial (fallback UUID). */
  'maintenance-records': Record<string, MachineMaintenanceRecord>;
  'new-user': boolean;
  notification: boolean;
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
