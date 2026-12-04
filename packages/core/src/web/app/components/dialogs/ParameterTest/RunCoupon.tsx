import React, { useEffect, useRef, useState } from 'react';

import { Button, Checkbox, InputNumber, Modal, Progress, Spin, Tag } from 'antd';
import classNames from 'classnames';

import { couponSpecFor, FOCUS_TOLERANCE_MM, MACHINE_PHOTO_EXPOSURES, NOZZLE_FOCUS_MM, PARAMETER_LABELS, SLOT_SIZE_MM, SURFACE_SPREAD_LIMIT_MM, TESTS } from './constants';
import { generateCouponTask } from './generateCoupon';
import styles from './index.module.scss';
import type { MachineSettings } from './machine';
import { machineApi as api } from './machine';
import { saveRecordFile } from './persistence';
import type { FocusAttempt, Placement } from './runFlow';
import { focusOnce, placeCoupon, prepare, runJob, survey } from './runFlow';
import { useParameterTestStore } from './store';
import type { FocusRecord, RunRecord, TestRecord } from './types';
import { planGridCoupon } from './utils/coupon';
import { describeError } from './utils/describeError';
import { nextFreeSlot, slotGrid, slotOrigin } from './utils/slots';

type Phase = 'after' | 'checklist' | 'focus-failed' | 'position' | 'running' | 'stopped' | 'surface-warn' | 'working';

