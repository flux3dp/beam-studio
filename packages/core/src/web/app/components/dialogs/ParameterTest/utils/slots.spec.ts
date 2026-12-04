import { defaultBoardOrigin, makeBoard, nextFreeSlot, skipSlot, slotGrid, slotOrigin, slotsCovered, unreachableSlots, useSlot } from './slots';

describe('test parameter test slots', () => {
  test('a board is cut into 60 mm slots inside a 5 mm margin', () => {
    expect(slotGrid(200, 130)).toEqual({ cols: 3, rows: 2 });
    expect(slotGrid(69, 70)).toEqual({ cols: 0, rows: 1 });
    expect(makeBoard(1, 200, 130).slots.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test('slots are numbered row by row from the top left', () => {
    const board = makeBoard(1, 200, 130);

    expect(slotOrigin(board, 1)).toEqual({ x: 5, y: 5 });
    expect(slotOrigin(board, 3)).toEqual({ x: 125, y: 5 });
    expect(slotOrigin(board, 4)).toEqual({ x: 5, y: 65 });
    expect(() => slotOrigin(board, 7)).toThrow('No slot 7');
  });

  test('coupons take the lowest free slot; used and skipped ones are not offered again', () => {
    let board = makeBoard(1, 200, 130);

    expect(nextFreeSlot(board)).toBe(1);
    board = useSlot(board, 1, 'c1');
    board = skipSlot(board, 2);
    expect(nextFreeSlot(board)).toBe(3);
    expect(board.slots.slice(0, 3)).toEqual([
      { couponId: 'c1', n: 1, state: 'used' },
      { n: 2, state: 'skipped' },
      { n: 3, state: 'free' },
    ]);
  });

  test('a board goes where the head reaches all of it', () => {
    // CO2: file x 0 is nozzle x 96.28; its y offset is negative, so the bed edge decides
    expect(defaultBoardOrigin({ x: 96.28, y: -12.66 })).toEqual({ x: 106.3, y: 5 });
    expect(defaultBoardOrigin({ x: 243, y: -1 })).toEqual({ x: 253, y: 5 });
    expect(makeBoard(1, 200, 130, { x: 253, y: 5 }).origin).toEqual({ x: 253, y: 5 });
  });

  test('a full board offers nothing', () => {
    let board = makeBoard(1, 70, 70);

    board = useSlot(board, 1, 'c1');
    expect(nextFreeSlot(board)).toBeNull();
    expect(nextFreeSlot(makeBoard(1, 50, 50))).toBeNull();
  });

  test('slots whose corners take the gantry beyond its travel cannot be read by the distance sensor', () => {
    // 4 x 4 slots from X 274: the sensor is 75.1 mm left of the nozzle, so column 4 needs the gantry at X 584.1
    const board = makeBoard(1, 300, 300, { x: 269, y: 14 });
    const offset = { x: -75.1, y: 2.5 };

    expect(unreachableSlots(board, { x: 780, y: 505 }, offset)).toEqual([]);
    expect(unreachableSlots(board, { x: 580, y: 505 }, offset)).toEqual([4, 8, 12, 16]);
    expect(unreachableSlots(board, { x: 780, y: 200 }, offset)).toEqual([13, 14, 15, 16]);
    expect(unreachableSlots(board, null, offset)).toEqual([]);
  });

  test('a coupon larger than a slot covers a square of slots from its top left one, or does not fit', () => {
    const board = makeBoard(1, 300, 300); // 4 x 4

    expect(slotsCovered(board, 6)).toEqual([6]);
    expect(slotsCovered(board, 1, 3)).toEqual([1, 2, 3, 5, 6, 7, 9, 10, 11]);
    expect(slotsCovered(board, 6, 3)).toEqual([6, 7, 8, 10, 11, 12, 14, 15, 16]);
    // off the right edge, off the bottom
    expect(slotsCovered(board, 3, 3)).toBeNull();
    expect(slotsCovered(board, 9, 3)).toBeNull();
    expect(slotsCovered(board, 1, 4)).toHaveLength(16);
  });
});
