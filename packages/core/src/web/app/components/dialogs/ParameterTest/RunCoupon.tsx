import React, { useEffect, useRef, useState } from 'react';

import { Button, Checkbox, InputNumber, Modal, Progress, Spin, Tag } from 'antd';
import classNames from 'classnames';

import { couponSpecFor, FOCUS_TOLERANCE_MM, MACHINE_PHOTO_EXPOSURES, NOZZLE_FOCUS_MM, PARAMETER_LABELS, SLOT_SIZE_MM, SURFACE_SPREAD_LIMIT_MM, TESTS } from './constants';
import { generateCouponTask } from './generateCoupon';
import styles from './index.module.scss';
import type { MachinePhoto, MachineSettings } from './machine';
import { machineApi as api } from './machine';
import { saveRecordFile } from './persistence';
import type { FocusAttempt, Placement } from './runFlow';
import { focusOnce, placeCoupon, prepare, runJob, survey } from './runFlow';
import { useParameterTestStore } from './store';
import type { FocusRecord, RunRecord, TestRecord } from './types';
import { planGridCoupon } from './utils/coupon';
import { nextFreeSlot, slotGrid } from './utils/slots';

type Phase = 'after' | 'board-full' | 'checklist' | 'confirm' | 'focus-failed' | 'running' | 'stopped' | 'surface-warn' | 'working';

const CHECKLIST = [
  '板子的左上角放在上方顯示的床面座標，邊緣和床面平行',
  '雷射光源與水冷已開啟',
  '抽氣已開啟，上蓋已關',
  '板面上沒有會擋到雷射頭移動的東西',
];
const STEPS = [
  { name: '檢查清單', who: '你打勾' },
  { name: '對焦與定位', who: '工具自動，失敗可重試' },
  { name: '確認位置', who: '你回答一題' },
  { name: '執行', who: '工具監看並核對高度' },
  { name: '拍照', who: '機器相機＋手機一張' },
];
const PHASE_STEP: Record<Phase, number> = {
  after: 4,
  'board-full': 1,
  checklist: 0,
  confirm: 2,
  'focus-failed': 1,
  running: 3,
  stopped: -1,
  'surface-warn': 1,
  working: 1,
};
/** The head camera's top-down image covers this much of the bed. */
const PHOTO_MM = { height: 145, width: 180 };

const activeRecord = (): TestRecord => {
  const { activeId, records } = useParameterTestStore.getState();

  return records[activeId!];
};

interface Props {
  onDone: (couponId?: string) => void;
  record: TestRecord;
  testId: string;
}

