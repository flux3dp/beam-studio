import React, { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ClockCircleOutlined, FileOutlined, LoadingOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import { galvoModels } from '@core/app/actions/beambox/constant';
import FramingPower from '@core/app/components/dialogs/beamgo/FramingPower';
import DeviceConstants from '@core/app/constants/device-constants';
import { Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import { renderFramingIcon } from '@core/app/icons/framing/FramingIcons';
import { getFramingPower, setFramingPower } from '@core/helpers/device/beamgo/settings';
import type { TFramingType } from '@core/helpers/device/framing';
import FramingTaskManager, { framingOptions, getFramingOptions } from '@core/helpers/device/framing';
import FormatDuration from '@core/helpers/duration-formatter';
import MonitorStatus from '@core/helpers/monitor-status';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import MaintenanceReminder from './MaintenanceReminder';
import MonitorControl from './MonitorControl';
import styles from './MonitorTask.module.scss';
import NotificationOffer from './NotificationOffer';
import TaskFooter from './TaskFooter';

const defaultImage = 'core-img/ph_l.png';

interface Props {
  device: IDeviceInfo;
}

const MonitorTask = ({ device }: Props): React.JSX.Element => {
  const { framing: tFraming, monitor: tMonitor } = useI18n();
  const { fileInfo, mode, previewTask, report, taskImageURL, totalTaskTime } = use(MonitorContext);
  const contentRef = useRef<HTMLDivElement>(null);
  const scrollToReminder = useCallback(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, []);
  const isPromark = useMemo(() => galvoModels.has(device.model), [device.model]);
  const [isOnPlaying, setIsOnPlaying] = useState(false);
  /* for Promark framing */
  const options = useMemo(() => getFramingOptions(device), [device]);
  const isBeamGo = device.model === 'fbg1';
  const [framingPower, updateFramingPower] = useState(getFramingPower);
  const manager = useRef<FramingTaskManager | null>(null);
  const [isFraming, setIsFraming] = useState(false);
  const [isFramingTask, setIsFramingTask] = useState(false);
  const [isStoppingFraming, setIsStoppingFraming] = useState(false);

  const [type, setType] = useState(options[0]);
  const isInWorkingState = useMemo(
    () =>
      !isFramingTask &&
      [
        DeviceConstants.status.PAUSED_FROM_RUNNING,
        DeviceConstants.status.RECONNECTING,
        DeviceConstants.status.RUNNING,
      ].includes(report?.st_id),
    [isFramingTask, report.st_id],
  );
  const shouldDisableFraming = useMemo(
    () => isStoppingFraming || isOnPlaying || isInWorkingState,
    [isInWorkingState, isOnPlaying, isStoppingFraming],
  );
  /* for Promark framing */

  const getJobTime = (): React.ReactNode => {
    // A completed or aborted job stays in working mode until it is dismissed, but nothing is left of
    // it: show the job's whole time as a plain duration, as outside working mode, never as "… left"
    const isCountingDown = mode === Mode.WORKING && !MonitorStatus.isAbortedOrCompleted(report);
    let jobTimeStr: string | undefined = undefined;

    if (isFramingTask) {
      jobTimeStr = `${FormatDuration(Math.max(totalTaskTime, 1))}`;
    } else if (isCountingDown && report?.prog && totalTaskTime) {
      jobTimeStr = sprintf(tMonitor.time_left, FormatDuration(Math.max(totalTaskTime * (1 - report.prog), 1)));
    } else if (totalTaskTime) {
      const duration = FormatDuration(Math.max(totalTaskTime, 1));

      // no progress reported yet (a job that has just started): the whole time is still ahead
      jobTimeStr = isCountingDown ? sprintf(tMonitor.time_left, duration) : duration;
    }

    return jobTimeStr ? (
      <div className={styles['right-text']}>
        <ClockCircleOutlined />
        <span>{jobTimeStr}</span>
      </div>
    ) : null;
  };

  /* for Promark framing */
  const handleFramingStop = useCallback(async () => {
    setIsStoppingFraming(true);
    await manager.current?.stopFraming();
    await manager.current?.resetPromarkParams();
  }, []);

  const handleFramingStart = useCallback(
    async (forceType: TFramingType) => {
      setType(forceType);

      const res = await manager.current?.startFraming(forceType, { lowPower: isBeamGo ? framingPower : 0 });

      if (!res) {
        setType(type);
      }
    },
    [type, isBeamGo, framingPower],
  );

  const renderIcon = useCallback(
    (parentType: TFramingType) => {
      if (isFraming && isFramingTask && parentType === type) {
        return <LoadingOutlined className={styles['icon-framing']} spin />;
      }

      return renderFramingIcon(parentType, styles['icon-framing']);
    },
    [isFraming, isFramingTask, type],
  );

  const renderFramingButtons = (): React.ReactNode =>
    options.map((option) => (
      <Button
        disabled={shouldDisableFraming}
        icon={renderIcon(option)}
        key={option}
        onClick={async () => {
          if (isFraming) {
            await handleFramingStop();
            await new Promise((resolve) => setTimeout(resolve, 500));
          }

          if (!isFraming || option !== type) {
            setIsFramingTask(true);
            setIsFraming(true);
            handleFramingStart(option);
          }
        }}
      >
        {tFraming[framingOptions[option].title]}
      </Button>
    ));

  const renderPromarkFramingButton = (): React.ReactNode => {
    // BeamGo puts its framing button on the framing power row instead.
    if (!isPromark || isBeamGo) return null;

    return (
      <div className={styles['framing-buttons']}>
        <div className={styles.label}>{tFraming.framing}:</div>
        {renderFramingButtons()}
      </div>
    );
  };
  /* for Promark framing */

  const renderFileInfo = (): React.JSX.Element => {
    const fileName = fileInfo ? fileInfo[0] : previewTask?.fileName;

    return (
      <div className={styles['left-text']}>
        <FileOutlined />
        <span>{fileName || tMonitor.task.BEAMBOX}</span>
      </div>
    );
  };

  useEffect(() => {
    let managerIsFraming = false;

    manager.current = new FramingTaskManager(device, 'monitor.framing');
    manager.current.on('status-change', (status: boolean) => {
      if (status) {
        managerIsFraming = true;
        setIsFraming(true);
      } else {
        managerIsFraming = false;
        setTimeout(() => {
          setIsFraming(managerIsFraming);
          setIsStoppingFraming(false);
        }, 1500);
      }
    });

    return () => {
      manager.current?.destroy();
    };
  }, [device, manager, setIsFraming]);

  const hasTask = Boolean(taskImageURL || isInWorkingState);
  const isEmpty = isPromark && !hasTask;

  return (
    <div className={styles.task}>
      <div className={styles.content} ref={contentRef}>
        <MaintenanceReminder device={device} onAppear={scrollToReminder} />
        <div className={styles.preview}>
          {isEmpty ? tMonitor.no_task_info : <img alt="" src={taskImageURL || defaultImage} />}
        </div>
        {!isEmpty && (
          <div className={styles['info-bar']}>
            {renderFileInfo()}
            {getJobTime()}
          </div>
        )}
        {hasTask && <NotificationOffer />}
        {hasTask && isBeamGo && (
          <div className={styles['beamgo-framing']}>
            <FramingPower
              disabled={isFraming || shouldDisableFraming}
              extra={renderFramingButtons()}
              onChange={(value) => {
                setFramingPower(value);
                updateFramingPower(value);
              }}
              value={framingPower}
            />
          </div>
        )}
        {hasTask && renderPromarkFramingButton()}
      </div>
      {hasTask && (
        <TaskFooter hideReport={isFramingTask || isOnPlaying}>
          <MonitorControl
            handleFramingStop={handleFramingStop}
            isFraming={isFraming}
            isFramingTask={isFramingTask}
            isOnPlaying={isOnPlaying}
            isPromark={isPromark}
            setIsFramingTask={setIsFramingTask}
            setIsOnPlaying={setIsOnPlaying}
          />
        </TaskFooter>
      )}
    </div>
  );
};

export default MonitorTask;
