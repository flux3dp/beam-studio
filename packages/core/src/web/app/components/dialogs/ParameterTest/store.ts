import { create } from 'zustand';

import { PATTERN_KEYS, TESTS } from './constants';
import { loadRecords, saveRecord } from './persistence';
import { migrateNumbering } from './utils/migrate';
import type {
  Board,
  Coupon,
  FocusRecord,
  Head,
  Judgement,
  ParameterValue,
  RunRecord,
  TestEntry,
  TestRecord,
} from './types';
import type { CouponPlan } from './utils/coupon';
import { judgementToParameters, ladderToParameters, rowRepresentatives } from './utils/judgement';
import { makeBoard, nextFreeSlot, skipSlot, useSlot, slotsCovered } from './utils/slots';

interface Machine {
  model: string;
  name: string;
  uuid: string;
}

interface State {
  activeId: null | string;
  machine: Machine | null;
  records: Record<string, TestRecord>;
}

interface Actions {
  addMachinePhoto: (couponId: string, exposure: number, file: string, place?: { dpmm: number; origin: { x: number; y: number } }) => void;
  addRecord: (
    head: Head,
    material: TestRecord['material'],
    board: { heightMm: number; origin: { x: number; y: number }; widthMm: number },
    /** developer settings the record takes over; none by default */
    devBase?: Record<string, unknown>,
  ) => string;
  /** Marks a coupon as not usable; its test goes back to "invalid" unless another coupon already answered it. */
  invalidateCoupon: (couponId: string, reason: string) => void;
  judgeCoupon: (couponId: string, judgement: Judgement) => void;
  /** Loads the machine's records from disk. */
  open: (machine: Machine) => void;
  /** A fresh board: every slot free again. */
  replaceBoard: (widthMm: number, heightMm: number) => void;
  setActive: (id: null | string) => void;
  setFocus: (couponId: string, focus: FocusRecord) => void;
  setPhonePhoto: (couponId: string, file: string) => void;
  setRun: (couponId: string, run: RunRecord) => void;
  setSettings: (couponId: string, settings: NonNullable<Coupon['settings']>) => void;
  /** The board was put somewhere else, or the drawn outline was moved to where it is. */
  setBoardOrigin: (origin: { x: number; y: number }) => void;
  /** Passes a slot over; with no number, the next free one. */
  skipSlot: (n?: number) => void;
  skipTest: (testId: string, fixedValues: Record<string, number>) => void;
  /** Takes a slot (the next free one unless told which) for a new coupon of a test; null when there is none. */
  startCoupon: (
    testId: string,
    plan: CouponPlan,
    axes: { colKey: string; rowKey: string },
    slot?: number,
    area?: Coupon['area'],
    /** slots the coupon covers each way, from `slot` at its top left; 1 unless it is larger than a slot */
    span?: number,
  ) => Coupon | null;
  unskipTest: (testId: string) => void;
}

const now = (): string => new Date().toISOString();

const persist = (record: TestRecord): void => {
  saveRecord(record).catch((error) => console.error('Failed to save parameter test record', error));
};

/** The parameters a record ends up with: fixed values of skipped tests under the answers of judged coupons. */
const collectParameters = (record: TestRecord): Record<string, ParameterValue> => {
  const parameters: Record<string, ParameterValue> = {};

  // in test order, whatever order they were run in: where two tests write one parameter (1-1 and 1-4 both
  // end in a dotting time), the later test's answer is the one that stands
  const ordered = TESTS.map((t) => record.tests[t.id]).filter((entry): entry is TestEntry => Boolean(entry));

  ordered.forEach((entry) => {
    if (entry.state === 'skipped') {
      Object.entries(entry.fixedValues ?? {}).forEach(([key, value]) => {
        parameters[key] = { source: 'fixed', value };
      });

      return;
    }

    if (entry.state !== 'chosen') return;

    // the latest judged coupon of the test speaks for it
    const coupon = entry.coupons
      .map((id) => record.coupons[id])
      .findLast((c) => c?.judgement && !c.judgement.unsure && c.judgement.best && c.run?.state === 'done');

    if (!coupon) return;

    const { judge } = TESTS.find((t) => t.id === coupon.testId) ?? {};

    // pass / fail writes nothing: it accepts what the sheet already holds
    if (judge === 'pass') return;

    Object.assign(
      parameters,
      judge === 'ladder'
        ? ladderToParameters(coupon.cells, coupon.judgement!, coupon.id)
        : judgementToParameters(
            judge === 'row' ? rowRepresentatives(coupon.cells) : coupon.cells,
            judge === 'row' ? [coupon.rowKey] : [coupon.colKey, coupon.rowKey].filter((key) => !PATTERN_KEYS.includes(key)),
            coupon.judgement!,
            coupon.id,
          ),
    );
  });

  return parameters;
};

