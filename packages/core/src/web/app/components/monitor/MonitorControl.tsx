import type { ReactNode } from 'react';
import React, { use, useEffect, useRef, useState } from 'react';

import { CloseCircleFilled, LoadingOutlined, PauseCircleFilled, PlayCircleFilled } from '@ant-design/icons';
import { Button, Modal, Space } from 'antd';

import DeviceConstants from '@core/app/constants/device-constants';
import { Mode } from '@core/app/constants/monitor-constants';
import { useMonitorChildModal } from '@core/app/contexts/monitorChildModal';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import { useIsMobile } from '@core/app/stores/screenStore';
import MonitorStatus, { ButtonTypes } from '@core/helpers/monitor-status';
import useI18n from '@core/helpers/useI18n';
import type { IReport } from '@core/interfaces/IDevice';

interface Props {
  handleFramingStop: () => Promise<void>;
  isFraming: boolean;
  isFramingTask: boolean;
  isOnPlaying: boolean;
  isPromark: boolean;
  setIsFramingTask: React.Dispatch<React.SetStateAction<boolean>>;
  setIsOnPlaying: React.Dispatch<React.SetStateAction<boolean>>;
}

const pausedStates: ReadonlySet<number> = new Set([
  DeviceConstants.status.PAUSED,
  DeviceConstants.status.PAUSED_FROM_STARTING,
  DeviceConstants.status.PAUSED_FROM_RUNNING,
]);

/** Paused with no error reported: stopping now cannot be undone, so Stop asks first. Any other state stops at once. */
const isQuietlyPaused = (report?: IReport): boolean => {
  if (!report || !pausedStates.has(report.st_id)) return false;

  const { error } = report;

  return !error || (Array.isArray(error) && error.length === 0);
};

