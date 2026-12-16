import React, { useEffect, useRef, useState } from 'react';

import { Alert, Button, Descriptions, Flex, Form, InputNumber, Modal, Select, Spin, Switch } from 'antd';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import checkDeviceStatus from '@core/helpers/check-device-status';
import { beamGoAction } from '@core/helpers/device/beamgo/api';
import type { BeamGoCalibration, BeamGoSafety, CalibrationWrite } from '@core/helpers/device/beamgo/api';
import { getBeamGoWatt, setBeamGoWatt } from '@core/helpers/device/beamgo/settings';
import deviceMaster from '@core/helpers/device-master';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './BeamGoSettings.module.scss';

const pairs = [
  ['scaleX', 'scaleY'],
  ['bucketX', 'bucketY'],
  ['paralleX', 'paralleY'],
  ['trapeX', 'trapeY'],
] as const;

interface Props {
  calibration?: boolean;
  device: IDeviceInfo;
  onClose: () => void;
}

const BeamGoSettings = ({ calibration = false, device, onClose }: Props): React.JSX.Element => {
  const lang = useI18n();
  const { beamgo: t, promark_settings: p } = lang;
  const [form] = Form.useForm<BeamGoCalibration & BeamGoSafety>();
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [backup, setBackup] = useState<CalibrationWrite>();
  // what the machine held when this dialog last read it
  const onMachine = useRef<Partial<BeamGoCalibration & BeamGoSafety>>({});
  const [info, setInfo] = useState(device);
  const [watt, setWatt] = useState<10 | 20>(() => getBeamGoWatt(device.serial));

  useEffect(() => {
    let disposed = false;
    const load = async () => {
      try {
        const result = await beamGoAction<BeamGoCalibration & BeamGoSafety>(
          device,
          calibration ? 'getCalibration' : 'getSafetySettings',
        );

        if (!result.success) throw new Error(result.error);

        const identity = await beamGoAction<IDeviceInfo>(device, 'getDeviceInfo');

        if (!identity.success) throw new Error(identity.error);

        if (disposed) return;

        form.setFieldsValue(result);
        onMachine.current = result;
        setInfo({ ...device, ...identity });
        setLoaded(true);
      } catch (cause) {
        if (!disposed) setError(String(cause));
      } finally {
        if (!disposed) setBusy(false);
      }
    };

    void load();

    return () => {
      disposed = true;
    };
  }, [device, calibration, form]);

  const save = async (restore = false) => {
    try {
      // Only what was edited here: another window may have changed the rest since this one loaded.
      const all: typeof onMachine.current = restore ? {} : await form.validateFields();
      const held = { ...onMachine.current };

      // a swap moves each pair on the machine as it did in the form: compare against that
      if (all.swapXY !== held.swapXY) pairs.forEach(([x, y]) => ([held[x], held[y]] = [held[y], held[x]]));

      const values = Object.fromEntries(
        Object.entries(all).filter(([name, value]) => value !== held[name as keyof typeof held]),
      );

      setBusy(true);
      setError('');

      const action = restore ? 'restoreCalibration' : calibration ? 'setCalibration' : 'setSafetySettings';
      const result = await beamGoAction<BeamGoSafety & CalibrationWrite>(
        device,
        action,
        restore ? { lens: backup?.backupLens, rawHex: backup?.backupHex } : values,
      );

      // Keep the first backup: it is the known pre-edit state.
      if (!restore && result.backupHex) setBackup((first) => first ?? result);

      if (!result.success) {
        // its answer may predate what it changed: show and compare against a fresh read
        const now = calibration ? await beamGoAction<BeamGoCalibration>(device, 'getCalibration') : undefined;

        if (now?.success) {
          form.setFieldsValue(now);
          onMachine.current = now;
        }

        throw new Error(calibration ? `${t.readback_error} (${result.error})` : result.error);
      }

      if (calibration) {
        // Stay open so the pre-edit backup can still be restored after a test cut.
        form.setFieldsValue(result.readback!);
        onMachine.current = result.readback!;
        MessageCaller.openMessage({ content: t.saved, level: MessageLevel.SUCCESS });
      } else {
        setBeamGoWatt(device.serial, watt);
        onClose();
      }
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const labels = [p.scale, p.bulge, p.skew, p.trapezoid];

  return (
    <Modal
      closable={!busy}
      footer={
        <Flex gap={8} justify="end">
          {backup?.backupHex && (
            <Button disabled={busy} onClick={() => save(true)}>
              {t.restore}
            </Button>
          )}
          <Button disabled={busy} onClick={onClose}>
            {lang.alert.close}
          </Button>
          <Button disabled={!loaded} loading={busy} onClick={() => save()} type="primary">
            {lang.alert.save}
          </Button>
        </Flex>
      }
      maskClosable={false}
      onCancel={onClose}
      open
      title={calibration ? t.calibration : t.settings}
    >
      <Spin spinning={busy}>
        <Flex gap={16} vertical>
          {error && <Alert message={error} showIcon type="error" />}
          {!calibration && (
            <Descriptions
              column={1}
              items={[
                { children: 'BeamGo', key: 'model', label: lang.device.model_name },
                { children: info.name, key: 'name', label: lang.topbar.menu.machine_info },
                { children: info.serial, key: 'serial', label: lang.device.serial_number },
                { children: info.version, key: 'version', label: lang.device.firmware_version },
              ]}
            />
          )}
          <Form
            disabled={busy || !loaded}
            form={form}
            layout="vertical"
            onValuesChange={(changed) => {
              if (changed.swapXY !== undefined) {
                const current = form.getFieldsValue();
                const next: Partial<BeamGoCalibration> = {};

                pairs.forEach(([x, y]) => {
                  next[x] = current[y];
                  next[y] = current[x];
                });
                form.setFieldsValue(next);
              }
            }}
          >
            {calibration ? (
              <>
                <Flex className={styles.switches} wrap>
                  {(['swapXY', 'reverseX', 'reverseY'] as const).map((key, index) => (
                    <Form.Item
                      className={styles['inline-item']}
                      key={key}
                      label={[t.swap_xy, t.reverse_x, t.reverse_y][index]}
                      layout="horizontal"
                      name={key}
                      valuePropName="checked"
                    >
                      <Switch size="small" />
                    </Form.Item>
                  ))}
                </Flex>
                <div className={styles.grid}>
                  <span />
                  <span className={styles.axis}>X</span>
                  <span className={styles.axis}>Y</span>
                  {pairs.map((pair, index) => (
                    <React.Fragment key={pair[0]}>
                      <span>{labels[index]}</span>
                      {pair.map((key, axis) => (
                        <Form.Item
                          key={key}
                          name={key}
                          rules={[{ max: index ? 1.5 : 1, min: index ? 0.5 : 0.1, required: true, type: 'number' }]}
                        >
                          <InputNumber
                            aria-label={`${labels[index]} ${axis ? 'Y' : 'X'}`}
                            max={index ? 1.5 : 1}
                            min={index ? 0.5 : 0.1}
                            precision={4}
                            step={0.0001}
                          />
                        </Form.Item>
                      ))}
                    </React.Fragment>
                  ))}
                </div>
              </>
            ) : (
              <>
                <Form.Item label={t.door_check} name="doorCheck" valuePropName="checked">
                  <Switch />
                </Form.Item>
                <Form.Item label={t.tilt_check} name="tiltCheck" valuePropName="checked">
                  <Switch />
                </Form.Item>
                <Form.Item label={t.watt}>
                  <Select
                    onChange={setWatt}
                    options={[
                      { label: '10 W', value: 10 },
                      { label: '20 W', value: 20 },
                    ]}
                    value={watt}
                  />
                </Form.Item>
              </>
            )}
          </Form>
        </Flex>
      </Spin>
    </Modal>
  );
};

export const showBeamGoSettings = async (device: IDeviceInfo, calibration = false): Promise<void> => {
  const result = await deviceMaster.select(device);

  if (!result.success || !(await checkDeviceStatus(device))) return;

  const id = 'beamgo-settings';

  if (!isIdExist(id)) {
    addDialogComponent(
      id,
      <BeamGoSettings calibration={calibration} device={device} onClose={() => popDialogById(id)} />,
    );
  }
};

export default BeamGoSettings;