export const useParameterTestStore = create<Actions & State>((set, get) => {
  /** Applies a change to the active record, recomputes its parameters, and writes it to disk. */
  const update = (change: (record: TestRecord) => TestRecord): void => {
    const { activeId, records } = get();
    const record = activeId ? records[activeId] : undefined;

    if (!record) return;

    const changed = change(record);
    const next = { ...changed, parameters: collectParameters(changed) };

    set({ records: { ...records, [next.id]: next } });
    persist(next);
  };
  const updateCoupon = (couponId: string, patch: Partial<Coupon>): void =>
    update((record) =>
      record.coupons[couponId]
        ? { ...record, coupons: { ...record.coupons, [couponId]: { ...record.coupons[couponId], ...patch } } }
        : record,
    );
  const updateTest = (record: TestRecord, testId: string, patch: Partial<TestEntry>): TestRecord => ({
    ...record,
    tests: { ...record.tests, [testId]: { ...(record.tests[testId] ?? { coupons: [], state: 'todo' }), ...patch } },
  });

  return {
    activeId: null,
    addMachinePhoto: (couponId, exposure, file, place) => {
      const coupon = get().records[get().activeId ?? '']?.coupons[couponId];

      if (!coupon) return;

      updateCoupon(couponId, {
        photos: { ...coupon.photos, machine: [...coupon.photos.machine.filter((p) => p.exposure !== exposure), { exposure, file, ...place }] },
      });
    },
    addRecord: (head, material, board, devBase = {}) => {
      const { machine, records } = get();

      if (!machine) throw new Error('No machine');

      const existing = Object.values(records).find(
        (r) => r.head === head && r.material.name === material.name && r.material.thicknessMm === material.thicknessMm,
      );

      if (existing) {
        set({ activeId: existing.id });

        return existing.id;
      }

      const createdAt = now();
      const record: TestRecord = {
        board: makeBoard(1, board.widthMm, board.heightMm, board.origin),
        coupons: {},
        createdAt,
        devBase,
        head,
        id: `${head === 'GALVO_CO2' ? 'co2' : 'mopa'}-${createdAt.replace(/\D/g, '').slice(0, 14)}`,
        machine,
        material,
        numbering: 2,
        parameters: {},
        tests: {},
        version: 1,
      };

      set({ activeId: record.id, records: { ...records, [record.id]: record } });
      persist(record);

      return record.id;
    },
    invalidateCoupon: (couponId, reason) =>
      update((record) => {
        const coupon = record.coupons[couponId];

        if (!coupon) return record;

        const run: RunRecord = { expectedDropMm: 0, ...coupon.run, abortReason: reason, state: 'aborted' };
        const next = { ...record, coupons: { ...record.coupons, [couponId]: { ...coupon, finishedAt: now(), run } } };
        const entry = next.tests[coupon.testId];
        const answered = entry?.state === 'chosen' || entry?.state === 'review';

        return answered ? next : updateTest(next, coupon.testId, { state: 'invalid' });
      }),
    judgeCoupon: (couponId, judgement) =>
      update((record) => {
        const coupon = record.coupons[couponId];

        if (!coupon) return record;

        const next = { ...record, coupons: { ...record.coupons, [couponId]: { ...coupon, judgement } } };

        return updateTest(next, coupon.testId, { state: judgement.unsure || !judgement.best ? 'review' : 'chosen' });
      }),
    machine: null,
    open: (machine) => {
      // A coupon is recorded when its job starts and gets its result when the job ends. One without a result
      // was cut short (the app closed, the computer slept): its slot is spent and it can never be judged.
      const closeUnfinished = (record: TestRecord): TestRecord => {
        const unfinished = Object.values(record.coupons).filter((c) => !c.run);

        if (!unfinished.length) return record;

        const coupons = { ...record.coupons };
        const tests = { ...record.tests };

        unfinished.forEach((c) => {
          coupons[c.id] = { ...c, run: { abortReason: '上次沒有完成', expectedDropMm: 0, state: 'aborted' } };

          const entry = tests[c.testId];

          if (entry && entry.state !== 'chosen' && entry.state !== 'review') tests[c.testId] = { ...entry, state: 'invalid' };
        });

        const closed = { ...record, coupons, tests };

        persist(closed);

        return closed;
      };
      const records = Object.fromEntries(loadRecords(machine.uuid).map((r) => [r.id, closeUnfinished(migrateNumbering(r))]));

      set({ activeId: Object.keys(records)[0] ?? null, machine, records });
    },
    records: {},
    replaceBoard: (widthMm, heightMm) =>
      update((record) => ({
        ...record,
        board: makeBoard(record.board.index + 1, widthMm, heightMm, record.board.origin),
      })),
    setActive: (activeId) => set({ activeId }),
    setFocus: (couponId, focus) => updateCoupon(couponId, { focus }),
    setPhonePhoto: (couponId, file) => {
      const coupon = get().records[get().activeId ?? '']?.coupons[couponId];

      if (coupon) updateCoupon(couponId, { photos: { ...coupon.photos, phone: file } });
    },
    setRun: (couponId, run) => updateCoupon(couponId, { finishedAt: now(), run }),
    setSettings: (couponId, settings) => updateCoupon(couponId, { settings }),
    setBoardOrigin: (origin) => update((record) => ({ ...record, board: { ...record.board, origin } })),
    skipSlot: (n) =>
      update((record) => {
        const target = n ?? nextFreeSlot(record.board);
        const slot = record.board.slots.find((s) => s.n === target);

        // a slot that carries a coupon stays that coupon's
        return !slot || slot.state === 'used' ? record : { ...record, board: skipSlot(record.board, slot.n) };
      }),
    skipTest: (testId, fixedValues) => update((record) => updateTest(record, testId, { fixedValues, state: 'skipped' })),
    startCoupon: (testId, plan, { colKey, rowKey }, wanted, area, span = 1) => {
      const record = get().records[get().activeId ?? ''];
      const slot = record ? (wanted ?? nextFreeSlot(record.board)) : null;

      // any slot that carries no coupon can be asked for, a skipped one included
      if (!record || slot === null || record.board.slots.find((s) => s.n === slot)?.state === 'used') return null;

      if (!record.board.slots.some((s) => s.n === slot)) return null;

      // a coupon larger than a slot needs every slot it covers
      const covered = slotsCovered(record.board, slot, span);

      if (!covered || covered.some((n) => record.board.slots.find((s) => s.n === n)?.state === 'used')) return null;

      const coupon: Coupon = {
        ...(area ? { area } : {}),
        cells: plan.cells.map(({ id, skipped, values }) => ({ id, ...(skipped ? { skipped } : {}), values })),
        colKey,
        id: `${testId}-b${record.board.index}s${slot}`,
        photos: { machine: [], phone: null },
        rowKey,
        slot,
        startedAt: now(),
        testId,
      };

      update((r) => {
        const board: Board = covered.reduce((b, n) => useSlot(b, n, coupon.id), r.board);
        const next = { ...r, board, coupons: { ...r.coupons, [coupon.id]: coupon } };

        return updateTest(next, testId, { coupons: [...(r.tests[testId]?.coupons ?? []), coupon.id] });
      });

      return coupon;
    },
    unskipTest: (testId) =>
      update((record) => {
        const entry = record.tests[testId];

        if (entry?.state !== 'skipped') return record;

        const { fixedValues: _, ...rest } = entry;

        return { ...record, tests: { ...record.tests, [testId]: { ...rest, state: 'todo' } } };
      }),
  };
});