const MonitorControl = ({
  handleFramingStop,
  isFraming,
  isFramingTask,
  isOnPlaying,
  isPromark,
  setIsFramingTask,
  setIsOnPlaying,
}: Props): ReactNode => {
  const { alert: tAlert, monitor: tMonitor } = useI18n();
  const isMobile = useIsMobile();
  const buttonShape = isMobile ? 'round' : 'default';
  const { isConnectionLost, mode, onPause, onPlay, onStop, report, totalTaskTime } = use(MonitorContext);
  const onPlayingTimer = useRef<NodeJS.Timeout | null>(null);
  const [isStopQuestionOpen, setIsStopQuestionOpen] = useState(false);
  // the session the question was asked for: a new session means another job, so the question closes
  const stopQuestionSession = useRef<IReport['session']>(undefined);
  const hasConfirmedStop = useRef(false);
  const stopButtonRef = useRef<HTMLButtonElement>(null);
  const stopCancelRef = useRef<HTMLButtonElement>(null);

  useMonitorChildModal(isStopQuestionOpen);

  const handleStopClick = () => {
    if (!isQuietlyPaused(report)) {
      onStop();

      return;
    }

    stopQuestionSession.current = report.session;
    hasConfirmedStop.current = false;
    setIsStopQuestionOpen(true);
  };

  const handleStopConfirm = () => {
    if (hasConfirmedStop.current) return;

    hasConfirmedStop.current = true;
    setIsStopQuestionOpen(false);
    onStop();
  };

  useEffect(() => {
    if (!isStopQuestionOpen) return;

    if (!isQuietlyPaused(report) || report.session !== stopQuestionSession.current || isConnectionLost) {
      setIsStopQuestionOpen(false);
    }
  }, [isConnectionLost, isStopQuestionOpen, report]);

  useEffect(() => {
    if (!isStopQuestionOpen) return undefined;

    // Cancel starts focused, so Enter right after opening keeps the job paused
    const timer = setTimeout(() => stopCancelRef.current?.focus());

    return () => clearTimeout(timer);
  }, [isStopQuestionOpen]);

  const restoreFocusAfterStopQuestion = () => {
    const stopButton = stopButtonRef.current;

    if (stopButton?.isConnected && !stopButton.disabled) {
      stopButton.focus();

      return;
    }

    // never Start or Resume: back to the Job tab
    document.querySelector<HTMLElement>('.ant-modal [role="tab"][aria-selected="true"]')?.focus();
  };

  const triggerOnPlay = async () => {
    setIsOnPlaying(true);
    setIsFramingTask(false);

    if (isFraming) {
      await handleFramingStop();
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    await onPlay(isPromark);

    onPlayingTimer.current = setTimeout(
      () => {
        setIsOnPlaying(false);
      },
      totalTaskTime < 3 ? 2000 : 5000,
    );
  };

  const mapButtonTypeToElement = (type: ButtonTypes): ReactNode => {
    const enabled = type % 2 === 1;

    switch (type) {
      case ButtonTypes.PLAY:
      case ButtonTypes.DISABLED_PLAY:
        return (
          <Button
            disabled={!enabled || isOnPlaying}
            key={type}
            onClick={triggerOnPlay}
            shape={buttonShape}
            type="primary"
          >
            {isOnPlaying ? <LoadingOutlined spin /> : <PlayCircleFilled />}
            {tMonitor.go}
          </Button>
        );
      case ButtonTypes.RESUME:
      case ButtonTypes.DISABLED_RESUME:
        return (
          <Button
            disabled={!enabled || isOnPlaying}
            key={type}
            onClick={() => onPlay()}
            shape={buttonShape}
            type="primary"
          >
            <PlayCircleFilled />
            {tMonitor.resume}
          </Button>
        );
      case ButtonTypes.PAUSE:
      case ButtonTypes.DISABLED_PAUSE:
        return (
          <Button disabled={!enabled} key={type} onClick={() => onPause()} shape={buttonShape} type="primary">
            <PauseCircleFilled />
            {tMonitor.pause}
          </Button>
        );
      case ButtonTypes.STOP:
      case ButtonTypes.DISABLED_STOP:
        return (
          <Button
            danger
            disabled={!enabled}
            key={type}
            onClick={handleStopClick}
            ref={stopButtonRef}
            shape={buttonShape}
          >
            <CloseCircleFilled />
            {tMonitor.stop_job}
          </Button>
        );
      default:
        return null;
    }
  };

  const canStart = report?.st_id === DeviceConstants.status.IDLE || isFramingTask;

  useEffect(() => {
    // Fixme: when task code is too long, Promark working status may not updated in time
    if (!isFraming && isOnPlaying && report?.st_id === DeviceConstants.status.RUNNING) {
      setIsOnPlaying(false);

      if (onPlayingTimer.current) {
        clearTimeout(onPlayingTimer.current);
      }
    }
  }, [isOnPlaying, report, isFraming, setIsOnPlaying]);

  if (mode === Mode.PREVIEW || mode === Mode.FILE_PREVIEW || isFramingTask || isOnPlaying) {
    return (
      <Space>
        <Button disabled={!canStart || isOnPlaying} onClick={triggerOnPlay} shape={buttonShape} type="primary">
          {isOnPlaying ? <LoadingOutlined spin /> : <PlayCircleFilled />}
          {tMonitor.go}
        </Button>
      </Space>
    );
  }

  if (mode === Mode.WORKING) {
    return (
      <>
        <Space size={16} wrap>
          {MonitorStatus.getControlButtonType(report).map((type) => mapButtonTypeToElement(type))}
        </Space>
        <Modal
          afterClose={restoreFocusAfterStopQuestion}
          centered
          focusTriggerAfterClose={false}
          footer={[
            <Button autoFocus key="cancel" onClick={() => setIsStopQuestionOpen(false)} ref={stopCancelRef}>
              {tAlert.cancel}
            </Button>,
            <Button danger key="stop" onClick={handleStopConfirm}>
              {tMonitor.stop_job}
            </Button>,
          ]}
          maskClosable={false}
          onCancel={() => setIsStopQuestionOpen(false)}
          open={isStopQuestionOpen}
          title={tMonitor.forceStop}
        >
          {tMonitor.stop_paused_consequence}
        </Modal>
      </>
    );
  }

  return null;
};

export default MonitorControl;