const CHECKLIST = [
  '上蓋已打開（下一步用門蓋相機拍床面，上蓋關著拍不到）',
  '板子放在床面左上角附近，邊緣大致和床面平行（下一步再對齊）',
  '雷射光源與水冷已開啟',
  '床面上沒有會擋到龍門移動的東西；按下後龍門會歸零並移動，手請離開機器內',
];
const STEPS = [
  { name: '檢查清單', who: '你打勾' },
  { name: '確認位置', who: '你對齊板子、選格子' },
  { name: '對焦與量測', who: '工具自動，失敗可重試或換格' },
  { name: '執行', who: '工具監看並核對高度' },
  { name: '拍照', who: '機器相機＋手機一張' },
];
const PHASE_STEP: Record<Exclude<Phase, 'working'>, number> = {
  after: 4,
  checklist: 0,
  'focus-failed': 2,
  position: 1,
  running: 3,
  stopped: -1,
  'surface-warn': 2,
};
/** For the lid camera's photo the gantry waits this far below the board (kept inside the bed). */
const GANTRY_CLEARANCE_MM = 150;
const GANTRY_PARK_MAX_Y = 450;
/** How much of the bed is shown around the board. */
const VIEW_MARGIN_MM = { x: 40, y: 30 };
/** The lid camera's top-down image covers the whole bed. */
const BED_MM = { height: 520, width: 920 };
/** Pause between two frames of the lid camera's view, and how many may fail in a row before it gives up. */
const BED_FRAME_INTERVAL_MS = 1000;
const BED_FRAME_MISSES = 3;
/** A coupon starts at least this far inside the board, so the board may start this far before the head's reach. */
const BOARD_REACH_MARGIN_MM = 5;
/** The distance sensor sits 2.5 mm below the gantry line and reads 10 mm inside the board: no higher than this. */
const SENSOR_MIN_BOARD_Y_MM = -7.5;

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
  /** which step the machine is busy for while `phase` is 'working' */
  const [workStep, setWorkStep] = useState(1);
  const [checked, setChecked] = useState<boolean[]>(CHECKLIST.map(() => false));
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [stopReason, setStopReason] = useState('');
  const [attempts, setAttempts] = useState<FocusAttempt[]>([]);
  const [focus, setFocus] = useState<FocusRecord | null>(null);
  const [spread, setSpread] = useState<null | number>(null);
  const [bedPhoto, setBedPhoto] = useState<null | string>(null);
  const [bedError, setBedError] = useState('');
  const [bedRetry, setBedRetry] = useState(0);
  const [progress, setProgress] = useState(0);
  const [run, setRun] = useState<null | RunRecord>(null);
  const [couponId, setCouponId] = useState<string>();
  const [newBoard, setNewBoard] = useState<null | { heightMm: number; widthMm: number }>(null);
  const [chosenSlot, setChosenSlot] = useState<null | number>(null);
  const settings = useRef<MachineSettings | null>(null);
  const placement = useRef<null | Placement>(null);
  const inMotion = useRef(false);
  const { board } = record;
  const { cols } = slotGrid(board.widthMm, board.heightMm);
  // the tester's pick while it is still open, else the next free one
  const slot = board.slots.find((s) => s.n === chosenSlot && s.state !== 'used')?.n ?? nextFreeSlot(board);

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
  const failure = describeError;

  useEffect(
    () => () => {
      leaveMotion();
    },
    // only when the screen goes away
    // eslint-disable-next-line hooks/exhaustive-deps
    [],
  );

  /** Step 2 opens with the gantry moved out of the lid camera's view; the picture itself is the effect below. */
  const shootBed = async () => {
    setPhase('working');
    setWorkStep(1);
    setNotice('');

    try {
      if (!settings.current) {
        setMessage('確認機器狀態');
        settings.current = await prepare(api, record.head);
      }

      const entered = !inMotion.current;

      if (entered) {
        setMessage('歸零');
        await api.beginMotion();
        inMotion.current = true;
      }

      const { heightMm, origin } = activeRecord().board;

      setMessage('把龍門移到板子下方');
      await api.moveGantry({ x: 0, y: Math.min(GANTRY_PARK_MAX_Y, Math.max(0, origin.y) + heightMm + GANTRY_CLEARANCE_MM) });

      // aligning the board takes a while: the machine is not held in raw mode for it
      if (entered) await leaveMotion();
    } catch (error) {
      await stop(failure(error));

      return;
    }

    setPhase('position');
  };
  /**
   * While step 2 is open the lid camera's view of the bed is refreshed about once a second, so the board can
   * be nudged against the outline without asking for a new photo. Without the camera (no calibration, trouble
   * on the way) the step still works from the drawn outline and the coordinates.
   */
  useEffect(() => {
    if (phase !== 'position') return undefined;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wake: (() => void) | undefined;
    const pause = (ms: number) =>
      new Promise<void>((resolve) => {
        wake = resolve;
        timer = setTimeout(resolve, ms);
      });

    (async () => {
      try {
        await api.startBedCamera(record.material.thicknessMm);
        setBedError('');

        let misses = 0;

        while (!cancelled) {
          try {
            const { blob } = await api.bedFrame();

            misses = 0;

            if (cancelled) break;

            setBedPhoto((prev) => {
              if (prev) URL.revokeObjectURL(prev);

              return URL.createObjectURL(blob);
            });
          } catch (error) {
            misses += 1;

            if (misses >= BED_FRAME_MISSES) throw error;
          }

          await pause(BED_FRAME_INTERVAL_MS);
        }
      } catch (error) {
        console.error('Lid camera view stopped', error);

        if (!cancelled) setBedError(failure(error));
      } finally {
        // the loop closes the camera itself, after its last frame: never under a frame on its way
        await api.stopBedCamera();
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      wake?.();
    };
    // restarted by leaving and re-entering the step, or by the retry button
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [phase, bedRetry]);

  const start = async (focusRecord: FocusRecord, n: number) => {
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
      const coupon = store.startCoupon(testId, plan, { colKey: col.key, rowKey: row.key }, n);

      if (!coupon) throw new Error(`格位 ${n} 無法使用`);

      id = coupon.id;
      setCouponId(id);
      store.setFocus(id, focusRecord);
      await saveRecordFile(activeRecord(), `${id}.fc`, task);
      setMessage('上傳並執行');
      inMotion.current = false; // runJob leaves raw mode itself

      const result = await runJob(api, {
        moduleFocusMm: settings.current!.moduleFocusMm,
        onProgress: setProgress,
        task,
        zAtFocus: focusRecord.zAtFocus,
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
  /** The surface around the coupon; when it is flat enough (or the tester accepts it), the job starts. */
  const surveyAndRun = async (list: FocusAttempt[], n: number, acceptSpread = false) => {
    setMessage(`量測格位 ${n} 四角的距離`);

    const res = await survey(api, record.head, placement.current!, list);

    setFocus(res.focus);
    setSpread(res.spreadMm);

    if (!res.spreadOk && !acceptSpread) {
      setPhase('surface-warn');

      return;
    }

    await start(res.focus, n);
  };
  /** Step 3 on the chosen slot: one focus at its centre, then the corners, then the job. */
  const locate = async (previous: FocusAttempt[] = []) => {
    const n = slot;

    if (n === null || !settings.current) return;

    setPhase('working');
    setWorkStep(2);
    setNotice('');

    try {
      if (!inMotion.current) {
        setMessage('確認上蓋已關');

        if (await api.isLidOpen()) {
          setNotice('機器回報上蓋還開著。請關上蓋、開啟抽氣後再按一次。');
          setPhase('position');

          return;
        }

        setMessage('歸零');
        await api.beginMotion();
        inMotion.current = true;
      }

      placement.current = placeCoupon(activeRecord().board, n, plan, settings.current.toolheadShift);
      setMessage(`在格位 ${n} 的中心對焦`);

      const attempt = await focusOnce(api, placement.current);
      const list = [...previous, attempt];

      setAttempts(list);

      if (!attempt.ok) {
        setPhase('focus-failed');

        return;
      }

      await surveyAndRun(list, n);
    } catch (error) {
      await stop(failure(error));
    }
  };
  /** Back to step 2 to pick another slot; the machine stays as it is, so the next focus starts at once. */
  const pickAnother = () => {
    setAttempts([]);
    setFocus(null);
    setSpread(null);
    setNotice('');
    setPhase('position');
  };
  const guarded = (fn: () => Promise<void>) => async () => {
    setPhase('working');

    try {
      await fn();
    } catch (error) {
      await stop(failure(error));
    }
  };
  const onPhonePhoto = async (file: File | undefined) => {
    if (!file || !couponId) return;

    const ext = file.name.split('.').pop() || 'jpg';

    store.setPhonePhoto(couponId, await saveRecordFile(activeRecord(), `${couponId}-phone.${ext}`, file));
  };
  // step 2's picture: the bed around the board, in bed coordinates (mm)
  const view = {
    height: board.heightMm + 2 * VIEW_MARGIN_MM.y,
    width: board.widthMm + 2 * VIEW_MARGIN_MM.x,
    x: board.origin.x - VIEW_MARGIN_MM.x,
    y: board.origin.y - VIEW_MARGIN_MM.y,
  };
  const inView = (x: number, y: number, width: number, height: number): React.CSSProperties => ({
    height: `${(height / view.height) * 100}%`,
    left: `${((x - view.x) / view.width) * 100}%`,
    top: `${((y - view.y) / view.height) * 100}%`,
    width: `${(width / view.width) * 100}%`,
  });
  const shift = settings.current?.toolheadShift;
  const lastAttempt = attempts.at(-1);
  const step = phase === 'working' ? workStep : PHASE_STEP[phase];
  const phonePhoto = couponId ? activeRecord().coupons[couponId]?.photos.phone : null;
  const checks: Array<{ state: 'fail' | 'ok' | 'wait'; text: string; value: string }> = [
    { state: settings.current ? 'ok' : 'wait', text: '機器閒置、模組相符', value: settings.current ? '通過' : '' },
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
                <Button disabled={!checked.every(Boolean)} onClick={shootBed} type="primary">
                  拍攝床面，確認位置
                </Button>
              </div>
            </>
          )}
          {phase === 'working' && (
            <Spin tip={message}>
              <div className={styles.photo}>
                <div className={styles.empty}>機器動作中，請勿把手伸進機器或移動板子</div>
              </div>
            </Spin>
          )}
          {phase === 'position' && (
            <>
              <div className={styles['card-title']}>把板子對齊實線外框，再點選一個乾淨的格子</div>
              <div>
                實線＝板子應該在的位置；虛線＝可用的格子；填滿的藍色＝這張試片要打的格子（裡面的小框是試片本身）。畫面約每秒更新一次，可以邊看邊移動板子。
              </div>
              <div className={styles.bed} style={{ aspectRatio: `${view.width} / ${view.height}`, maxWidth: `calc(60vh * ${(view.width / view.height).toFixed(3)})` }}>
                {bedPhoto && <img alt="門蓋相機拍的床面" src={bedPhoto} style={inView(0, 0, BED_MM.width, BED_MM.height)} />}
                {bedError ? (
                  <div className={styles.empty}>相機畫面已停止：{bedError}。可以按「重新連接相機」，或依下方的床面座標放板子。</div>
                ) : (
                  !bedPhoto && <div className={styles.empty}>等待門蓋相機的畫面</div>
                )}
                <div className={styles.board} style={inView(board.origin.x, board.origin.y, board.widthMm, board.heightMm)} />
                {board.slots.map((s) => {
                  const local = slotOrigin(board, s.n);
                  const x = board.origin.x + local.x;
                  const y = board.origin.y + local.y;

                  return (
                    <button
                      aria-label={`格位 ${s.n}`}
                      aria-pressed={s.n === slot}
                      className={classNames(styles.cell, styles[s.state], { [styles.now]: s.n === slot })}
                      disabled={s.state === 'used'}
                      key={s.n}
                      onClick={() => setChosenSlot(s.n)}
                      style={inView(x, y, SLOT_SIZE_MM, SLOT_SIZE_MM)}
                      type="button"
                    >
                      {s.n}
                    </button>
                  );
                })}
                {slot !== null &&
                  (() => {
                    const local = slotOrigin(board, slot);

                    return (
                      <div
                        className={styles.coupon}
                        style={inView(
                          board.origin.x + local.x + (SLOT_SIZE_MM - plan.widthMm) / 2,
                          board.origin.y + local.y + (SLOT_SIZE_MM - plan.heightMm) / 2,
                          plan.widthMm,
                          plan.heightMm,
                        )}
                      />
                    );
                  })()}
              </div>
              <div className={styles.kv}>
                <span className={styles.k}>板子左上角</span>
                <span className={styles.inline}>
                  <InputNumber
                    addonBefore="X"
                    aria-label="板子左上角 X"
                    min={shift ? Math.ceil(shift.x - BOARD_REACH_MARGIN_MM) : 0}
                    onChange={(v) => v !== null && store.setBoardOrigin({ x: v, y: board.origin.y })}
                    step={1}
                    value={board.origin.x}
                  />
                  <InputNumber
                    addonBefore="Y"
                    aria-label="板子左上角 Y"
                    min={shift ? Math.ceil(Math.max(shift.y - BOARD_REACH_MARGIN_MM, SENSOR_MIN_BOARD_Y_MM)) : 0}
                    onChange={(v) => v !== null && store.setBoardOrigin({ x: board.origin.x, y: v })}
                    step={1}
                    value={board.origin.y}
                  />
                  <span>mm（床面座標）。板子不好移動時，也可以改這兩個數字讓外框對上板子。</span>
                </span>
              </div>
              {notice && <div className={classNames(styles.card, styles.warn)}>{notice}</div>}
              {slot === null ? (
                <div className={classNames(styles.card, styles.warn)}>這片板子沒有可用的格子了。請換一片板子，或點選一個標成不使用的格子。</div>
              ) : (
                <div>
                  選定格位 {slot}。確認板子已對齊、格子裡是乾淨的之後，<b>關上蓋、開啟抽氣</b>，再按開始。對焦通過後會直接開始打。
                </div>
              )}
              <div className={styles.buttons}>
                <Button disabled={slot === null} onClick={() => locate()} type="primary">
                  已對齊、格子乾淨，開始對焦與執行
                </Button>
                {bedError && <Button onClick={() => setBedRetry((n) => n + 1)}>重新連接相機</Button>}
                <Button disabled={slot === null} onClick={() => slot !== null && store.skipSlot(slot)}>
                  這一格不使用
                </Button>
                <Button onClick={() => setNewBoard({ heightMm: board.heightMm, widthMm: board.widthMm })}>換了新板子</Button>
                <Button onClick={() => stop('測試人員停止')}>停止並回報</Button>
              </div>
            </>
          )}
          {phase === 'focus-failed' && lastAttempt && (
            <div className={classNames(styles.card, styles.warn)}>
              <div className={styles['card-title']}>格位 {slot} 對焦失敗</div>
              <div>
                目標 {NOZZLE_FOCUS_MM} mm，實際 {lastAttempt.readingMm.toFixed(1)} mm（差 {(lastAttempt.readingMm - NOZZLE_FOCUS_MM).toFixed(1)} mm，容許 ±{FOCUS_TOLERANCE_MM}）。
              </div>
              <div className={styles.buttons}>
                <Button onClick={() => locate(attempts)} type="primary">
                  重試對焦
                </Button>
                <Button onClick={pickAnother}>換一個格子</Button>
                <Button onClick={() => stop(`對焦失敗：讀值 ${lastAttempt.readingMm.toFixed(1)} mm`)}>停止並回報</Button>
              </div>
            </div>
          )}
          {phase === 'surface-warn' && (
            <div className={classNames(styles.card, styles.warn)}>
              <div className={styles['card-title']}>格位 {slot} 的板面不夠平</div>
              <div>
                中心與四角的高低差 {spread?.toFixed(1)} mm，超過上限 {SURFACE_SPREAD_LIMIT_MM[record.head]} mm。可以換一格，或把板子墊平後重新對焦。
              </div>
              <div className={styles.buttons}>
                <Button onClick={pickAnother} type="primary">
                  換一個格子
                </Button>
                <Button onClick={() => locate()}>已墊平，重新對焦</Button>
                <Button onClick={guarded(() => surveyAndRun(attempts, slot!, true))}>仍要繼續（會記錄）</Button>
                <Button onClick={() => stop('板面高低差過大')}>停止並回報</Button>
              </div>
            </div>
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
              {board.slots.map((s) => (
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
          setChosenSlot(null);
          shootBed();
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
