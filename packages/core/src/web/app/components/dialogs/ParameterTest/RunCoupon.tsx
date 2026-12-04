import React, { useEffect, useMemo, useRef, useState } from 'react';

import { Button, Checkbox, Input, InputNumber, Modal, Progress, Radio, Spin, Tag } from 'antd';
import classNames from 'classnames';

import type { GalvoDevOverrides } from '@core/app/constants/galvo-dev-settings';
import { galvoDevDefaults, getActiveGalvoDevOverrides } from '@core/app/constants/galvo-dev-settings';
import { getStorage } from '@core/app/stores/storageStore';

import { couponSpecFor, FOCUS_TOLERANCE_MM, MACHINE_PHOTO_EXPOSURES, NOZZLE_FOCUS_MM, PARAMETER_LABELS, SLOT_SIZE_MM, SURFACE_SPREAD_LIMIT_MM, TESTS, SENSOR_OFFSET_MM, tileForField } from './constants';
import { couponDevSettings } from './exportPresets';
import { generateCouponTask } from './generateCoupon';
import styles from './index.module.scss';
import type { MachineSettings } from './machine';
import { machineApi as api } from './machine';
import { readRecordFile, saveRecordFile } from './persistence';
import type { FocusAttempt, Placement } from './runFlow';
import { focusOnce, placeCoupon, prepare, runJob, survey } from './runFlow';
import { useParameterTestStore } from './store';
import type { FocusRecord, RunRecord, TestRecord } from './types';
import { engraveOrder, maxAxisValues, parseAxisValues, planGridCoupon, rowOf } from './utils/coupon';
import { describeError } from './utils/describeError';
import { readTaskBounds, taskIsInPlace } from './utils/taskBounds';
import { slotGrid, slotOrigin, slotsCovered, unreachableSlots } from './utils/slots';

type Phase = 'after' | 'checklist' | 'focus-failed' | 'photo-failed' | 'position' | 'running' | 'stopped' | 'surface-warn' | 'working';

/** The first item is only needed for the lid camera: reusing the last view of the bed does not ask for it. */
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
  'photo-failed': 4,
  position: 1,
  running: 3,
  stopped: -1,
  'surface-warn': 2,
};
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

