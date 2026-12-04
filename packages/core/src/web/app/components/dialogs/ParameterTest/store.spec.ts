const mockLoadRecords = jest.fn();
const mockSaveRecord = jest.fn();

jest.mock('./persistence', () => ({
  loadRecords: (...args: any[]) => mockLoadRecords(...args),
  saveRecord: (...args: any[]) => mockSaveRecord(...args),
}));

import { DOT_GRID_AXES } from './constants';
import { useParameterTestStore } from './store';
import { planGridCoupon } from './utils/coupon';
import { testStatus } from './utils/status';

const machine = { model: 'fhx2galvo', name: 'HX2', uuid: 'uuid-1' };
const { col, row } = DOT_GRID_AXES.GALVO_CO2;
const plan = planGridCoupon(col, row);
const axes = { colKey: col.key, rowKey: row.key };
const store = () => useParameterTestStore.getState();
const record = () => store().records[store().activeId!];

describe('test parameter test store', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLoadRecords.mockReturnValue([]);
    mockSaveRecord.mockResolvedValue(undefined);
    store().open(machine);
    store().addRecord('GALVO_CO2', { name: '密集板', thicknessMm: 3 }, { heightMm: 130, origin: { x: 106.3, y: 5 }, widthMm: 200 });
  });

  test('a new record belongs to the machine, starts with a free board, and is written to disk', () => {
    expect(record().machine).toEqual(machine);
    expect(record().board.slots).toHaveLength(6);
    expect(mockSaveRecord).toHaveBeenLastCalledWith(record());
  });

  test('adding the same head and material again opens the record that is there', () => {
    const first = store().activeId;

    store().setActive(null);
    expect(store().addRecord('GALVO_CO2', { name: '密集板', thicknessMm: 3 }, { heightMm: 10, origin: { x: 0, y: 0 }, widthMm: 10 })).toBe(
      first,
    );
    expect(Object.keys(store().records)).toHaveLength(1);
  });

  test('a coupon takes the next free slot; a skipped slot is passed over', () => {
    store().skipSlot();

    const coupon = store().startCoupon('1-1', plan, axes)!;

    expect(coupon.slot).toBe(2);
    expect(coupon.id).toBe('1-1-b1s2');
    expect(record().board.slots[1]).toEqual({ couponId: coupon.id, n: 2, state: 'used' });
    expect(record().tests['1-1'].coupons).toEqual([coupon.id]);
    expect(coupon.cells).toHaveLength(30);
    // geometry stays with the plan: the record keeps what each cell was engraved with
    expect(coupon.cells[0]).toEqual({ id: 'A1', values: { dottingTime: 40, power: 20 } });
  });

  test('a coupon can be put on a chosen slot, a skipped one included, but never on a used one', () => {
    store().skipSlot(4);
    expect(record().board.slots[3].state).toBe('skipped');

    const coupon = store().startCoupon('1-1', plan, axes, 4)!;

    expect(coupon.id).toBe('1-1-b1s4');
    expect(record().board.slots[3]).toEqual({ couponId: coupon.id, n: 4, state: 'used' });
    expect(store().startCoupon('1-1', plan, axes, 4)).toBeNull();
    expect(store().startCoupon('1-1', plan, axes, 99)).toBeNull();
    // skipping never takes a slot away from its coupon
    store().skipSlot(4);
    expect(record().board.slots[3].state).toBe('used');
    // the slots before it are still there for the next coupon
    expect(store().startCoupon('1-1', plan, axes)!.slot).toBe(1);
  });

  test('moving the board keeps its slots', () => {
    const coupon = store().startCoupon('1-1', plan, axes)!;

    store().setBoardOrigin({ x: 120, y: -3 });
    expect(record().board.origin).toEqual({ x: 120, y: -3 });
    expect(record().board.slots[0]).toEqual({ couponId: coupon.id, n: 1, state: 'used' });
  });

  test('a full board gives no coupon; a new board frees every slot', () => {
    for (let i = 0; i < 6; i++) store().skipSlot();

    expect(store().startCoupon('1-1', plan, axes)).toBeNull();
    store().replaceBoard(200, 130);
    expect(record().board.index).toBe(2);
    expect(record().board.origin).toEqual({ x: 106.3, y: 5 });
    expect(store().startCoupon('1-1', plan, axes)!.id).toBe('1-1-b2s1');
  });

  test('judging a finished coupon answers its test and fills the parameter sheet', () => {
    const coupon = store().startCoupon('1-1', plan, axes)!;

    store().setRun(coupon.id, { expectedDropMm: 0, state: 'done' });
    store().judgeCoupon(coupon.id, { acceptable: ['B3', 'D3'], best: 'C3', reasons: ['太淡'], unsure: false });
    expect(record().tests['1-1'].state).toBe('chosen');
    expect(record().parameters.power).toEqual({ ranges: [[30, 50]], source: coupon.id, value: 40 });
    expect(record().parameters.dottingTime.value).toBe(80);
    expect(testStatus(record(), '1-1')).toBe('chosen');
  });

  test('"cannot tell" leaves the test for review and writes no value', () => {
    const coupon = store().startCoupon('1-1', plan, axes)!;

    store().setRun(coupon.id, { expectedDropMm: 0, state: 'done' });
    store().judgeCoupon(coupon.id, { acceptable: [], best: 'C3', reasons: [], unsure: true });
    expect(record().tests['1-1'].state).toBe('review');
    expect(record().parameters).toEqual({});
  });

  test('an aborted coupon makes its test invalid, and a later good coupon answers it', () => {
    const bad = store().startCoupon('1-1', plan, axes)!;

    store().invalidateCoupon(bad.id, '平台高度不符');
    expect(record().coupons[bad.id].run).toMatchObject({ abortReason: '平台高度不符', state: 'aborted' });
    expect(record().tests['1-1'].state).toBe('invalid');

    const good = store().startCoupon('1-1', plan, axes)!;

    store().setRun(good.id, { expectedDropMm: 0, state: 'done' });
    store().judgeCoupon(good.id, { acceptable: [], best: 'B2', reasons: [], unsure: false });
    expect(record().tests['1-1'].state).toBe('chosen');
    expect(record().parameters.power.source).toBe(good.id);
    // an aborted coupon after the answer does not take the answer away
    store().invalidateCoupon(store().startCoupon('1-1', plan, axes)!.id, 'x');
    expect(record().tests['1-1'].state).toBe('chosen');
  });

  test('a skipped test puts its fixed value on the sheet and can be taken back', () => {
    store().skipTest('1-4', { dpi: 500 });
    expect(record().parameters.dpi).toEqual({ source: 'fixed', value: 500 });
    expect(testStatus(record(), '1-4')).toBe('skipped');
    store().unskipTest('1-4');
    expect(record().parameters.dpi).toBeUndefined();
    expect(record().tests['1-4'].fixedValues).toBeUndefined();
  });

  test('focus, run and photos are kept on the coupon', () => {
    const coupon = store().startCoupon('1-1', plan, axes)!;
    const focus = { attempts: [], centerMm: 183.6, cornersMm: [183.5, 183.6, 183.7, 183.8], targetMm: 183.6, zAtFocus: 114.5 };

    store().setFocus(coupon.id, focus);
    store().addMachinePhoto(coupon.id, 1500, 'a.jpg');
    store().addMachinePhoto(coupon.id, 300, 'b.jpg');
    store().addMachinePhoto(coupon.id, 300, 'c.jpg');
    store().setPhonePhoto(coupon.id, 'phone.jpg');
    expect(record().coupons[coupon.id].focus).toEqual(focus);
    expect(record().coupons[coupon.id].photos).toEqual({
      machine: [
        { exposure: 1500, file: 'a.jpg' },
        { exposure: 300, file: 'c.jpg' },
      ],
      phone: 'phone.jpg',
    });
  });

  test('opening a machine loads what is on disk', () => {
    const saved = record();

    mockLoadRecords.mockReturnValue([saved]);
    store().open({ ...machine, uuid: 'uuid-1' });
    expect(mockLoadRecords).toHaveBeenLastCalledWith('uuid-1');
    expect(store().activeId).toBe(saved.id);
  });
});
