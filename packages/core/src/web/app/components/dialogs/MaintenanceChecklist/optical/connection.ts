import DeviceConstants from '@core/app/constants/device-constants';
import { discoverManager } from '@core/helpers/api/discover';
import deviceMaster from '@core/helpers/device-master';
import { machineKeyOf } from '@core/helpers/maintenance/records';
import type IControlSocket from '@core/interfaces/IControlSocket';

import type { Selection } from '../utils';

import type { FireOutcome, Shot } from './guide';
import type { CoverListener, OpticalMachine } from './machine';
import { POSITIONS, pulseRestMs, toMachine } from './profile';
import type { Covers } from './sensors';
import {
  anyCoverOpen,
  parseRawCovers,
  RAW_COVERS_COMMAND,
  RAW_COVERS_PATTERN,
  readFramedCovers,
  UnsupportedSensorsError,
} from './sensors';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const { ABORTED, COMPLETED, IDLE } = DeviceConstants.status;

export async function connectMachine(selection: Selection) {
  const info = discoverManager.getLatestDeviceInfo(selection.uuid);

  if (
    !selection.uuid ||
    !info?.alive ||
    info.uuid !== selection.uuid ||
    info.model !== 'fbm2' ||
    machineKeyOf(info) !== selection.key ||
    info.source === 'swiftray'
  ) {
    throw new Error('offline');
  }

  const result = await deviceMaster.select(info, { cancellable: true });
  const socket = deviceMaster.currentDevice?.control;

  if (!result.success || !socket?.getSensorReport) throw new Error('offline');

  const current = () => {
    const device = deviceMaster.currentDevice;

    return (
      device?.control === socket &&
      device.info.uuid === selection.uuid &&
      device.info.model === 'fbm2' &&
      machineKeyOf(device.info) === selection.key &&
      socket.isConnected
    );
  };

  if (!current()) throw new Error('offline');

  return opticalMachine(socket, current);
}

// Single acknowledged lines only. The generic motion helpers can retry a command.
async function raw(socket: IControlSocket, command: string) {
  const lines = (await socket.useRawWaitOKResponse(command)).trim().split(/\r?\n/);

  if (!lines.includes('ok') || lines.some((line) => /alarm|error:|er:reset|debug: reset/i.test(line))) {
    throw new Error('raw');
  }

  return lines;
}

async function readRaw(socket: IControlSocket) {
  // Only a read whose acknowledgement was received may be repeated.
  for (let attempt = 0; attempt < 2; attempt++) {
    const lines = await raw(socket, RAW_COVERS_COMMAND);
    const report = lines.find((line) => RAW_COVERS_PATTERN.test(line));

    if (report) return parseRawCovers(report);
  }
  throw new Error('sensors');
}

async function readIdle(socket: IControlSocket) {
  if (socket.getMode() || !socket.getSensorReport) throw new Error('busy');

  return readFramedCovers(socket.getSensorReport);
}

interface Run {
  cancelled: () => boolean;
  onCovers: (covers: Covers) => void;
  onShot: (index: number) => void;
  shots: Shot[];
  sleep: (ms: number) => Promise<void>;
}

async function cleanup(socket: IControlSocket, pumping: boolean) {
  if (socket.getMode() === 'raw') {
    // Never switch to another machine for cleanup. Attempt each step even after a failed reply.
    let failed = false;

    for (const code of ['M5', ...(pumping ? ['M136P2'] : []), 'M137P34']) {
      try {
        await raw(socket, code);
      } catch {
        failed = true;
      }
    }

    const reply = await socket.quitTask();

    if (failed || !reply || typeof reply !== 'object' || !('status' in reply) || reply.status !== 'ok') {
      throw new Error('cleanup');
    }
  }
}

