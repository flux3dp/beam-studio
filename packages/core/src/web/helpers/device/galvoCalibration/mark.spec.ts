const mockRawMove = jest.fn();
const mockRawGcode = jest.fn();
const mockRawSetAirPump = jest.fn();
const mockRawSetLaser = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  currentControlMode: 'raw',
  endSubTask: jest.fn(),
  enterRawMode: jest.fn(),
  rawEndLineCheckMode: jest.fn(),
  rawGcode: (...args: unknown[]) => mockRawGcode(...args),
  rawHome: jest.fn(),
  rawLooseMotor: jest.fn(),
  rawMove: (...args: unknown[]) => mockRawMove(...args),
  rawSetAirPump: (...args: unknown[]) => mockRawSetAirPump(...args),
  rawSetLaser: (...args: unknown[]) => mockRawSetLaser(...args),
  rawStartLineCheckMode: jest.fn(),
}));

jest.mock('../galvoLaserMode', () => ({
  connectGalvoHead: jest.fn(),
  ensureGalvoHeadDisconnected: jest.fn(),
}));

jest.mock('../gantryTravelRange', () => ({
  getGantryTravelRange: () => ({ maxX: 1000, maxY: 1000, minX: 0, minY: 0 }),
}));

import { L_FRAME_WARM_UP_ROUNDS, markLFrame } from './mark';

const WARM_UP = 10;

const center = { x: 300, y: 300 };
// the first L's vertex is the frame's (-70, -70) corner; its first arm runs +X to (-62, -70)
const leadIn = { x: 242, y: 230 };
const armTip = { x: 238, y: 230 };

const run = (warmUpRounds?: number) =>
  markLFrame({ center, fixBacklash: true, model: 'fhx2rf' as never, passes: 1, power: 50, warmUpRounds });

const firedMoves = () =>
  mockRawMove.mock.calls.map(([move]) => move).filter((move: { s: number }) => move.s > 0) as Array<{
    x: number;
    y: number;
  }>;

describe('markLFrame', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRawGcode.mockResolvedValue('Enclosed laser: 1');
  });

  it('warms up on the first lead-in only, never past the arm tip, ending on the lead-in point', async () => {
    await run(WARM_UP);

    const fired = firedMoves();
    const warmUp = fired.slice(0, 2 * WARM_UP);

    // back and forth between 1 mm short of the tip and the lead-in point
    warmUp.forEach((move, i) => {
      expect(move).toEqual(i % 2 === 0 ? { ...move, x: 239, y: 230 } : { ...move, ...leadIn });
      expect(move.x).toBeGreaterThan(armTip.x);
    });

    // then the first L's own stroke, from the lead-in point as without the warm-up
    expect(fired[2 * WARM_UP]).toEqual(expect.objectContaining(armTip));
    // 8 Ls of 4 fired moves each, after the warm-up
    expect(fired).toHaveLength(2 * WARM_UP + 8 * 4);
  });

  it('cuts no warm-up by default', async () => {
    expect(L_FRAME_WARM_UP_ROUNDS).toBe(0);

    await run();

    expect(firedMoves()).toHaveLength(8 * 4);
    expect(firedMoves()[0]).toEqual(expect.objectContaining(armTip));
  });

  it('fires with M4 and switches the beam off after every L', async () => {
    await run(0);

    expect(mockRawSetLaser).toHaveBeenNthCalledWith(1, { dynamic: true, on: true, s: 0 });

    const moveOrder = mockRawMove.mock.invocationCallOrder;
    const fired = mockRawMove.mock.calls
      .map(([move], i) => ({ move, order: moveOrder[i] }))
      .filter(({ move }) => move.s > 0);
    const s0 = mockRawGcode.mock.calls
      .map(([line], i) => ({ line, order: mockRawGcode.mock.invocationCallOrder[i] }))
      .filter(({ line }) => line === 'S0');

    expect(s0).toHaveLength(8);
    // each S0 follows its L's lead-out, the 4th fired move of that L
    s0.forEach(({ order }, l) => {
      expect(order).toBeGreaterThan(fired[l * 4 + 3].order);

      if (l < 7) expect(order).toBeLessThan(fired[(l + 1) * 4].order);
    });
  });

  it('routes the air to the nozzle before the pump and opens both routes again after', async () => {
    await run(0);

    const order = [...mockRawGcode.mock.invocationCallOrder];
    const gcodes = mockRawGcode.mock.calls.map(([line]) => line);
    const toNozzle = order[gcodes.indexOf('M136P312Q1')];
    const bothOpen = order[gcodes.indexOf('M136P312Q3')];

    expect(toNozzle).toBeLessThan(mockRawSetAirPump.mock.invocationCallOrder[0]);
    expect(bothOpen).toBeGreaterThan(mockRawSetAirPump.mock.invocationCallOrder[1]);
    expect(mockRawSetAirPump.mock.calls).toEqual([[true], [false]]);
  });
});
