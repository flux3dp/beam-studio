import React, { useEffect, useState } from 'react';

import {
  AppstoreOutlined,
  CheckOutlined,
  PlusOutlined,
  ReloadOutlined,
  RightOutlined,
  ToolOutlined,
  UnorderedListOutlined,
  WifiOutlined,
} from '@ant-design/icons';
import { Button, Progress, Spin, Tooltip } from 'antd';
import classNames from 'classnames';

import beamboxGlobalInteraction from '@core/app/actions/beambox/beambox-global-interaction';
import menuDeviceActions from '@core/app/actions/beambox/menuDeviceActions';
import { showConnectionIssueGuide } from '@core/app/actions/dialog-controller';
import tabController from '@core/app/actions/tabController';
import Tabs from '@core/app/components/beambox/TopBar/tabs/Tabs';
import MachineModelIcon, { GenericMachineIcon } from '@core/app/components/common/MachineModelIcon';
import { isConnectionIssueGuideAvailable } from '@core/app/components/dialogs/ConnectionIssueGuide/resolveConnectionIssueModel';
import { showMaintenanceChecklist } from '@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist';
import { modelLabel } from '@core/app/components/dialogs/MaintenanceChecklist/utils';
import badge from '@core/app/components/monitor/MachineStatusBadge.module.scss';
import deviceConstants from '@core/app/constants/device-constants';
import { MenuEvents, MiscEvents, TabConstants } from '@core/app/constants/ipcEvents';
import MachineMenuIcons from '@core/app/icons/machine-menu/MachineMenuIcons';
import { useStorageStore } from '@core/app/stores/storageStore';
import { getDeviceIdentityParts, getDeviceTransport } from '@core/helpers/device/deviceIdentity';
import { getMachineStatusColor, getMachineStatusText } from '@core/helpers/device/machineStatus';
import { useDeviceList } from '@core/helpers/hooks/useDeviceList';
import { isMac } from '@core/helpers/system-helper';
import useI18n from '@core/helpers/useI18n';
import communicator from '@core/implementations/communicator';
import type { Tab } from '@core/interfaces/Tab';

import { openMachineSetup, openRoutedSetup } from '../InitializeMachine/EditorSetup/openMachineSetup';
import { beamGoModelItem, laserModelItems, promarkModelItems } from '../InitializeMachine/modelItems';

import styles from './Machines.module.scss';
import { buildRoster, type MachineEntry } from './roster';

const models = [...laserModelItems, beamGoModelItem, ...promarkModelItems];

const selectionForTab = (tabs: Tab[]) =>
  tabs.find(({ id }) => id === tabController.getCurrentId())?.machines?.selected ?? null;

function MachineCard({ entry }: { entry: MachineEntry }) {
  const lang = useI18n();
  const { device, key, model, name, selected } = entry;
  const [opening, setOpening] = useState(false);
  const image = models.find((item) => item.model === model)?.imageSrc;
  const { address, model: label } = device ? getDeviceIdentityParts(device, lang) : { model: modelLabel(model) };
  const identity = [label, address, (!device || getDeviceTransport(device) !== 'network') && key];
  const title = name || label || key;
  const status = device ? getMachineStatusText(device.st_id, lang) : lang.device_selection.offline;
  const color = device ? getMachineStatusColor(device.st_id) : 'grey';
  const progress = device?.st_id === deviceConstants.status.RUNNING ? device.st_prog : undefined;
  const percent =
    typeof progress === 'number' && Number.isFinite(progress)
      ? Math.min(100, Math.max(0, Math.round(progress * 100)))
      : null;
  const openDashboard = async () => {
    if (!device || opening) return;

    setOpening(true);
    try {
      await menuDeviceActions.DASHBOARD(device);
    } finally {
      setOpening(false);
    }
  };

  return (
    <article
      aria-label={title}
      className={classNames(styles.card, { [styles.current]: selected, [styles.offline]: !device })}
    >
      <div className={styles.photo}>
        {image ? (
          <img alt="" draggable={false} src={image} />
        ) : (
          <MachineModelIcon fallback={<GenericMachineIcon />} model={model} />
        )}
      </div>
      <div className={styles.details}>
        <div className={styles.identity}>
          <h3>{title}</h3>
          {selected && (
            <Tooltip title={lang.find_in_beam_studio.selected_machine}>
              <span className={styles.selected}>
                <CheckOutlined aria-hidden />
                <span>{lang.find_in_beam_studio.selected_machine}</span>
              </span>
            </Tooltip>
          )}
        </div>
        <span className={styles.meta}>{identity.filter((part) => part && part !== title).join(' · ')}</span>
      </div>
      <div className={styles.state}>
        <span className={classNames(badge.status, badge[color])}>
          <i aria-hidden className={badge.dot} />
          {status}
        </span>
        {percent !== null && (
          <Progress
            aria-label={status}
            className={styles.progress}
            format={(value) => `${value}%`}
            percent={percent}
            size="small"
          />
        )}
      </div>
      <div className={styles.actions}>
        {device ? (
          <Button
            className={styles.action}
            icon={<MachineMenuIcons.Dashboard aria-hidden />}
            loading={opening}
            onClick={openDashboard}
            type={selected ? 'primary' : 'default'}
          >
            {lang.topbar.menu.dashboard}
          </Button>
        ) : (
          <Button
            className={styles.action}
            icon={<ReloadOutlined aria-hidden />}
            onClick={() =>
              void openRoutedSetup(`#/initialize/connect/select-connection-type?model=${encodeURIComponent(model)}`)
            }
          >
            {lang.device_selection.reconnect}
          </Button>
        )}
        <Tooltip title={lang.topbar.menu.maintenance_checklist}>
          <Button
            aria-label={lang.topbar.menu.maintenance_checklist}
            className={styles.maintenance}
            icon={<ToolOutlined />}
            onClick={() => showMaintenanceChecklist(key)}
          />
        </Tooltip>
      </div>
    </article>
  );
}

