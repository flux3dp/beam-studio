import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { InfoCircleOutlined, LoadingOutlined } from '@ant-design/icons';
import { Button, Checkbox, Divider, Flex, Spin, Tooltip } from 'antd';
import classNames from 'classnames';

import { handleExportClick } from '@core/app/actions/beambox/export/GoButton/handleExportClick';
import FramingPower from '@core/app/components/dialogs/beamgo/FramingPower';
import { renderFramingIcon } from '@core/app/icons/framing/FramingIcons';
import icons from '@core/app/icons/icons';
import DraggableModal from '@core/app/widgets/DraggableModal';
import { getFramingPower, setFramingPower } from '@core/helpers/device/beamgo/settings';
import type { TFramingType } from '@core/helpers/device/framing';
import { FramingType } from '@core/helpers/device/framing';
import FramingTaskManager, { framingOptions, getFramingOptions } from '@core/helpers/device/framing';
import shortcuts from '@core/helpers/shortcuts';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './index.module.scss';

interface Props {
  device: IDeviceInfo;
  onClose: () => void;
  startOnOpen?: boolean;
}

const PromarkFramingModal = ({ device, onClose, startOnOpen = false }: Props): React.JSX.Element => {
  const lang = useI18n();
  const { framing: tFraming } = lang;
  const options = useMemo(() => getFramingOptions(device), [device]);
  const isBeamGo = device.model === 'fbg1';
  const [framingPower, updateFramingPower] = useState(getFramingPower);
  const [isFraming, setIsFraming] = useState<boolean>(false);
  const [type, setType] = useState<TFramingType>(options[0]);
  const [loop, setLoop] = useState(false);
  // What a start reads: switching from one preview to another waits for the first to stop, and the
  // checkbox may be changed during that wait.
  const loopRef = useRef(false);
  const manager = useRef<FramingTaskManager | null>(null);
  const shortcutHandler = useRef<(() => void) | null>(null);

  const handleStart = useCallback(
    async (forceType = type) => {
      setType(forceType);

      const res = await manager.current?.startFraming(forceType, {
        loop: loopRef.current,
        lowPower: isBeamGo ? framingPower : 0,
      });

      if (!res) {
        setType(type);
      }
    },
    [type, isBeamGo, framingPower],
  );

  const handleStop = useCallback(async () => {
    await manager.current?.stopFraming();
  }, []);

  const renderIcon = useCallback(
    (parentType: TFramingType) => {
      if (isFraming && parentType === type) {
        return <Spin className={styles['icon-spin']} indicator={<LoadingOutlined spin />} />;
      }

      return renderFramingIcon(parentType, styles['icon-framing']);
    },
    [isFraming, type],
  );

  useEffect(() => {
    manager.current = new FramingTaskManager(device, 'framing.promark');
    manager.current.on('status-change', setIsFraming);

    return () => {
      manager.current?.destroy();
    };
  }, [device, manager, setIsFraming]);

  useEffect(() => {
    shortcutHandler.current = isFraming ? handleStop : handleStart;
  }, [isFraming, handleStop, handleStart]);

  useEffect(() => {
    if (startOnOpen) {
      handleStart();
    }

    return shortcuts.on(['F1'], () => shortcutHandler.current?.(), { isBlocking: true });
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  return (
    <DraggableModal
      footer={
        <div className={styles.footer}>
          <Button className={classNames(styles.button, styles['mr-8'])} onClick={onClose}>
            {lang.alert.cancel}
          </Button>
          <Button
            className={styles.button}
            icon={<icons.Play className={styles.icon} />}
            iconPosition="end"
            onClick={async () => {
              await handleStop();
              handleExportClick(lang)();
              onClose();
            }}
            type="primary"
          >
            {tFraming.start_task}
          </Button>
        </div>
      }
      maskClosable={false}
      onCancel={onClose}
      open
      title={tFraming.framing}
      width={options.length > 1 ? 480 : 360}
    >
      <div className={styles.container}>
        {isBeamGo && (
          <div className={styles['framing-power']}>
            <FramingPower
              block
              disabled={isFraming}
              onChange={(value) => {
                setFramingPower(value);
                updateFramingPower(value);
              }}
              value={framingPower}
            />
          </div>
        )}
        <Flex gap={16}>
          {options.map((option) => (
            <div className={styles.option} key={`framing-${option}`}>
              <Button
                className={styles['icon-text-button']}
                onClick={async () => {
                  if (isFraming) {
                    await handleStop();
                    await new Promise((resolve) => setTimeout(resolve, 500));
                  }

                  if (!isFraming || option !== type) {
                    handleStart(option);
                  }
                }}
              >
                <div className={styles['icon-text-container']}>
                  {renderIcon(option)}
                  <span className={styles.text}>{tFraming[framingOptions[option].title]}</span>
                </div>
              </Button>
              {/* under the button it belongs to: only the rotary frame repeats */}
              {option === FramingType.RotateFraming && (
                <Tooltip title={tFraming.rotation_frame_warning}>
                  <Checkbox
                    checked={loop}
                    className={styles['option-checkbox']}
                    onChange={(e) => {
                      // Takes effect on a rotary frame in progress too: on, it goes on to another round;
                      // off, the round in progress is the last one. It never starts a run by itself.
                      loopRef.current = e.target.checked;
                      setLoop(e.target.checked);
                      manager.current?.setLoop(e.target.checked);
                    }}
                  >
                    {tFraming.repeat}
                    <InfoCircleOutlined className={styles.hint} />
                  </Checkbox>
                </Tooltip>
              )}
            </div>
          ))}
        </Flex>
        <div className={styles.desc}>
          <div className={styles.content}>{tFraming[framingOptions[type].description]}</div>
          <Divider />
          <div className={styles.content}>{tFraming.start_task_description}</div>
        </div>
      </div>
    </DraggableModal>
  );
};

export default PromarkFramingModal;
