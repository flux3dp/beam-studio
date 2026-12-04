import React, { useEffect, useState } from 'react';

import { Button, Checkbox, Input, InputNumber, Modal, Select } from 'antd';
import classNames from 'classnames';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import svgEditor from '@core/app/actions/beambox/svg-editor';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import changeWorkarea from '@core/app/svgedit/operations/changeWorkarea';
import BackButton from '@core/app/widgets/FullWindowPanel/BackButton';
import FullWindowPanel from '@core/app/widgets/FullWindowPanel/FullWindowPanel';
import Header from '@core/app/widgets/FullWindowPanel/Header';
import Sider from '@core/app/widgets/FullWindowPanel/Sider';
import checkDeviceStatus from '@core/helpers/check-device-status';
import deviceMaster from '@core/helpers/device-master';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export/utils/common';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './index.module.scss';
import { describeError } from './utils/describeError';
import Judge from './Judge';
import { machineApi } from './machine';
import Overview from './Overview';
import ParamSheet from './ParamSheet';
import { recordDir } from './persistence';
import RunCoupon from './RunCoupon';
import { useParameterTestStore } from './store';
import type { Head } from './types';
import { defaultBoardOrigin } from './utils/slots';
import { testsOf, testStatus } from './utils/status';

type View = { couponId: string; type: 'judge' } | { testId: string; type: 'run' } | { type: 'overview' } | { type: 'sheet' };

const DIALOG_ID = 'parameter-test';

interface Props {
  device: IDeviceInfo;
  onClose: () => void;
}