export default function Machines() {
  const lang = useI18n();
  const [fullscreen, setFullscreen] = useState(false);
  const [layout, setLayout] = useState<'cards' | 'list'>('cards');
  const [searching, setSearching] = useState(true);
  const [selected, setSelected] = useState(() => selectionForTab(tabController.getAllTabs()));
  const records = useStorageStore((state) => state['maintenance-records']);
  const devices = useDeviceList('machines-page', {
    signature: (d) => [d.uuid, d.serial, d.source, d.name, d.model, d.ipaddr, d.st_id, d.st_prog].join('|'),
  });
  const entries = buildRoster(devices, records, selected);
  const networkModel = entries.find((entry) => isConnectionIssueGuideAvailable(entry.model))?.model;

  useEffect(() => {
    // Setup returns here after a full reload, including on subsequent visits.
    window.homePage = `#${TabConstants.machinesPath}`;

    const timer = setTimeout(() => setSearching(false), 6000);
    const onFullscreen = (_: unknown, value: boolean) => setFullscreen(value);
    const onTabs = (tabs: Tab[]) => setSelected(selectionForTab(tabs));

    tabController.onTabsUpdated(onTabs);
    communicator.on(MiscEvents.WindowFullscreen, onFullscreen);
    communicator.on(MenuEvents.NewAppMenu, beamboxGlobalInteraction.attach);
    communicator.send(MiscEvents.FrontendReady);

    return () => {
      clearTimeout(timer);
      tabController.offTabsUpdated(onTabs);
      communicator.off(MiscEvents.WindowFullscreen, onFullscreen);
      communicator.off(MenuEvents.NewAppMenu, beamboxGlobalInteraction.attach);
    };
  }, []);

  return (
    <div className={styles.page}>
      <div className={classNames(styles.tabs, { [styles.mac]: isMac() && !fullscreen })}>
        <Tabs />
      </div>
      <main className={styles.content}>
        <div className={styles.heading}>
          <h1>{lang.maintenance.machine_groups.my_machines}</h1>
          <div className={styles.toolbar}>
            {entries.length > 0 && (
              <div aria-label={lang.device_selection.machine_list} className={styles.views} role="group">
                {(
                  [
                    ['cards', lang.device_selection.card_view, AppstoreOutlined],
                    ['list', lang.device_selection.list_view, UnorderedListOutlined],
                  ] as const
                ).map(([mode, label, Icon]) => (
                  <Tooltip key={mode} title={label}>
                    <button
                      aria-label={label}
                      aria-pressed={layout === mode}
                      onClick={() => setLayout(mode)}
                      type="button"
                    >
                      <Icon aria-hidden />
                    </button>
                  </Tooltip>
                ))}
              </div>
            )}
            <Button
              icon={<PlusOutlined aria-hidden />}
              onClick={() => void openMachineSetup()}
              size="large"
              type="primary"
            >
              {lang.topbar.menu.add_new_machine}
            </Button>
          </div>
        </div>
        {entries.length ? (
          <div className={classNames(styles.roster, styles[layout])}>
            {entries.map((entry) => (
              <MachineCard entry={entry} key={entry.key} />
            ))}
          </div>
        ) : (
          <div className={styles.empty} role="status">
            <GenericMachineIcon className={styles.placeholder} />
            {searching ? (
              <>
                <Spin size="small" />
                {lang.device_selection.searching}
              </>
            ) : (
              <Button onClick={() => showConnectionIssueGuide()} type="link">
                {lang.device_selection.cant_find_machine}
              </Button>
            )}
          </div>
        )}
        <h2>{lang.device_selection.setup_and_care}</h2>
        <div className={styles.links}>
          {(networkModel || !entries.length) && (
            <button className={styles.link} onClick={() => showConnectionIssueGuide(networkModel)} type="button">
              <WifiOutlined aria-hidden />
              <span>{lang.connection_issue_guide.alert_link}</span>
              <RightOutlined aria-hidden />
            </button>
          )}
          <button className={styles.link} onClick={() => showMaintenanceChecklist()} type="button">
            <ToolOutlined aria-hidden />
            <span>{lang.topbar.menu.maintenance_checklist}</span>
            <RightOutlined aria-hidden />
          </button>
        </div>
      </main>
    </div>
  );
}