/** One complete FLUX Go cycle occupies one control queue entry, including its cleanup. */
export async function runCheck(
  socket: IControlSocket,
  { cancelled, onCovers, onShot, shots, sleep }: Run,
): Promise<FireOutcome> {
  if (cancelled()) return 'stopped';

  if (socket.getMode() || socket.isLineCheckMode) throw new Error('busy');

  if (
    !shots.length ||
    shots.length > 2 ||
    shots.some(
      ({ n, p }) => (n !== 1 && n !== 3) || p.length !== 2 || p.some((v) => !Number.isFinite(v) || v < 0 || v > 1),
    )
  ) {
    throw new Error('plan');
  }

  const {
    device_status: { st_id: status },
  } = await socket.report();

  if (cancelled()) return 'stopped';

  if (status === ABORTED || status === COMPLETED) await socket.quit();
  else if (status !== IDLE) throw new Error('busy');

  if ((await socket.deviceDetailInfo()).head_type !== '0') throw new Error('head');

  const covers = await readIdle(socket);

  onCovers(covers);

  if (anyCoverOpen(covers)) return 'interrupted';

  if (cancelled()) return 'stopped';

  let from = { x: 0, y: 30 };
  const move = async (to: typeof from) => {
    await raw(socket, `G1F15000X${to.x.toFixed(3)}Y${to.y.toFixed(3)}`);

    // FLUX Go RawMode.moveTo, with the beamo II axis caps and settling margin.
    const dx = Math.abs(to.x - from.x);
    const dy = Math.abs(to.y - from.y);
    const minutes = Math.max(dx / 45000, dy / 6000, Math.hypot(dx, dy) / 15000);

    await sleep(Math.ceil(minutes * 60000 * 1.2) + 100);
    from = to;
  };
  const check = async (): Promise<FireOutcome | undefined> => {
    if (cancelled()) return 'stopped';

    const reading = await readRaw(socket);

    onCovers(reading);

    if (anyCoverOpen(reading)) return 'interrupted';

    if (cancelled()) return 'stopped';

    return undefined;
  };

  let pumping = false;

  try {
    const reply = await socket.enterRawMode();

    if (
      socket.getMode() !== 'raw' ||
      !reply ||
      typeof reply !== 'object' ||
      !('status' in reply) ||
      reply.status !== 'ok' ||
      !('task' in reply) ||
      reply.task !== 'raw'
    ) {
      throw new Error('raw');
    }

    if (cancelled()) return 'stopped';

    await raw(socket, 'M5');

    let halt = await check();

    if (halt) return halt;

    pumping = true;
    await raw(socket, 'M136P1');
    await raw(socket, 'M137P36');
    halt = await check();

    if (halt) return halt;

    await raw(socket, '$H');
    await raw(socket, 'G90');
    for (const [i, shot] of shots.entries()) {
      halt = await check();

      if (halt) return halt;

      await move(toMachine(shot.p));
      for (let k = 1; k <= shot.n; k++) {
        halt = await check();

        if (halt) return halt;

        if ((await raw(socket, 'M137P7')).some((line) => /no laser/i.test(line))) return 'interrupted';

        await sleep(pulseRestMs(k));
      }
      onShot(i);
    }
    halt = await check();

    if (halt) return halt;

    await move(toMachine(POSITIONS.park));

    return cancelled() ? 'stopped' : 'done';
  } finally {
    await cleanup(socket, pumping);
  }
}

export function opticalMachine(socket: IControlSocket, current: () => boolean): OpticalMachine {
  let running = false;
  let stopped = false;
  let epoch = 0;
  let send: CoverListener | undefined;
  const unavailable = () => !current() || document.hidden || !send;

  return {
    async fire(shots, onShot) {
      if (running || unavailable()) return 'stopped';

      running = true;
      stopped = false;
      epoch++;
      try {
        return await socket.addTask(() =>
          runCheck(socket, {
            cancelled: () => stopped || unavailable(),
            onCovers: (reading) => send?.(reading),
            onShot,
            shots,
            sleep: wait,
          }),
        );
      } catch (error) {
        send?.(null);
        throw error;
      } finally {
        running = false;
      }
    },
    stop() {
      stopped = true;
    },
    watchCovers(listener) {
      send = listener;

      let timer: ReturnType<typeof setTimeout>;
      const poll = async () => {
        if (send !== listener) return;

        const version = epoch;

        if (!running) {
          try {
            if (unavailable() || socket.getMode() || socket.hasPendingTasks) {
              listener(null, !current() ? 'offline' : undefined);
            } else {
              const reading = await socket.addTask(() => readIdle(socket));

              if (version === epoch && send === listener) listener(unavailable() ? null : reading);
            }
          } catch (error) {
            if (version === epoch && send === listener) {
              const unsupported = error instanceof UnsupportedSensorsError;

              listener(null, unsupported ? 'unsupported' : 'offline');

              // Old firmware cannot supply this reading. Wait for an explicit reconnect.
              if (unsupported) return;
            }
          }
        }

        if (send === listener) timer = setTimeout(poll, 500);
      };
      const hide = () => {
        if (document.hidden) {
          stopped = true;
          epoch++;
          listener(null);
        }
      };

      document.addEventListener('visibilitychange', hide);
      void poll();

      return () => {
        send = undefined;
        stopped = true;
        epoch++;
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', hide);
      };
    },
  };
}
