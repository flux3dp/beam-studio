import React, { useEffect, useMemo } from 'react';

import { CameraOutlined, FolderOutlined, LoadingOutlined, PictureOutlined } from '@ant-design/icons';
import { Tabs } from 'antd';

import { promarkModels } from '@core/app/actions/beambox/constant';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import tabController from '@core/app/actions/tabController';
import DashboardHistoryTab from '@core/app/components/JobHistory/DashboardHistoryTab';
import DashboardJobActions from '@core/app/components/JobHistory/DashboardJobActions';
import { setOpenDashboard } from '@core/app/components/JobHistory/open';
import deviceConstants from '@core/app/constants/device-constants';
import { Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import MachineMenuIcons from '@core/app/icons/machine-menu/MachineMenuIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import DraggableModal from '@core/app/widgets/DraggableModal';
import { getMachineStatusColor } from '@core/helpers/device/machineStatus';
import { getMachineKey } from '@core/helpers/job-history/format';
import localeHelper from '@core/helpers/locale-helper';
import MonitorStatus from '@core/helpers/monitor-status';
import shortcuts from '@core/helpers/shortcuts';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import badge from './MachineStatusBadge.module.scss';
import styles from './Monitor.module.scss';
import MonitorCamera from './MonitorCamera';
import MonitorFilelist from './MonitorFilelist';
import MonitorTask from './MonitorTask';

interface Props {
  device: IDeviceInfo;
}

const key = 'monitor.upload.file';

const Monitor = ({ device }: Props): React.JSX.Element => {
  const LANG = useI18n();
  const isMobile = useIsMobile();
  const {
    currentPath,
    filePreviewTarget,
    isConnectionLost,
    mode,
    onClose,
    report,
    setMonitorMode,
    showCurrentJob,
    taskImageURL,
    uploadProgress,
  } = React.use(MonitorContext);
  const machineKey = getMachineKey(device);
  const isPromark = useMemo(() => promarkModels.has(device.model), [device.model]);
  // if Promark, taskMode is always working to prevent FramingTaskManager unmount
  // an opened machine file keeps its preview when the user comes back from Camera or File
  const idleTaskMode = filePreviewTarget ? Mode.FILE_PREVIEW : Mode.PREVIEW;
  const taskMode = report?.st_id === deviceConstants.status.IDLE && !isPromark ? idleTaskMode : Mode.WORKING;
  const monitorMode = [Mode.FILE_PREVIEW, Mode.PREVIEW, Mode.WORKING].includes(mode) ? taskMode : mode;
  const [isUploadCompleted, setIsUploadCompleted] = React.useState(true);

  // A dashboard can stay open behind the Machines tab. Release its stream until this view returns.
  const [focused, setFocused] = React.useState(tabController.isFocused);

  useEffect(() => {
    const pause = () => setFocused(false);
    const resume = () => setFocused(true);

    tabController.onBlurred(pause);
    tabController.onFocused(resume);

    return () => {
      tabController.offBlurred(pause);
      tabController.offFocused(resume);
    };
  }, []);

  // job history finds this Dashboard: a resend started from it shows on the Job tab, its history on History
  useEffect(
    () =>
      setOpenDashboard({
        key: machineKey,
        showHistory: () => setMonitorMode(Mode.HISTORY),
        showRun: () => void showCurrentJob(),
      }),
    [machineKey, setMonitorMode, showCurrentJob],
  );

  // F1 (framing) would start behind the Dashboard: take it over, doing nothing, while the Dashboard is open
  useEffect(() => shortcuts.on(['F1'], () => {}, { isBlocking: true }), []);

  const tabItems = [
    taskImageURL || isPromark
      ? {
          children: <MonitorTask device={device} />,
          key: taskMode,
          label: (
            <div className={styles.tabLabel}>
              <PictureOutlined className={styles.icon} />
              {LANG.monitor.taskTab}
            </div>
          ),
        }
      : null,
    isPromark
      ? null
      : {
          children: <MonitorFilelist path={currentPath.join('/')} />,
          key: Mode.FILE,
          label: (
            <div className={styles.tabLabel}>
              <FolderOutlined className={styles.icon} />
              {LANG.topmenu.file.label}
            </div>
          ),
        },
    // TODO: Fix Promark camera
    localeHelper.isNorthAmerica || isPromark
      ? null
      : {
          // render only while active: antd keeps visited panes mounted, which would keep the camera streaming
          children:
            focused && monitorMode === Mode.CAMERA ? (
              <div className={styles.cameraPane}>
                <MonitorCamera device={device} />
              </div>
            ) : null,
          key: Mode.CAMERA,
          label: (
            <div className={styles.tabLabel}>
              <CameraOutlined className={styles.icon} />
              {LANG.monitor.camera}
            </div>
          ),
        },
    // past jobs, after the live ones; local, so there for every machine and before the connection is up
    {
      children: <DashboardHistoryTab machine={{ key: machineKey, name: device.name }} />,
      key: Mode.HISTORY,
      label: (
        <div className={styles.tabLabel}>
          <MachineMenuIcons.History className={styles.icon} />
          {LANG.job_history.history_tab}
        </div>
      ),
    },
  ].filter(Boolean) as Array<{ children: null | React.JSX.Element; key: Mode; label: React.JSX.Element }>;

  useEffect(() => {
    if (uploadProgress != null) {
      MessageCaller.openMessage({
        content: `${LANG.beambox.popup.progress.uploading}...`,
        key,
        level: MessageLevel.LOADING,
      });
      setIsUploadCompleted(false);
    } else if (report && !isUploadCompleted) {
      MessageCaller.openMessage({
        content: LANG.beambox.popup.successfully_uploaded,
        duration: 2,
        key,
        level: MessageLevel.SUCCESS,
        onClose: () => {
          setIsUploadCompleted(true);
        },
      });
    }
  }, [LANG, isUploadCompleted, report, uploadProgress]);

  const statusText = useMemo(() => {
    if (isConnectionLost) return LANG.device.reconnecting;

    if (uploadProgress != null) {
      return LANG.beambox.popup.progress.uploading;
    }

    if (report?.st_label || report?.st_id != null) {
      if (report.st_label) {
        return MonitorStatus.getDisplayStatus(report.st_label);
      }

      return MonitorStatus.getDisplayStatus(MonitorStatus.getStLabel(report.st_id));
    }

    return LANG.monitor.connecting;
  }, [LANG, isConnectionLost, report, uploadProgress]);

  const reconnecting = isConnectionLost || report?.st_id === deviceConstants.status.RECONNECTING;
  const getBadgeColor = () => {
    if (reconnecting) return 'grey';

    if (uploadProgress != null) return 'blue';

    if (report?.st_id === deviceConstants.status.COMPLETED) return 'green';

    return getMachineStatusColor(report?.st_id);
  };

  return (
    <DraggableModal
      className={styles.frame}
      footer={null}
      maskClosable={false}
      onCancel={onClose}
      open
      title={
        <div className={styles.header} data-monitor-header>
          <div className={styles.identity}>
            <span className={styles.machine} title={device.name}>
              {device.name}
            </span>
            <span className={`${badge.status} ${badge[getBadgeColor()]}`} data-monitor-status>
              {reconnecting ? <LoadingOutlined aria-hidden /> : <i aria-hidden className={badge.dot} />}
              {statusText}
            </span>
          </div>
          <DashboardJobActions device={device} />
        </div>
      }
      width="var(--monitor-width)"
    >
      <Tabs
        activeKey={monitorMode}
        className={styles.tabs}
        items={tabItems}
        onChange={(key) => setMonitorMode(key as Mode)}
        tabBarGutter={isMobile ? 16 : 24}
      />
    </DraggableModal>
  );
};

export default Monitor;