/** The last view of the bed per record and board, for as long as the app runs: a board that was not moved need not be shot again. */
const bedViews = new Map<string, Blob>();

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
  const base = useRef(couponSpecFor(record, testId).spec!).current;
  const { cellHeightMm, cellKind, fixed, gapMm, rowPerJob } = base;
  /** the head's field lens, once the machine's settings have been read */
  const [fieldMm, setFieldMm] = useState<null | number>(null);
  const tileMm = tileForField(fieldMm ?? 110);
  // a 'frames' coupon is two tiles each way, whatever the lens makes a tile
  const cellMm = cellKind === 'frames' ? 2 * tileMm : base.cellMm;
  const maxValues = maxAxisValues(gapMm, cellMm);
  const maxRows = maxAxisValues(gapMm, cellHeightMm ?? cellMm);
  // one way shows which side of a bar an effect is on; alternately is how pictures are engraved
  const [direction, setDirection] = useState<'both' | 'lr' | 'rl'>('lr');
  const [picture, setPicture] = useState<null | string>(null);
  // the test's last coupon is where the next one starts from: its values and the cells it left out
  const last = useRef(
    (record.tests[testId]?.coupons ?? [])
      .map((id) => record.coupons[id])
      .findLast((c) => c && c.colKey === base.col.key && c.rowKey === base.row.key),
  ).current;
  const lastValues = (key: string, fallback: number[]): number[] =>
    last ? [...new Set(last.cells.map((c) => c.values[key]))].sort((a, b) => a - b) : fallback;
  const [colText, setColText] = useState(() => parseAxisValues(lastValues(base.col.key, base.col.values).join(','), maxValues, base.col.key).join(', '));
  const [rowText, setRowText] = useState(() => parseAxisValues(lastValues(base.row.key, base.row.values).join(','), maxRows, base.row.key).join(', '));
  const [skippedCells, setSkippedCells] = useState<string[]>(() => last?.cells.filter((c) => c.skipped).map((c) => c.id) ?? []);
  const col = useMemo(() => ({ ...base.col, values: parseAxisValues(colText, maxValues, base.col.key) }), [base, colText, maxValues]);
  const row = useMemo(() => ({ ...base.row, values: parseAxisValues(rowText, maxRows, base.row.key) }), [base, rowText, maxRows]);
  const plan = useMemo(() => planGridCoupon(col, row, skippedCells, gapMm, cellMm, cellHeightMm), [col, row, skippedCells, gapMm, cellMm, cellHeightMm]);
  const order = useMemo(() => engraveOrder(plan.cells), [plan]);
  const ready = order.length > 0 && (cellKind !== 'picture' || Boolean(picture));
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
  /** showing the last view of the bed instead of the camera's */
  const [frozen, setFrozen] = useState(false);
  const [progress, setProgress] = useState(0);
  const [run, setRun] = useState<null | RunRecord>(null);
  const [couponId, setCouponId] = useState<string>();
  const [newBoard, setNewBoard] = useState<null | { heightMm: number; widthMm: number }>(null);
  const [chosenSlot, setChosenSlot] = useState<null | number>(null);
  const settings = useRef<MachineSettings | null>(null);
  const placement = useRef<null | Placement>(null);
  const inMotion = useRef(false);
  const { board } = record;
  const bedKey = `${record.id}#${board.index}`;
  const editable = phase === 'checklist' || phase === 'position';
  const { cols } = slotGrid(board.widthMm, board.heightMm);
  // the tester's pick while it is still open, else the next free one
  /** how far the gantry may go, once the machine's settings have been read */
  const [travel, setTravel] = useState<null | { x: number; y: number }>(null);
  // slots the distance sensor cannot be brought over (it sits 75 mm left of the nozzle): never offered
  const blocked = useMemo(() => unreachableSlots(board, travel, SENSOR_OFFSET_MM), [board, travel]);
  // a coupon larger than a slot takes a square of them, from the chosen one at its top left
  const span = Math.max(1, Math.ceil(Math.max(plan.widthMm, plan.heightMm) / SLOT_SIZE_MM));
  /** the slots a coupon starting in slot `n` would take, when all of them can be had */
  const fits = (n: number, allowSkipped: boolean): null | number[] => {
    const covered = slotsCovered(board, n, span);
    const ok = (state: string) => state === 'free' || (allowSkipped && state === 'skipped');

    return covered?.every((c) => !blocked.includes(c) && ok(board.slots.find((s) => s.n === c)?.state ?? 'used')) ? covered : null;
  };
  const slot =
    (chosenSlot !== null && fits(chosenSlot, true) ? chosenSlot : null) ?? board.slots.find((s) => fits(s.n, false))?.n ?? null;
  const taken = slot === null ? [] : (slotsCovered(board, slot, span) ?? []);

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
  /** the file a saved view of this board is kept in, beside the record */
  const bedFile = `bed-b${board.index}.jpg`;
  /** the camera's latest frame: what "save the view" keeps */
  const lastFrame = useRef<Blob | null>(null);
  const [savedView, setSavedView] = useState(() => {
    // from this session, or from the record's folder (a view saved before the app was restarted)
    if (!bedViews.has(bedKey)) {
      const blob = readRecordFile(record, bedFile);

      if (blob) bedViews.set(bedKey, blob);
    }

    return bedViews.has(bedKey);
  });
  const [viewSaved, setViewSaved] = useState('');
  /**
   * Keeps the frame on screen as this board's view, for "the board was not moved" on later coupons. Saved on
   * request, not from the stream: the stream's last frame is usually one of the closed lid.
   */
  const saveBedView = async () => {
    const blob = lastFrame.current;

    if (!blob) return;

    bedViews.set(bedKey, blob);
    setSavedView(true);

    try {
      await saveRecordFile(activeRecord(), bedFile, blob);
      setViewSaved('已保存');
    } catch (error) {
      setViewSaved(`只保存到這次開啟期間（寫檔失敗：${failure(error)}）`);
    }
  };

  useEffect(
    () => () => {
      leaveMotion();
    },
    // only when the screen goes away
    // eslint-disable-next-line hooks/exhaustive-deps
    [],
  );

  /** Step 2 opens with the gantry at home, where it is out of the lid camera's way; the picture is the effect below. */
  const shootBed = async () => {
    setFrozen(false);
    setPhase('working');
    setWorkStep(1);
    setNotice('');

    try {
      if (!settings.current) {
        setMessage('確認機器狀態');
        settings.current = await prepare(api, record.head);
        setTravel(settings.current.travel);
        setFieldMm(settings.current.fieldMm);
      }

      setMessage('歸零');

      if (inMotion.current) {
        // back from a focus: already in raw mode, which stays for the next one
        await api.home();
      } else {
        await api.beginMotion();
        inMotion.current = true;
        // aligning the board takes a while: the machine is not held in raw mode for it
        await leaveMotion();
      }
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
    if (phase !== 'position' || frozen) return undefined;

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

            lastFrame.current = blob;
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
  }, [phase, frozen, bedRetry]);

  /** Step 2 without the camera: the board was not moved since its last view, which is shown as it was. */
  const reuseBedView = () => {
    const blob = bedViews.get(bedKey);

    if (!blob) return;

    setBedPhoto((prev) => {
      if (prev) URL.revokeObjectURL(prev);

      return URL.createObjectURL(blob);
    });
    setBedError('');
    setNotice('');
    setFrozen(true);
    setPhase('position');
    // nothing moves on this path, but which slots can be reached still has to be known
    api
      .readSettings(record.head)
      .then((read) => {
        setTravel(read.travel);
        setFieldMm(read.fieldMm);
      })
      .catch((error) => console.warn('Failed to read the travel range', error));
  };
  /**
   * The machine photos of a finished coupon. The job is done by now, so a failure here costs the coupon
   * nothing: the tester takes them again or goes on without them (the phone photo is the one judged from).
   */
  const shoot = async (id: string) => {
    setPhase('running');
    setMessage('拍攝結果');

    try {
      // the finished job has to be quit before the machine takes raw mode again
      await api.quitPlayer();
      await api.beginMotion();
      inMotion.current = true;

      for (const exposure of MACHINE_PHOTO_EXPOSURES) {
        const photo = await api.photograph(placement.current!.center, exposure);

        store.addMachinePhoto(id, exposure, await saveRecordFile(activeRecord(), `${id}-machine-${exposure}.jpg`, photo.blob), {
          dpmm: photo.dpmm,
          origin: photo.origin,
        });
      }

      await leaveMotion();
      setPhase('after');
    } catch (error) {
      await leaveMotion();
      setStopReason(failure(error));
      setPhase('photo-failed');
    }
  };
  const start = async (focusRecord: FocusRecord, n: number) => {
    let id: string | undefined;

    setPhase('running');
    setProgress(0);

    try {
      const { nozzleOrigin } = placement.current!;
      const coupon = store.startCoupon(testId, plan, { colKey: col.key, rowKey: row.key }, n, {
        heightMm: plan.heightMm,
        widthMm: plan.widthMm,
        x: nozzleOrigin.x,
        y: nozzleOrigin.y,
      }, span);

      if (!coupon) throw new Error(`格位 ${n} 無法使用`);

      id = coupon.id;
      setCouponId(id);
      store.setFocus(id, focusRecord);

      // one job, or one per row where the row axis is a setting of the whole job
      const jobs: Array<number[] | undefined> = rowPerJob
        ? [...new Set(order.map(rowOf))].sort((a, b) => a - b).map((r) => [r])
        : [undefined];
      let result: RunRecord | undefined;

      const storedDev = getStorage('galvo-dev-settings');
      const sent = couponDevSettings(activeRecord(), testId, storedDev, base.devSettings);

      store.setSettings(id, {
        dev: { ...galvoDevDefaults, ...getActiveGalvoDevOverrides(sent as GalvoDevOverrides) },
        layer: {
          ...fixed,
          ...(base.direction ? { oneWayEngraving: direction === 'both' ? 0 : 1, oneWayEngravingReverse: direction === 'rl' ? 1 : 0 } : {}),
        },
        sent: Object.keys(sent),
      });

      for (const [index, rows] of jobs.entries()) {
        const part = jobs.length > 1 ? `（第 ${index + 1}／${jobs.length} 份）` : '';

        setMessage(`產生試片檔${part}`);
        // The export reads the head's offset from the machine, which only answers outside raw mode. Read in
        // raw mode it fell back to no offset, and the coupon landed a head's offset away (2026-12-04, 243 mm).
        await leaveMotion();

        const { task, timeCostS } = await generateCouponTask({
          cellKind,
          colLabels: index === 0,
          // the record's settings as they stand, and over them this row's own
          devSettings: couponDevSettings(activeRecord(), testId, storedDev, {
            ...base.devSettings,
            ...(rows ? { [row.key]: row.values[rows[0] - 1] } : {}),
          }),
          fileOrigin: placement.current!.fileOrigin,
          fixed,
          direction: base.direction ? direction : undefined,
          head: record.head,
          picture: picture ?? undefined,
          plan,
          rows,
          tileMm,
          title: testId,
        });

        await saveRecordFile(activeRecord(), jobs.length > 1 ? `${id}-${index + 1}.fc` : `${id}.fc`, task);

        // nothing is sent that would engrave somewhere else than the slot
        const bounds = await readTaskBounds(task);
        const { taskOrigin } = placement.current!;

        if (!bounds || !taskIsInPlace(bounds, taskOrigin, plan)) {
          throw new Error(
            `試片檔的位置和預期不符，沒有送出。預期 X ${taskOrigin.x.toFixed(1)}～${(taskOrigin.x + plan.widthMm).toFixed(1)}、` +
              `Y ${taskOrigin.y.toFixed(1)}～${(taskOrigin.y + plan.heightMm).toFixed(1)}；檔案是 ` +
              (bounds ? `X ${bounds.minX}～${bounds.maxX}、Y ${bounds.minY}～${bounds.maxY}` : '讀不出範圍'),
          );
        }

        setMessage(`上傳並執行${part}`);

        const run = await runJob(api, {
          estimatedS: Math.round(timeCostS),
          inMotion: false,
          moduleFocusMm: settings.current!.moduleFocusMm,
          onProgress: (p) => setProgress((index + p) / jobs.length),
          task,
          zAtFocus: focusRecord.zAtFocus,
        });

        // the coupon's times are those of all its jobs; the height is the first job's, each one being checked
        result = result
          ? {
              ...result,
              ...run,
              actualS: (result.actualS ?? 0) + (run.actualS ?? 0),
              estimatedS: (result.estimatedS ?? 0) + (run.estimatedS ?? 0),
              zAtWork: result.zAtWork ?? run.zAtWork,
            }
          : run;

        if (rows) {
          result = { ...result, jobs: [...(result.jobs ?? []), { actualS: run.actualS, estimatedS: run.estimatedS, row: rows[0] }] };
        }

        setRun(result);

        if (run.state === 'aborted') break;
      }

      store.setRun(id, result!);

      if (result!.state === 'aborted') {
        await stop(result!.abortReason || '工作沒有完成', id);

        return;
      }

      await shoot(id);
    } catch (error) {
      await stop(failure(error), id);
    }
  };
  /** The surface around the coupon, read once; when it is flat enough the job starts, else the tester decides. */
  const surveyAndRun = async (list: FocusAttempt[], n: number) => {
    setMessage(`量測格位 ${n} 四角的距離`);

    const res = await survey(api, record.head, placement.current!, list);

    setFocus(res.focus);
    setSpread(res.spreadMm);

    if (!res.spreadOk) {
      setPhase('surface-warn');

      return;
    }

    await start(res.focus, n);
  };
  /** Step 3 on the chosen slot: one focus at its centre, then the corners, then the job. */
  const locate = async (previous: FocusAttempt[] = []) => {
    const n = slot;

    if (n === null || !ready) return;

    setPhase('working');
    setWorkStep(2);
    setNotice('');

    try {
      if (!settings.current) {
        setMessage('確認機器狀態');
        settings.current = await prepare(api, record.head);
        setTravel(settings.current.travel);
        setFieldMm(settings.current.fieldMm);
      }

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

      placement.current = placeCoupon(activeRecord().board, n, plan, settings.current.toolheadShift, span);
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
    // the lid is closed now: the lid camera has nothing to show, the last view stays
    setFrozen(true);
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
                <Button disabled={!checked.every(Boolean) || !ready} onClick={shootBed} type="primary">
                  拍攝床面，確認位置
                </Button>
                {savedView && (
                  <Button disabled={!checked.slice(1).every(Boolean) || !ready} onClick={reuseBedView}>
                    板子未移動，使用保存的版面
                  </Button>
                )}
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
              {frozen && (
                <div className={classNames(styles.card, styles.warn)}>
                  這是上次拍的畫面，不會更新。板子動過的話請按「重新拍攝」（需要先打開上蓋，龍門會歸零）。
                </div>
              )}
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
                      className={classNames(styles.cell, styles[s.state], {
                        [styles.blocked]: blocked.includes(s.n),
                        [styles.now]: taken.includes(s.n),
                      })}
                      disabled={s.state === 'used' || blocked.includes(s.n) || !fits(s.n, true)}
                      title={blocked.includes(s.n) ? '距離感測器量不到這一格：龍門要走到可移動範圍之外' : undefined}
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
                          board.origin.x + local.x + (SLOT_SIZE_MM * span - plan.widthMm) / 2,
                          board.origin.y + local.y + (SLOT_SIZE_MM * span - plan.heightMm) / 2,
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
                <div className={classNames(styles.card, styles.warn)}>{span > 1
                    ? `這張試片要 ${span} × ${span} 個相鄰的空格（${plan.widthMm} × ${plan.heightMm} mm），這片板子上沒有。請換一片夠大的新板子。`
                    : '這片板子沒有可用的格子了。請換一片板子，或點選一個標成不使用的格子。'}</div>
              ) : (
                <div>
                  選定格位 {slot}
                  {span > 1 && `（從這一格起佔 ${span} × ${span} 格）`}。確認板子已對齊、格子裡是乾淨的之後，<b>關上蓋、開啟抽氣</b>，再按開始。對焦通過後會直接開始打。
                </div>
              )}
              {blocked.length > 0 && travel && (
                <div className={classNames(styles.card, styles.warn)}>
                  格位 {blocked.join('、')} 不能使用（標成紅色斜線）：距離感測器在噴嘴左邊 {-SENSOR_OFFSET_MM.x} mm，量這些格子時龍門要走到可移動範圍（X 0～{travel.x}、Y 0～{travel.y}）之外。把板子往左上移可以救回一部分。
                </div>
              )}
              {!frozen && (
                <div className={styles.buttons}>
                  <Button disabled={!bedPhoto} onClick={saveBedView}>
                    保存版面
                  </Button>
                  {viewSaved && <Tag color="green">{viewSaved}</Tag>}
                </div>
              )}
              <div className={styles.buttons}>
                <Button disabled={slot === null || !ready} onClick={() => locate()} type="primary">
                  已對齊、格子乾淨，開始對焦與執行
                </Button>
                {frozen && <Button onClick={shootBed}>重新拍攝</Button>}
                {bedError && !frozen && <Button onClick={() => setBedRetry((n) => n + 1)}>重新連接相機</Button>}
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
                <Button onClick={guarded(() => start(focus!, slot!))}>仍要繼續（會記錄）</Button>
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
              <div>
                從正上方拍，整張試片入鏡，避開反光。
                {activeRecord().coupons[couponId!]?.photos.machine.length ? '機器相機的照片已自動存檔。' : '這張試片沒有機器相機的照片。'}
              </div>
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
          {phase === 'photo-failed' && (
            <div className={classNames(styles.card, styles.warn)}>
              <div className={styles['card-title']}>試片已完成，但機器相機沒有拍成</div>
              <div>{stopReason}</div>
              <div>試片本身有效。重試會先歸零再移到試片上方拍照；跳過的話，判讀時只有手機照片。</div>
              <div className={styles.buttons}>
                <Button onClick={() => shoot(couponId!)} type="primary">
                  重試拍照
                </Button>
                <Button onClick={() => setPhase('after')}>跳過拍照</Button>
              </div>
            </div>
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
            {test.hint && <div className={styles.hint}>{test.hint}</div>}
            <div className={styles.kv}>
              {cellKind === 'picture' && (
                <>
                  <label className={styles.k} htmlFor="pt-picture">
                    圖片
                  </label>
                  <span>
                    <input
                      accept="image/*"
                      disabled={!editable}
                      id="pt-picture"
                      onChange={(e) => {
                        const file = e.target.files?.[0];

                        if (!file) return;

                        const reader = new FileReader();

                        reader.onload = () => setPicture(String(reader.result));
                        reader.readAsDataURL(file);
                      }}
                      type="file"
                    />
                    {picture ? '　已選' : '　選一張實際會打的圖，會縮放到 50 mm 內'}
                  </span>
                </>
              )}
              <label className={styles.k} htmlFor="pt-col-values">
                橫軸　{col.label}（{col.unit}）
              </label>
              <Input disabled={!editable || cellKind === 'picture'} id="pt-col-values" onChange={(e) => setColText(e.target.value)} value={colText} />
              <label className={styles.k} htmlFor="pt-row-values">
                縱軸　{row.label}（{row.unit}）
              </label>
              <Input disabled={!editable || cellKind === 'picture'} id="pt-row-values" onChange={(e) => setRowText(e.target.value)} value={rowText} />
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
              {base.direction && (
                <>
                  <span className={styles.k}>掃描方向</span>
                  <Radio.Group
                    disabled={!editable}
                    onChange={(e) => setDirection(e.target.value)}
                    options={[
                      { label: '單向，左到右', value: 'lr' },
                      { label: '單向，右到左', value: 'rl' },
                      { label: '來回（實際打圖的方式）', value: 'both' },
                    ]}
                    value={direction}
                  />
                </>
              )}
              {base.devSettings && (
                <>
                  <span className={styles.k}>這項測試專用</span>
                  <span>
                    {Object.entries(base.devSettings)
                      .map(([key, v]) => (key === 'galvo_block_start_delay' ? `龍門停靠後等待 ${v} ms 才出光` : `${key} = ${String(v)}`))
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
            <div className={styles.hint}>
              數值可以直接改，用逗號或空白分開，{maxValues === maxRows ? `每軸最多 ${maxValues} 個` : `橫軸最多 ${maxValues} 個、縱軸最多 ${maxRows} 個`}，會由弱到強排列（速度由快到慢，其餘由小到大），所以左上角最弱、右下角最強。點下面的格子可以取消不打（例如明知太強或太弱的組合）。打的順序是第一排由左到右、再第二排由左到右
              {order.length > 0 && `（${order[0].id}），最後是 ${order.at(-1)!.id}`}。
              {rowPerJob && '這項測試的縱軸是整份工作的設定：每一列是一份工作，會依序自動執行，每份都核對平台高度。'}
            </div>
            {order.length === 0 && <div className={classNames(styles.card, styles.warn)}>兩軸都要有數值，而且至少留一格要打。</div>}
            <div className={styles.grid} style={{ gridTemplateColumns: `44px repeat(${Math.max(col.values.length, 1)}, minmax(0, 1fr))` }}>
              <span />
              {col.values.map((v, c) => (
                <span className={styles.axis} key={v}>
                  {String.fromCharCode(65 + c)}
                  <br />
                  {v}
                </span>
              ))}
              {row.values.map((rv, r) => (
                <React.Fragment key={rv}>
                  <span className={styles.axis}>
                    {r + 1}　{rv}
                  </span>
                  {col.values.map((_, c) => {
                    const id = `${String.fromCharCode(65 + c)}${r + 1}`;
                    const off = skippedCells.includes(id);

                    return (
                      <button
                        aria-label={`${id} ${off ? '不打' : '要打'}`}
                        aria-pressed={!off}
                        className={classNames(styles.cell, styles.small, { [styles.off]: off })}
                        disabled={!editable}
                        key={id}
                        onClick={() => setSkippedCells((prev) => (off ? prev.filter((x) => x !== id) : [...prev, id]))}
                        type="button"
                      >
                        {off ? '不打' : col.key === 'tone' ? `${id} ${col.values[c] + rv}%` : id}
                      </button>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
            <div className={styles.slots} style={{ gridTemplateColumns: `repeat(${Math.max(cols, 1)}, 36px)` }}>
              {board.slots.map((s) => (
                <div
                  className={classNames(styles.slot, styles[s.state], { [styles.blocked]: blocked.includes(s.n), [styles.now]: taken.includes(s.n) })}
                  key={s.n}
                >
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
