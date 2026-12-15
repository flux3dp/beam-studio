import React, { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ClockCircleOutlined, FileOutlined, LoadingOutlined } from '@ant-design/icons';
import type { ProgressProps } from 'antd';
import { Button, Col, Progress, Row } from 'antd';
import classNames from 'classnames';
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
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import MonitorControl from './MonitorControl';
import styles from './MonitorTask.module.scss';

const defaultImage = 'core-img/ph_l.png';

interface Props {
  device: IDeviceInfo;
}

const MonitorTask = ({ device }: Props): React.JSX.Element => {
  const { framing: tFraming, monitor: tMonitor } = useI18n();
  const { fileInfo, mode, previewTask, report, setFramingRun, taskImageURL, totalTaskTime, uploadProgress } =
    use(MonitorContext);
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

  // the context decides what Retry does after an abort, and a framing run must not rerun a job
  useEffect(() => setFramingRun(isFramingTask), [isFramingTask, setFramingRun]);

  const [type, setType] = useState(options[0]);
  const isInWorkingState = useMemo(
    () =>
      !isFramingTask &&
      [
        DeviceConstants.status.PAUSED_FROM_RUNNING,
        DeviceConstants.status.RECONNECTING,
        DeviceConstants.status.RUNNING,
      ].includes(report.st_id),
    [isFramingTask, report.st_id],
  );
  const shouldDisableFraming = useMemo(
    () => isStoppingFraming || isOnPlaying || isInWorkingState,
    [isInWorkingState, isOnPlaying, isStoppingFraming],
  );
  /* for Promark framing */

  const getJobTime = (): React.ReactNode => {
    const isWorking = mode === Mode.WORKING;
    let jobTimeStr: string | undefined = undefined;

    if (isFramingTask) {
      jobTimeStr = `${FormatDuration(Math.max(totalTaskTime, 1))}`;
    } else if (isWorking && report?.prog && totalTaskTime) {
      jobTimeStr = sprintf(tMonitor.time_left, FormatDuration(Math.max(totalTaskTime * (1 - report.prog), 1)));
    } else if (totalTaskTime) {
      const duration = FormatDuration(Math.max(totalTaskTime, 1));

      jobTimeStr = isWorking ? sprintf(tMonitor.time_left, duration) : duration;
    }

    return jobTimeStr ? (
      <div className={styles['right-text']}>
        <ClockCircleOutlined />
        &nbsp;
        {jobTimeStr}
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

  const renderProgress = (): React.ReactNode => {
    let percent: ProgressProps['percent'] = undefined;
    let status: ProgressProps['status'] = undefined;

    if (isFramingTask || isOnPlaying) {
      // Show empty progress bar
    } else if (uploadProgress !== null) {
      percent = Number(uploadProgress);
    } else if (report && report.st_id !== DeviceConstants.status.IDLE) {
      percent = Math.min(Number.parseInt((report.prog * 100).toFixed(1), 10), 99);

      if (report.st_id === DeviceConstants.status.COMPLETED) {
        percent = 100;
        status = 'success';
      } else if (report.st_id === DeviceConstants.status.ABORTED) {
        status = 'exception';
      }
    }

    return percent === undefined ? (
      <Progress showInfo={false} />
    ) : (
      <Progress
        percent={percent}
        status={status ?? 'active'}
        strokeColor={status ? undefined : { from: '#108ee9', to: '#87d068' }}
      />
    );
  };

  const renderFileInfo = (): React.JSX.Element => {
    const fileName = fileInfo ? fileInfo[0] : previewTask?.fileName;

    return (
      <div className={styles['left-text']}>
        <FileOutlined />
        &nbsp;
        {fileName || tMonitor.task.BEAMBOX}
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

  return (
    <div className={classNames(styles.task, { [styles.beamgo]: isBeamGo })}>
      <div className={styles['info-container']}>
        <img src={taskImageURL || defaultImage} />
        <div className={styles['info-bar']}>
          <Row>
            <Col md={12} span={24}>
              {renderFileInfo()}
            </Col>
            <Col md={12} span={24}>
              {getJobTime()}
            </Col>
          </Row>
        </div>
      </div>
      {taskImageURL || isInWorkingState ? (
        <>
          {isBeamGo && (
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
          {renderPromarkFramingButton()}
          <Row>
            <Col md={12} span={24}>
              {renderProgress()}
            </Col>
            <Col md={12} span={24}>
              <div className={styles['control-buttons']}>
                <MonitorControl
                  handleFramingStop={handleFramingStop}
                  isFraming={isFraming}
                  isFramingTask={isFramingTask}
                  isOnPlaying={isOnPlaying}
                  isPromark={isPromark}
                  setIsFramingTask={setIsFramingTask}
                  setIsOnPlaying={setIsOnPlaying}
                />
              </div>
            </Col>
          </Row>
        </>
      ) : (
        <div>{tMonitor.no_task_info}</div>
      )}
    </div>
  );
};

export default MonitorTask;