const ParameterTest = ({ device, onClose }: Props): React.JSX.Element => {
  const { activeId, addRecord, open, records, setActive } = useParameterTestStore();
  const [view, setView] = useState<View>({ type: 'overview' });
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ head: 'GALVO_CO2' as Head, heightMm: 200, name: '', thicknessMm: 3, widthMm: 300 });
  const [addError, setAddError] = useState('');
  const [inherit, setInherit] = useState(false);
  const storedDev = (useStorageStore((state) => state['galvo-dev-settings']) ?? {}) as Record<string, unknown>;
  const storedKeys = Object.keys(storedDev);
  const record = activeId ? records[activeId] : undefined;

  useEffect(() => {
    open({ model: device.model, name: device.name, uuid: device.uuid });
    // the head on the machine is the likely one to test; what the machine calls it is matched loosely
    deviceMaster
      .getDeviceDetailInfo()
      .then((info) => {
        if (String(info.head_type ?? '').toUpperCase().includes('MOPA')) setForm((f) => ({ ...f, head: 'GALVO_MOPA' }));
      })
      .catch((error) => console.warn('Failed to read the installed head', error));
    // once, for the machine the panel was opened for
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  const onAdd = async () => {
    setBusy(true);
    setAddError('');

    try {
      // where this head can reach decides where the board has to be put
      const { toolheadShift } = await machineApi.readSettings(form.head);

      addRecord(
        form.head,
        { name: form.name.trim(), thicknessMm: form.thicknessMm },
        { heightMm: form.heightMm, origin: defaultBoardOrigin(toolheadShift), widthMm: form.widthMm },
        inherit ? { ...storedDev } : {},
      );
      setAdding(false);
      setView({ type: 'overview' });
    } catch (error) {
      setAddError(describeError(error));
    } finally {
      setBusy(false);
    }
  };
  const locked = view.type === 'run';

  return (
    <FullWindowPanel
      mobileTitle="參數測試"
      onClose={onClose}
      renderContents={() => (
        <>
          <Sider className={styles.sider}>
            <BackButton onClose={onClose}>回到 Beam Studio</BackButton>
            <Header title={`參數測試｜${device.name}`} />
            <div className={styles.records}>
              {Object.values(records).map((r) => {
                const tests = testsOf(r).filter((t) => t.available && !t.optional);
                const done = tests.filter((t) => ['chosen', 'review', 'skipped'].includes(testStatus(r, t.id))).length;

                return (
                  <button
                    className={classNames(styles.record, { [styles.active]: r.id === activeId })}
                    disabled={locked}
                    key={r.id}
                    onClick={() => {
                      setActive(r.id);
                      setView({ type: 'overview' });
                    }}
                    type="button"
                  >
                    <div className={styles.name}>
                      {r.head === 'GALVO_CO2' ? 'CO₂ 振鏡' : 'MOPA 振鏡'} × {r.material.name} {r.material.thicknessMm} mm
                    </div>
                    <div className={styles.sub}>
                      已完成 {done}／{tests.length} 項
                    </div>
                  </button>
                );
              })}
              <Button disabled={locked} onClick={() => setAdding(true)} type="dashed">
                ＋ 新增記錄
              </Button>
            </div>
            <div className={styles.hint}>
              所有記錄都屬於這台機器。試片檔會暫時畫在編輯器的畫布上再匯出，匯出後自動移除，所以進入前畫布已被清空。
              {record && (
                <>
                  <br />
                  記錄存放位置：{recordDir(record)}
                </>
              )}
            </div>
          </Sider>
          <div className={styles.main}>
            {!record && <div className={styles.hint}>還沒有記錄。按「新增記錄」選擇振鏡頭與材料。</div>}
            {record && view.type === 'overview' && (
              <Overview
                onJudge={(couponId) => setView({ couponId, type: 'judge' })}
                onShowSheet={() => setView({ type: 'sheet' })}
                onStart={(testId) => setView({ testId, type: 'run' })}
                record={record}
              />
            )}
            {record && view.type === 'run' && (
              <RunCoupon
                key={view.testId}
                onDone={(couponId) => setView(couponId ? { couponId, type: 'judge' } : { type: 'overview' })}
                record={record}
                testId={view.testId}
              />
            )}
            {record && view.type === 'judge' && record.coupons[view.couponId] && (
              <Judge coupon={record.coupons[view.couponId]} key={view.couponId} onDone={() => setView({ type: 'overview' })} record={record} />
            )}
            {record && view.type === 'sheet' && (
              <ParamSheet
                onBack={() => setView({ type: 'overview' })}
                onOpenCoupon={(couponId) => setView({ couponId, type: 'judge' })}
                record={record}
              />
            )}
          </div>
          <Modal
            cancelText="取消"
            confirmLoading={busy}
            okButtonProps={{ disabled: !form.name.trim() }}
            okText="新增"
            onCancel={() => setAdding(false)}
            onOk={onAdd}
            open={adding}
            title="新增記錄"
          >
            <div className={styles.kv}>
              <label className={styles.k} htmlFor="pt-head">
                振鏡頭
              </label>
              <Select
                id="pt-head"
                onChange={(head) => setForm((f) => ({ ...f, head }))}
                options={[
                  { label: 'CO₂ 振鏡', value: 'GALVO_CO2' },
                  { label: 'MOPA 振鏡', value: 'GALVO_MOPA' },
                ]}
                value={form.head}
              />
              <label className={styles.k} htmlFor="pt-material">
                材料名稱
              </label>
              <Input id="pt-material" onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="例如：密集板" value={form.name} />
              <label className={styles.k} htmlFor="pt-thickness">
                厚度
              </label>
              <InputNumber addonAfter="mm" id="pt-thickness" min={0} onChange={(v) => setForm((f) => ({ ...f, thicknessMm: v ?? 0 }))} value={form.thicknessMm} />
              <label className={styles.k} htmlFor="pt-width">
                板子寬
              </label>
              <InputNumber addonAfter="mm" id="pt-width" min={70} onChange={(v) => setForm((f) => ({ ...f, widthMm: v ?? 0 }))} value={form.widthMm} />
              <label className={styles.k} htmlFor="pt-height">
                板子高
              </label>
              <InputNumber addonAfter="mm" id="pt-height" min={70} onChange={(v) => setForm((f) => ({ ...f, heightMm: v ?? 0 }))} value={form.heightMm} />
            </div>
            <Checkbox checked={inherit && storedKeys.length > 0} disabled={!storedKeys.length} onChange={(e) => setInherit(e.target.checked)}>
              沿用這台電腦的開發設定（{storedKeys.length ? `${storedKeys.length} 項` : '目前沒有填任何值'}）
            </Checkbox>
            {storedKeys.length > 0 && (
              <div className={styles.hint}>
                {storedKeys.map((key) => `${key} = ${JSON.stringify(storedDev[key])}`).join('；')}
              </div>
            )}
            <div className={styles.hint}>
              不沿用時，試片只用測試預設（色階 linear、密度 0～1、起點補償與結尾處理關閉）和匯出程式自己的預設值。沿用的值在新增當下複製進記錄，之後改開發設定不會影響這份記錄。
            </div>
            {addError && <div className={classNames(styles.card, styles.stop)}>{addError}</div>}
          </Modal>
        </>
      )}
    />
  );
};

/**
 * Opens the parameter test for a machine. Coupons are drawn on the editor canvas and exported from it, so the
 * canvas is emptied first (after offering to save) and switched to the machine's work area.
 */
export const showParameterTest = async (device: IDeviceInfo): Promise<void> => {
  if (isIdExist(DIALOG_ID)) return;

  const res = await deviceMaster.select(device);

  if (!res.success) return;

  if (!(await checkDeviceStatus(device))) return;

  if (!(await toggleUnsavedChangedDialog())) return;

  await svgEditor.clearScene();
  changeWorkarea(device.model);
  // the Mopa head is an optional purchase the document has to be told about before a Mopa layer exports
  useDocumentStore.getState().set('enable-galvo-mopa', true);

  addDialogComponent(DIALOG_ID, <ParameterTest device={device} onClose={() => popDialogById(DIALOG_ID)} />);
};

export default ParameterTest;
