import type IControlSocket from '@core/interfaces/IControlSocket';

jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { getLatestDeviceInfo: jest.fn() } }));
jest.mock('@core/helpers/device-master', () => ({ select: jest.fn() }));

import { opticalMachine, runCheck } from './connection';
import { parseSensorReport } from './sensors';

const closed = 'Interlock: 0, Bottom cover: 0, Back cover: 0, Remote interlock: 1';
const report = '{"d0":0,"d1":0,"d2":0,"d3":1}';
const pulse = 'M137P7';
const setup = () => {
  let mode = '';
  const log: string[] = [];
  const sensors = jest.fn(() => closed);
  const sensorReport = jest.fn(async () => report);
  const reply = jest.fn((code: string) => (code === 'M136P179' ? sensors() + '\nok' : 'ok'));
  const socket = {
    addTask: jest.fn((fn: () => unknown) => fn()),
    deviceDetailInfo: jest.fn(async () => ({ head_type: '0' })),
    enterRawMode: jest.fn(async () => {
      mode = 'raw';

      return { status: 'ok', task: 'raw' };
    }),
    getMode: () => mode,
    getSensorReport: sensorReport,
    quitTask: jest.fn(async () => {
      mode = '';

      return { status: 'ok' };
    }),
    report: jest.fn(async () => ({ device_status: { st_id: 0 } })),
    useRawWaitOKResponse: jest.fn(async (code: string) => {
      log.push(code);

      return reply(code);
    }),
  };
  const control = socket as unknown as IControlSocket;
  const options: Parameters<typeof runCheck>[1] = {
    cancelled: () => false,
    onCovers: jest.fn(),
    onShot: jest.fn(),
    shots: [
      { at: 'TL', n: 1, p: [0.06, 0.08] },
      { at: 'BR', n: 3, p: [0.94, 0.92] },
    ],
    sleep: jest.fn(async () => {}),
  };

  return { control, log, options, reply, run: () => runCheck(control, options), sensors, socket };
};

describe('beamo II optical control', () => {
  beforeEach(() => jest.clearAllMocks());
  it('checks each pulse, respects the deep mark pause and always leaves raw mode', async () => {
    const { log, options, run, socket } = setup();

    expect(await run()).toBe('done');
    expect(log.filter((code) => code === pulse)).toHaveLength(4);
    expect(log.filter((code) => code.startsWith('G1'))).toEqual([
      'G1F15000X21.600Y16.000',
      'G1F15000X338.400Y184.000',
      'G1F15000X180.000Y168.000',
    ]);
    log.forEach((code, i) => {
      if (code === pulse || code.startsWith('G1') || code === '$H') expect(log[i - 1]).toBe('M136P179');
    });
    expect(options.sleep).toHaveBeenCalledWith(300);
    expect(log.slice(-3)).toEqual(['M5', 'M136P2', 'M137P34']);
    expect(socket.quitTask).toHaveBeenCalledTimes(1);
  });
  test.each(['d0', 'd1', 'd2'])('blocks an open %s before entering raw mode', async (key) => {
    const { run, socket } = setup();

    socket.getSensorReport.mockResolvedValue(JSON.stringify({ ...JSON.parse(report), [key]: 1 }));
    expect(await run()).toBe('interrupted');
    expect(socket.enterRawMode).not.toHaveBeenCalled();
  });
  it('fails closed for absent back sensors or an unknown head and rejects a busy machine', async () => {
    const { run, socket } = setup();

    socket.report.mockResolvedValueOnce({ device_status: { st_id: 16 } });
    await expect(run()).rejects.toThrow('busy');
    socket.deviceDetailInfo.mockResolvedValueOnce({ head_type: '1' });
    await expect(run()).rejects.toThrow('head');
    socket.getSensorReport.mockResolvedValue('{"d0":0,"d1":0}');
    await expect(run()).rejects.toThrow(/firmware/);
    expect(socket.enterRawMode).not.toHaveBeenCalled();
  });
  test.each(['cover', 'warning', 'stop', 'alarm', 'malformed'])(
    'stops on %s with no repeated pulse or park',
    async (problem) => {
      const { log, options, reply, run, sensors, socket } = setup();
      const after = () => log.includes(pulse);

      if (problem === 'cover') {
        sensors.mockImplementation(() => (after() ? closed.replace('Back cover: 0', 'Back cover: 1') : closed));
      }

      if (problem === 'malformed') sensors.mockImplementation(() => (after() ? 'unknown' : closed));

      if (problem === 'stop') options.cancelled = after;

      if (problem === 'warning' || problem === 'alarm') {
        const original = reply.getMockImplementation()!;

        reply.mockImplementation((code) =>
          code === pulse ? (problem === 'warning' ? 'No laser when cover open\nok' : 'ALARM:1\nok') : original(code),
        );
      }

      if (problem === 'alarm' || problem === 'malformed') await expect(run()).rejects.toThrow();
      else expect(await run()).toBe(problem === 'stop' ? 'stopped' : 'interrupted');

      expect(log.filter((code) => code === pulse)).toHaveLength(1);
      expect(log.filter((code) => code.startsWith('G1'))).toHaveLength(1);
      expect(log.slice(-3)).toEqual(['M5', 'M136P2', 'M137P34']);
      expect(socket.quitTask).toHaveBeenCalledTimes(1);
    },
  );
  it('does not switch devices between the cover query and a pulse', async () => {
    const { control, log, options, sensors } = setup();
    let current = true;
    const machine = opticalMachine(control, () => current);
    const unsubscribe = machine.watchCovers(jest.fn());

    sensors.mockImplementation(() => {
      if (log.some((code) => code.startsWith('G1'))) current = false;

      return closed;
    });
    try {
      expect(await machine.fire(options.shots, options.onShot)).toBe('stopped');
      expect(log).not.toContain(pulse);
    } finally {
      unsubscribe();
    }
  });
  it('requests a firmware update instead of polling unsupported covers forever', async () => {
    const { control, socket } = setup();
    const machine = opticalMachine(control, () => true);

    socket.getSensorReport.mockResolvedValue('{"d0":0,"d1":0}');

    const issue = await new Promise((resolve) => {
      const clear = machine.watchCovers((_, reason) => {
        clear();
        resolve(reason);
      });
    });

    expect(issue).toBe('unsupported');
    expect(socket.getSensorReport).toHaveBeenCalledTimes(2);
    expect(socket.enterRawMode).not.toHaveBeenCalled();
  });
  it('never retries an unacknowledged pulse or reports a failed cleanup as success', async () => {
    const { log, run, socket } = setup();
    const original = socket.useRawWaitOKResponse.getMockImplementation()!;

    socket.useRawWaitOKResponse.mockImplementation(async (code: string) => {
      if (code === pulse) {
        log.push(code);
        throw new Error('timeout');
      }

      return original(code);
    });
    await expect(run()).rejects.toThrow('timeout');
    expect(log.filter((code) => code === pulse)).toHaveLength(1);
    expect(socket.quitTask).toHaveBeenCalledTimes(1);

    const retry = setup();

    retry.socket.quitTask.mockRejectedValueOnce(new Error('disconnected'));
    await expect(retry.run()).rejects.toThrow('disconnected');
  });
  it('rejects a non-binary sensor', () => expect(() => parseSensorReport('{"d0":"0","d1":0,"d2":0}')).toThrow());
});