const RunCoupon = ({ onDone, record, testId }: Props): React.JSX.Element => {
  const store = useParameterTestStore();
  const test = TESTS.find((t) => t.id === testId)!;
  // fixed when the screen opens: judging another coupon meanwhile must not move this one's grid
  const { cellKind, col, fixed, row } = useRef(couponSpecFor(record, testId).spec!).current;
  const plan = useRef(planGridCoupon(col, row)).current;
  const [phase, setPhase] = useState<Phase>('checklist');
  const [checked, setChecked] = useState<boolean[]>(CHECKLIST.map(() => false));
  const [message, setMessage] = useState('');
  const [stopReason, setStopReason] = useState('');
  const [attempts, setAttempts] = useState<FocusAttempt[]>([]);
  const [focus, setFocus] = useState<FocusRecord | null>(null);
  const [spread, setSpread] = useState<null | number>(null);
  const [before, setBefore] = useState<(MachinePhoto & { url: string }) | null>(null);
  const [progress, setProgress] = useState(0);
  const [run, setRun] = useState<null | RunRecord>(null);
  const [couponId, setCouponId] = useState<string>();
  const [newBoard, setNewBoard] = useState<null | { heightMm: number; widthMm: number }>(null);
  const settings = useRef<MachineSettings | null>(null);
  const placement = useRef<null | Placement>(null);
  const inMotion = useRef(false);
  const slot = nextFreeSlot(record.board);
  const { cols } = slotGrid(record.board.widthMm, record.board.heightMm);

  const leaveMotion = async () => {
    if (!inMotion.current) return;

    inMotion.current = false;
    await api.endMotion().catch((error) => console.error('Failed to leave raw mode', error));
  };
  /** Any failure ends the coupon: nothing is retried, the machine is left alone, the reason is shown. */
  const stop = async (reason: string, id = couponId) => {
    await leaveMotion();

    if (id) store.invalidateCoupon(id, reason);

    setStopReason(reason);
    setPhase('stopped');
  };
  const failure = (error: unknown): string => (error instanceof Error ? error.message : String(error));

  useEffect(
    () => () => {
      leaveMotion();
    },
    // only when the screen goes away
    // eslint-disable-next-line hooks/exhaustive-deps
    [],
  );

  const takeBefore = async () => {
    setMessage('拍攝這個格位的照片');

    const photo = await api.photograph(placement.current!.center, MACHINE_PHOTO_EXPOSURES[0]);

    setBefore((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);

      return { ...photo, url: URL.createObjectURL(photo.blob) };
    });
    setPhase('confirm');
  };
  const surveyAndShoot = async (list: FocusAttempt[], acceptSpread = false) => {
    setMessage('量測格位四角的距離');

    const res = await survey(api, record.head, placement.current!, list);

    setFocus(res.focus);
    setSpread(res.spreadMm);

    if (!res.spreadOk && !acceptSpread) {
      setPhase('surface-warn');

      return;
    }

    await takeBefore();
  };
  /** Step 2 from wherever it stands: machine check and homing once, then one focus on the next free slot. */
  const locate = async (previous: FocusAttempt[] = []) => {
    setPhase('working');

    try {
      if (!settings.current) {
        setMessage('確認機器狀態並歸零');
        settings.current = await prepare(api, record.head);
        inMotion.current = true;
      }

      const board = activeRecord().board;
      const n = nextFreeSlot(board);

      if (n === null) {
        await leaveMotion();
        settings.current = null;
        setPhase('board-full');

        return;
      }

      placement.current = placeCoupon(board, n, plan, settings.current.toolheadShift);
      setMessage(`在格位 ${n} 的中心對焦`);

      const attempt = await focusOnce(api, placement.current);
      const list = [...previous, attempt];

      setAttempts(list);

      if (!attempt.ok) {
        setPhase('focus-failed');

        return;
      }

      await surveyAndShoot(list);
    } catch (error) {
      await stop(failure(error));
    }
  };
  const guarded = (fn: () => Promise<void>) => async () => {
    setPhase('working');

    try {
      await fn();
    } catch (error) {
      await stop(failure(error));
    }
  };
  const start = async () => {
    let id: string | undefined;

    setPhase('running');
    setProgress(0);

    try {
      setMessage('產生試片檔');

      const { task } = await generateCouponTask({
        cellKind,
        fixed,
        fileOrigin: placement.current!.fileOrigin,
        head: record.head,
        plan,
        title: testId,
      });
      const coupon = store.startCoupon(testId, plan, { colKey: col.key, rowKey: row.key });

      if (!coupon || !focus) throw new Error('沒有可用的格位');

      id = coupon.id;
      setCouponId(id);
      store.setFocus(id, focus);
      await saveRecordFile(activeRecord(), `${id}.fc`, task);
      setMessage('上傳並執行');
      inMotion.current = false; // runJob leaves raw mode itself

      const result = await runJob(api, {
        moduleFocusMm: settings.current!.moduleFocusMm,
        onProgress: setProgress,
        task,
        zAtFocus: focus.zAtFocus,
      });

      setRun(result);
      store.setRun(id, result);

      if (result.state === 'aborted') {
        await stop(result.abortReason || '工作沒有完成', id);

        return;
      }

      setMessage('拍攝結果');
      await api.beginMotion();
      inMotion.current = true;

      for (const exposure of MACHINE_PHOTO_EXPOSURES) {
        const photo = await api.photograph(placement.current!.center, exposure);

        store.addMachinePhoto(id, exposure, await saveRecordFile(activeRecord(), `${id}-machine-${exposure}.jpg`, photo.blob));
      }

      await leaveMotion();
      setPhase('after');
    } catch (error) {
      await stop(failure(error), id);
    }
  };
  const onPhonePhoto = async (file: File | undefined) => {
    if (!file || !couponId) return;

    const ext = file.name.split('.').pop() || 'jpg';

    store.setPhonePhoto(couponId, await saveRecordFile(activeRecord(), `${couponId}-phone.${ext}`, file));
  };
  const frame = (origin: { x: number; y: number }, width: number, height: number): React.CSSProperties =>
    before
      ? {
          height: `${(height / PHOTO_MM.height) * 100}%`,
          left: `${((origin.x - before.origin.x) / PHOTO_MM.width) * 100}%`,
          top: `${((origin.y - before.origin.y) / PHOTO_MM.height) * 100}%`,
          width: `${(width / PHOTO_MM.width) * 100}%`,
        }
      : {};
  const lastAttempt = attempts.at(-1);
  const step = PHASE_STEP[phase];
  const phonePhoto = couponId ? activeRecord().coupons[couponId]?.photos.phone : null;
  const checks: Array<{ state: 'fail' | 'ok' | 'wait'; text: string; value: string }> = [
    { state: settings.current ? 'ok' : 'wait', text: '機器閒置、模組相符、已歸零', value: settings.current ? '通過' : '' },
    {
      state: lastAttempt ? (lastAttempt.ok ? 'ok' : 'fail') : 'wait',
      text: `格位中心對焦（目標 ${NOZZLE_FOCUS_MM}，容許 ±${FOCUS_TOLERANCE_MM}）`,
      value: lastAttempt ? `${lastAttempt.readingMm.toFixed(1)} mm${attempts.length > 1 ? `，第 ${attempts.length} 次` : ''}` : '',
    },
    {
      state: spread === null ? 'wait' : spread <= SURFACE_SPREAD_LIMIT_MM[record.head] ? 'ok' : 'fail',
      text: `格位四角的距離（高低差上限 ${SURFACE_SPREAD_LIMIT_MM[record.head]}）`,
      value: focus ? `${focus.cornersMm.map((v) => v.toFixed(1)).join('、')}；差 ${spread?.toFixed(1)} mm` : '',
    },
    {
      state: run ? (run.state === 'done' ? 'ok' : 'fail') : 'wait',
      text: `工作時的平台高度（應下降 ${settings.current ? (settings.current.moduleFocusMm - NOZZLE_FOCUS_MM).toFixed(1) : '?'} mm）`,
      value: run?.zAtWork !== undefined && focus ? `實際下降 ${(focus.zAtFocus - run.zAtWork).toFixed(2)} mm` : '',
    },
  ];

  return (
    <>
      <div className={styles['title-row']}>
        <div className={styles.title}>
          {test.id}　{test.name}
        </div>
        <Button disabled={['running', 'working'].includes(phase)} onClick={() => onDone()}>
          回到總覽
        </Button>
      </div>
      <div className={styles.steps}>
        {STEPS.map((s, i) => (
          <div className={classNames(styles.step, { [styles.done]: step > i, [styles.now]: step === i })} key={s.name}>
            <div className={styles.n}>{i + 1}</div>
            <div className={styles.name}>{s.name}</div>
            <div className={styles.who}>{s.who}</div>
          </div>
        ))}
      </div>
      <div className={styles.columns}>
        <div className={classNames(styles.wide, styles.card)}>
          {phase === 'checklist' && (
            <>
              <div className={styles['card-title']}>開始前請確認</div>
              <div>
                板子左上角的位置：床面座標 X {record.board.origin.x}、Y {record.board.origin.y} mm（這顆振鏡頭打得到的範圍從這裡開始）。
              </div>
              {CHECKLIST.map((text, i) => (
                <Checkbox
                  checked={checked[i]}
                  key={text}
                  onChange={(e) => setChecked((prev) => prev.map((v, j) => (j === i ? e.target.checked : v)))}
                >
                  {text}
                </Checkbox>
              ))}
              <div className={styles.buttons}>
                <Button disabled={!checked.every(Boolean)} onClick={() => locate()} type="primary">
                  開始對焦與定位
                </Button>
              </div>
            </>
          )}
          {phase === 'working' && (
            <Spin tip={message}>
              <div className={styles.photo}>
                <div className={styles.empty}>機器動作中，請勿開蓋或移動板子</div>
              </div>
            </Spin>
          )}
          {phase === 'focus-failed' && lastAttempt && (
            <div className={classNames(styles.card, styles.warn)}>
              <div className={styles['card-title']}>對焦失敗</div>
              <div>
                目標 {NOZZLE_FOCUS_MM} mm，實際 {lastAttempt.readingMm.toFixed(1)} mm（差 {(lastAttempt.readingMm - NOZZLE_FOCUS_MM).toFixed(1)} mm，容許 ±{FOCUS_TOLERANCE_MM}）。
              </div>
              <div className={styles.buttons}>
                <Button onClick={() => locate(attempts)} type="primary">
                  重試對焦
                </Button>
                <Button onClick={() => stop(`對焦失敗：讀值 ${lastAttempt.readingMm.toFixed(1)} mm`)}>停止並回報</Button>
              </div>
            </div>
          )}
          {phase === 'surface-warn' && (
            <div className={classNames(styles.card, styles.warn)}>
              <div className={styles['card-title']}>這個格位的板面不夠平</div>
              <div>
                中心與四角的高低差 {spread?.toFixed(1)} mm，超過上限 {SURFACE_SPREAD_LIMIT_MM[record.head]} mm。可以換一格，或把板子墊平後重新對焦。
              </div>
              <div className={styles.buttons}>
                <Button
                  onClick={() => {
                    store.skipCurrentSlot();
                    locate();
                  }}
                  type="primary"
                >
                  跳過這一格
                </Button>
                <Button onClick={() => locate()}>已墊平，重新對焦</Button>
                <Button onClick={guarded(() => surveyAndShoot(attempts, true))}>仍要繼續（會記錄）</Button>
                <Button onClick={() => stop('板面高低差過大')}>停止並回報</Button>
              </div>
            </div>
          )}
          {phase === 'confirm' && placement.current && (
            <>
              <div className={styles['card-title']}>藍框是這張試片要打的位置。框裡是乾淨的嗎？</div>
              <div className={styles.photo}>
                {before && <img alt="這個格位的機器相機照片" src={before.url} />}
                <div className={classNames(styles.frame, styles.slot)} style={frame(placement.current.slotNozzleOrigin, SLOT_SIZE_MM, SLOT_SIZE_MM)} />
                <div className={styles.frame} style={frame(placement.current.nozzleOrigin, plan.widthMm, plan.heightMm)} />
              </div>
              <div className={styles.buttons}>
                <Button onClick={start} type="primary">
                  框裡是乾淨的，上傳並開始
                </Button>
                <Button
                  onClick={() => {
                    store.skipCurrentSlot();
                    locate();
                  }}
                >
                  跳過這一格
                </Button>
                <Button onClick={() => setNewBoard({ heightMm: record.board.heightMm, widthMm: record.board.widthMm })}>換了新板子</Button>
                <Button onClick={() => stop('測試人員停止')}>停止並回報</Button>
              </div>
            </>
          )}
          {phase === 'running' && (
            <>
              <div className={styles['card-title']}>{message}</div>
              <Progress percent={Math.round(progress * 100)} />
              <div>工作進行中。請勿開蓋；異常時工具會自動中止。</div>
            </>
          )}
          {phase === 'after' && (
            <>
              <div className={styles['card-title']}>試片完成。請用手機拍一張照片並上傳</div>
              <div>從正上方拍，整張試片入鏡，避開反光。機器相機的兩張照片已自動存檔。</div>
              <input accept="image/*" aria-label="手機照片" onChange={(e) => onPhonePhoto(e.target.files?.[0])} type="file" />
              {phonePhoto && <Tag color="green">已上傳 {phonePhoto}</Tag>}
              <div className={styles.buttons}>
                <Button onClick={() => onDone(couponId)} type="primary">
                  前往判讀
                </Button>
                <Button onClick={() => onDone()}>稍後判讀，回到總覽</Button>
              </div>
            </>
          )}
          {phase === 'board-full' && (
            <>
              <div className={styles['card-title']}>這片板子的格位用完了</div>
              <div>請換一片板子，放在同樣的位置。</div>
              <div className={styles.buttons}>
                <Button onClick={() => setNewBoard({ heightMm: record.board.heightMm, widthMm: record.board.widthMm })} type="primary">
                  換了新板子
                </Button>
              </div>
            </>
          )}
          {phase === 'stopped' && (
            <div className={classNames(styles.card, styles.stop)}>
              <div className={styles['card-title']}>已停止，這張試片不進入判讀</div>
              <div>{stopReason}</div>
              <div>請拍下機器和板子的狀況，通知負責人。不要自行重試或調整機器。</div>
              <div className={styles.buttons}>
                <Button onClick={() => onDone()}>回到總覽</Button>
              </div>
            </div>
          )}
        </div>
        <div className={styles.narrow}>
          <div className={styles.card}>
            <div className={styles['card-title']}>這張試片（工具產生，不用填）</div>
            <div className={styles.kv}>
              <span className={styles.k}>橫軸</span>
              <span>
                {col.label} {col.values.join('、')} {col.unit}
              </span>
              <span className={styles.k}>縱軸</span>
              <span>
                {row.label} {row.values.join('、')} {row.unit}
              </span>
              {fixed && (
                <>
                  <span className={styles.k}>固定</span>
                  <span>
                    {Object.entries(fixed)
                      .map(([key, v]) => `${PARAMETER_LABELS[key]?.label ?? key} ${v} ${PARAMETER_LABELS[key]?.unit ?? ''}`)
                      .join('、')}
                  </span>
                </>
              )}
              <span className={styles.k}>大小</span>
              <span>
                {plan.widthMm} × {plan.heightMm} mm；左上角的小方塊是暖機用，不判讀
              </span>
              <span className={styles.k}>格位</span>
              <span>{slot ?? '（已滿）'}</span>
            </div>
            <div className={styles.slots} style={{ gridTemplateColumns: `repeat(${Math.max(cols, 1)}, 36px)` }}>
              {record.board.slots.map((s) => (
                <div className={classNames(styles.slot, styles[s.state], { [styles.now]: s.n === slot })} key={s.n}>
                  {s.n}
                </div>
              ))}
            </div>
          </div>
          <div className={styles.card}>
            <div className={styles['card-title']}>自動檢查（都會記錄）</div>
            <div className={styles.checks}>
              {checks.map((c) => (
                <div className={styles.check} key={c.text}>
                  <Tag color={{ fail: 'red', ok: 'green', wait: 'default' }[c.state]}>{{ fail: '不符', ok: '通過', wait: '稍後' }[c.state]}</Tag>
                  <span className={styles.text}>{c.text}</span>
                  <span className={styles.value}>{c.value}</span>
                </div>
              ))}
            </div>
          </div>
          <div className={classNames(styles.card, styles.stop)}>
            <div className={styles['card-title']}>一律停止並回報的情況</div>
            <div>工作時平台高度不符、不出光、上傳或連線失敗、機器回報錯誤或暫停。停止後請拍照並通知負責人。</div>
          </div>
        </div>
      </div>
      <Modal
        cancelText="取消"
        okText="確定"
        onCancel={() => setNewBoard(null)}
        onOk={() => {
          store.replaceBoard(newBoard!.widthMm, newBoard!.heightMm);
          setNewBoard(null);
          locate();
        }}
        open={Boolean(newBoard)}
        title="新板子的大小"
      >
        <div className={styles.kv}>
          <label className={styles.k} htmlFor="board-width">
            寬
          </label>
          <InputNumber addonAfter="mm" id="board-width" min={70} onChange={(v) => setNewBoard((b) => ({ ...b!, widthMm: v ?? 0 }))} value={newBoard?.widthMm} />
          <label className={styles.k} htmlFor="board-height">
            高
          </label>
          <InputNumber addonAfter="mm" id="board-height" min={70} onChange={(v) => setNewBoard((b) => ({ ...b!, heightMm: v ?? 0 }))} value={newBoard?.heightMm} />
        </div>
      </Modal>
    </>
  );
};

export default RunCoupon;
