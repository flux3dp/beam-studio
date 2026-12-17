import React, { use, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import type { MenuProps } from 'antd';
import { Dropdown } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import menuDeviceActions from '@core/app/actions/beambox/menuDeviceActions';
import previewModeController from '@core/app/actions/beambox/preview-mode-controller';
import MachineModelIcon from '@core/app/components/common/MachineModelIcon';
import { showMachineChecklistForDevice } from '@core/app/components/dialogs/MachineChecklist/showMachineChecklist';
import { showMaintenanceChecklist } from '@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist';
import { openJobHistory } from '@core/app/components/JobHistory/open';
import { autoFullAreaPreviewModels } from '@core/app/constants/autoFullAreaPreview';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import { openMachines } from '@core/app/pages/Machines/openMachines';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { getMouseMode, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { getDeviceIdentityParts } from '@core/helpers/device/deviceIdentity';
import getDevice from '@core/helpers/device/get-device';
import { getMachineStatusColor, getMachineStatusText } from '@core/helpers/device/machineStatus';
import { warnIfPreviewBusy } from '@core/helpers/device/previewSelection';
import { useDeviceList } from '@core/helpers/hooks/useDeviceList';
import isWeb from '@core/helpers/is-web';
import { machineKeyOf } from '@core/helpers/maintenance/records';
import { useHasOverdueEssential } from '@core/helpers/maintenance/useHasOverdueEssential';
import shortcuts from '@core/helpers/shortcuts';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import type { MachineMenuKey } from './machineMenuIcons';
import { machineMenuIcons } from './machineMenuIcons';
import styles from './SelectMachineButton.module.scss';

/** How long the selected machine may be missing from discovery before the button calls it offline */
export const OFFLINE_AFTER_MS = 15000;
/**
 * The same wait for a machine that discovery had listed and then dropped. Discovery only drops a machine after 15 s
 * of silence (CLEAR_DEVICES_INTERVAL in helpers/api/discover.ts), so this only has to cover a momentary gap in the list
 */
export const OFFLINE_AFTER_DROP_MS = 3000;

// Re-render on live status/progress changes too, like the device picker does
const signature = (device: IDeviceInfo): string =>
  `${device.serial}|${device.uuid}|${device.name}|${device.st_id}|${device.st_prog}|${device.model}|${device.ipaddr}`;

/** An item's icon in the menu's fixed icon slot, so the labels line up whatever the drawing */
const itemIcon = (key: MachineMenuKey): React.JSX.Element => {
  const Icon = machineMenuIcons[key];

  return (
    <span aria-hidden className={styles['item-icon']} data-icon={key}>
      <Icon />
    </span>
  );
};

const supportsMachineMenu = (mode: CanvasMode) => mode === CanvasMode.Draw || mode === CanvasMode.PathPreview;

// Recheck at activation. In particular, a camera preview can start while the menu is open.
const isMenuModeNow = (hasLiveDevice: boolean): boolean =>
  hasLiveDevice &&
  supportsMachineMenu(useCanvasStore.getState().mode) &&
  !previewModeController.isPreviewMode &&
  !previewModeController.isStarting &&
  getMouseMode() !== 'pre_preview';

function SelectMachineButton(): React.JSX.Element {
  const isMobile = useIsMobile();
  const i18n = useI18n();
  const autoPhotoId = useId();
  const autoPhotoEnabled = useGlobalPreferenceStore((state) => !!state['auto-full-area-preview']);
  const progressId = useId();
  const identityId = useId();
  const overdueId = useId();
  const { selectedDevice } = use(CanvasContext);
  const devices = useDeviceList('select-machine-button', { signature });
  const selectedUuid = selectedDevice?.uuid;
  const liveDevice = useMemo(
    () => (selectedUuid ? devices.find(({ uuid }) => uuid === selectedUuid) : undefined),
    [devices, selectedUuid],
  );
  const isFound = Boolean(liveDevice);
  const supportsAutoPhoto = liveDevice && autoFullAreaPreviewModels.has(liveDevice.model);
  // the uuid that has been missing for OFFLINE_AFTER_MS, kept per uuid so a new selection starts unknown
  const [offlineUuid, setOfflineUuid] = useState<null | string>(null);
  // the last selected uuid that discovery has listed: when that one goes missing the wait is the short one
  const listedUuid = useRef<null | string>(null);

  useEffect(() => {
    setOfflineUuid(null);

    if (!selectedUuid) return undefined;

    if (isFound) {
      listedUuid.current = selectedUuid;

      return undefined;
    }

    // the wait restarts on mount, on a new selection, and when the machine drops out of the list
    const delay = listedUuid.current === selectedUuid ? OFFLINE_AFTER_DROP_MS : OFFLINE_AFTER_MS;
    const timer = setTimeout(() => setOfflineUuid(selectedUuid), delay);

    return () => clearTimeout(timer);
  }, [selectedUuid, isFound]);

  const isOffline = Boolean(selectedUuid) && !isFound && offlineUuid === selectedUuid;
  // the selected machine's maintenance, whether it is live or not: marking a cleaning done needs no connection
  const isMaintenanceOverdue = useHasOverdueEssential(selectedDevice);

  const canvasMode = useCanvasStore((state) => state.mode);
  const mouseMode = useCanvasStore((state) => state.mouseMode);
  const isPreviewMode = useCameraPreviewStore((state) => state.isPreviewMode);
  const isPreviewStarting = useCameraPreviewStore((state) => state.isStarting);
  const isMenuMode =
    isFound && supportsMachineMenu(canvasMode) && !isPreviewMode && !isPreviewStarting && mouseMode !== 'pre_preview';
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // the machine the open menu was opened for: a change of selection closes it without acting
  const menuUuid = useRef<null | string>(null);
  const isActing = useRef(false);
  const focusFirstItem = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Escape belongs to the dropdown first. Let Ant Design close it and restore focus.
  useEffect(
    () => (isMenuOpen && canvasMode === CanvasMode.PathPreview ? shortcuts.enterScope() : undefined),
    [canvasMode, isMenuOpen],
  );

  useEffect(() => {
    if (isMenuOpen && (!isMenuMode || menuUuid.current !== selectedUuid)) {
      setIsMenuOpen(false);
    }
  }, [isMenuOpen, isMenuMode, selectedUuid]);

  useEffect(() => {
    if (!isMenuOpen || !focusFirstItem.current) return undefined;

    focusFirstItem.current = false;

    // the popup renders after this effect; focus its first item (Dashboard) without activating it
    const frame = requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    });

    return () => cancelAnimationFrame(frame);
  }, [isMenuOpen]);

  const text = useMemo(() => {
    if (isMobile) {
      return '';
    }

    if (selectedDevice) {
      return selectedDevice.name;
    }

    return i18n.topbar.select_machine;
  }, [isMobile, selectedDevice, i18n]);

  const handleClick = useCallback(async () => {
    if (warnIfPreviewBusy()) return;

    const { device } = await getDevice(true);

    if (device && device.uuid !== selectedDevice?.uuid) {
      if (previewModeController.isPreviewMode) {
        previewModeController.end();
      } else if (getMouseMode() === 'pre_preview') {
        setMouseMode('select');
      }
    }
  }, [selectedDevice]);

  const openMenu = (withFocus: boolean) => {
    menuUuid.current = selectedUuid ?? null;

    if (withFocus) focusFirstItem.current = true;

    setIsMenuOpen(true);
  };

  const handleOpenChange = (nextOpen: boolean, info?: { source: 'menu' | 'trigger' }) => {
    if (info?.source === 'menu') return;

    if (!nextOpen) {
      focusFirstItem.current = false;
      setIsMenuOpen(false);

      return;
    }

    if (isMenuModeNow(isFound)) {
      openMenu(false);
    } else {
      // no machine, an offline machine, camera preview or another canvas mode: the picker, as before
      handleClick();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (isMenuOpen || !isMenuModeNow(isFound)) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openMenu(true);
    } else if (event.key === 'Enter' || event.key === ' ') {
      // the click that follows opens the menu; focus lands on its first item
      focusFirstItem.current = true;
    }
  };

  let ariaLabel = selectedDevice?.name ?? i18n.topbar.select_machine;
  let title = selectedDevice
    ? sprintf(i18n.topbar.current_machine_tooltip, selectedDevice.name)
    : i18n.topbar.select_machine_tooltip;
  let description: string | undefined;
  let identityText = '';
  let statusSummary = '';
  let dot: React.ReactNode = null;
  let progress: null | string = null;

  if (selectedDevice && liveDevice) {
    const statusText = getMachineStatusText(liveDevice.st_id, i18n);
    const statusColor = getMachineStatusColor(liveDevice.st_id);

    // model and address come from the live (discovered) device, never from the stored selection
    const { address, model } = getDeviceIdentityParts(liveDevice, i18n);
    const identity = [model, address].filter(Boolean).join(' · ');

    if (liveDevice.st_id === 16 && typeof liveDevice.st_prog === 'number') {
      progress = `${Math.floor(liveDevice.st_prog * 100)}%`;
    }

    ariaLabel = `${selectedDevice.name} · ${statusText}`;
    identityText = identity;
    statusSummary = statusText;
    dot = <span aria-hidden className={classNames(styles.dot, styles[statusColor])} data-testid="machine-status-dot" />;

    if (isMenuMode) {
      // the menu leads with the job percentage, as the summary inside it does
      const details = [progress, model, address].filter(Boolean).join(' · ');

      title = sprintf(i18n.topbar.machine_menu_tooltip, [ariaLabel, details].filter(Boolean).join(' · '));
      description = details || undefined;
    } else {
      title = sprintf(i18n.topbar.current_machine_tooltip, [ariaLabel, identity].filter(Boolean).join(' · '));
      description = identity || undefined;
    }
  } else if (selectedDevice && isOffline) {
    ariaLabel = `${selectedDevice.name} · ${i18n.topbar.machine_offline_hint}`;
    title = ariaLabel;
    dot = <span aria-hidden className={classNames(styles.dot, styles.offline)} data-testid="machine-status-dot" />;
  }

  const showProgress = !isMobile && Boolean(progress);
  const overdueText = isMaintenanceOverdue ? i18n.topbar.maintenance_overdue : '';
  // aria-describedby outranks aria-description, so while the percentage describes the button the model and
  // address join it through a hidden span, and so does the overdue maintenance
  const describedBy = showProgress
    ? [progressId, identityText && identityId, overdueText && overdueId].filter(Boolean).join(' ')
    : undefined;
  const ariaDescription = showProgress
    ? undefined
    : [description, overdueText].filter(Boolean).join(' · ') || undefined;

  if (overdueText) title = `${title}\n${overdueText}`;

  const handleMenuClick: MenuProps['onClick'] = async ({ key }) => {
    const device = liveDevice;

    if (key !== 'auto-photo') setIsMenuOpen(false);

    if (isActing.current || !isMenuOpen || !device || menuUuid.current !== device.uuid || !isMenuModeNow(isFound)) {
      return;
    }

    if (key !== 'auto-photo' && key !== 'machine-list' && warnIfPreviewBusy()) return;

    isActing.current = true;

    try {
      // the same actions the Machines menu runs for this machine
      await match(key as MachineMenuKey)
        .with('auto-photo', () => {
          if (!supportsAutoPhoto) return;

          // Settings and the background task both use this preference. The menu never starts a capture.
          const preferences = useGlobalPreferenceStore.getState();

          preferences.set('auto-full-area-preview', !preferences['auto-full-area-preview']);
        })
        .with('dashboard', () => menuDeviceActions.DASHBOARD(device))
        .with('job-history', () => openJobHistory({ machine: device }))
        .with('machine-list', openMachines)
        .with('machine-info', () => menuDeviceActions.MACHINE_INFO(device))
        .with('maintenance-checklist', () => showMaintenanceChecklist(machineKeyOf(device)))
        .with('machine-checklist', () => showMachineChecklistForDevice(device))
        .with('select-machine', () => handleClick())
        .exhaustive();
    } finally {
      isActing.current = false;
    }
  };

  // One focusable, checkable row. rc-menu already activates it on Enter.
  const autoPhotoItem = {
    'aria-checked': autoPhotoEnabled,
    'aria-describedby': autoPhotoId,
    'aria-label': i18n.settings.auto_full_area_preview,
    className: styles['auto-photo'],
    icon: itemIcon('auto-photo'),
    key: 'auto-photo',
    label: (
      <>
        <span className={styles['photo-heading']}>
          {i18n.settings.auto_full_area_preview}
          <span aria-hidden className={styles.switch} />
        </span>
        <span className={styles['photo-hint']} id={autoPhotoId}>
          {i18n.settings.auto_full_area_preview_hint}
        </span>
      </>
    ),
    onKeyDown: (event: React.KeyboardEvent<HTMLLIElement>) => {
      if (event.key !== ' ') return;

      event.preventDefault();
      event.stopPropagation();

      if (!event.repeat) event.currentTarget.click();
    },
    role: 'menuitemcheckbox',
  };

  const menuItems: MenuProps['items'] = [
    { icon: itemIcon('dashboard'), key: 'dashboard', label: i18n.topbar.menu.dashboard },
    { icon: itemIcon('job-history'), key: 'job-history', label: i18n.job_history.job_history },
    { icon: itemIcon('machine-info'), key: 'machine-info', label: i18n.topbar.menu.machine_info },
    {
      // the same mark as the button, with the word the checklist's legend uses for it
      extra: isMaintenanceOverdue ? (
        <span className={styles.overdue} data-testid="maintenance-overdue">
          <span aria-hidden className={styles['overdue-dot']} />
          {i18n.maintenance.status.overdue}
        </span>
      ) : undefined,
      icon: itemIcon('maintenance-checklist'),
      key: 'maintenance-checklist',
      label: i18n.topbar.menu.maintenance_checklist,
    },
    { icon: itemIcon('machine-checklist'), key: 'machine-checklist', label: i18n.machine_checklist.title },
    { type: 'divider' },
    ...(supportsAutoPhoto ? [autoPhotoItem, { type: 'divider' as const }] : []),
    ...(!isWeb()
      ? [{ icon: itemIcon('machine-list'), key: 'machine-list', label: i18n.device_selection.machine_list }]
      : []),
    { icon: itemIcon('select-machine'), key: 'select-machine', label: i18n.topbar.select_machine },
  ];

  const button = (
    <button
      aria-describedby={describedBy}
      aria-description={ariaDescription}
      aria-expanded={isMenuMode ? isMenuOpen : undefined}
      aria-haspopup={isMenuMode ? 'menu' : undefined}
      aria-label={ariaLabel}
      className={styles.button}
      onKeyDown={handleKeyDown}
      title={title}
      type="button"
    >
      <span className={styles.symbol}>
        <span className={styles['icon-wrap']}>
          <TopBarIcons.SelectMachine />
        </span>
        {dot}
        {isMaintenanceOverdue && (
          <span aria-hidden className={styles['maintenance-badge']} data-testid="maintenance-overdue-badge" />
        )}
      </span>
      {!isMobile && (
        <span
          className={classNames(styles.text, { [styles.dimmed]: isOffline })}
          data-machine-name=""
          data-testid="select-machine"
        >
          {text}
        </span>
      )}
      {showProgress && (
        <span className={styles.progress} data-testid="machine-progress" id={progressId}>
          {progress}
        </span>
      )}
      {showProgress && identityText && (
        <span hidden id={identityId}>
          {identityText}
        </span>
      )}
      {showProgress && overdueText && (
        <span hidden id={overdueId}>
          {overdueText}
        </span>
      )}
    </button>
  );

  return (
    <Dropdown
      align={{ offset: [0, 4] }}
      dropdownRender={(menu) => (
        <div className={styles['machine-menu']} ref={menuRef}>
          <div className={styles.summary} data-testid="machine-menu-summary">
            {/* the machine's own silhouette heads its menu; the bar keeps the plain glyph (see the scss) */}
            <MachineModelIcon className={styles['summary-icon']} model={liveDevice?.model} />
            <div className={styles['summary-text']}>
              <div className={styles['summary-name']}>{selectedDevice?.name}</div>
              <div className={styles['summary-status']}>{[statusSummary, progress].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          {menu}
        </div>
      )}
      getPopupContainer={() => document.body}
      menu={{ items: menuItems, onClick: handleMenuClick }}
      onOpenChange={handleOpenChange}
      open={isMenuOpen}
      placement={isMobile ? 'bottom' : 'bottomRight'}
      trigger={['click']}
    >
      {button}
    </Dropdown>
  );
}

export default SelectMachineButton;
