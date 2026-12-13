import { EventEmitter } from 'eventemitter3';

import ExportFuncs from '@core/app/actions/beambox/export-funcs';
import type { SelectionResult } from '@core/app/constants/connection-constants';
import { DeviceOperationEvents } from '@core/app/constants/deviceEvents';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { importBvgString } from '@core/app/svgedit/operations/import/importBvg';
import { discoverManager } from '@core/helpers/api/discover';
import svgLaserParser from '@core/helpers/api/svg-laser-parser';
import DeviceMaster from '@core/helpers/device-master';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { stageDispatch } from '@core/helpers/job-history/capture';
import { bindDispatchTarget, targetChange } from '@core/helpers/job-history/dispatchTarget';
import { tryLaunch } from '@core/helpers/job-history/locks';
import { beginRun as beginMaintenanceRun } from '@core/helpers/maintenance/runTracker';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { IWrappedTaskFile } from '@core/interfaces/IWrappedFile';

const deviceEventEmitter = eventEmitterFactory.createEventEmitter('device');

interface Calculation {
  bytes: Blob;
  timeCost: number;
}

interface ParserSession {
  interrupt?: (error: unknown) => void;
  model: WorkAreaModel;
  parser: ReturnType<typeof svgLaserParser>;
}

// Both import and export temporarily change the same live canvas.
let preparingCanvas = Promise.resolve();

const prepareBvg = (bvg: string, isCurrent: () => boolean) => {
  const prepared = preparingCanvas.then(async () => {
    if (!isCurrent()) return;

    if (!(await importBvgString(bvg))) throw new Error('Unable to load BVG');

    if (!isCurrent()) return;

    return ExportFuncs.prepareFileWrappedFromSvgStringAndThumbnail();
  });

  // A failed import must not block later loads or retain the previous file.
  preparingCanvas = prepared.then(
    () => {},
    () => {},
  );

  return prepared;
};

const MACHINE_STATUS = {
  '-17': 'Cartridge IO Mode',
  '-10': 'Maintain mode',
  '-2': 'Scanning',
  '-1': 'Maintaining',
  0: 'Idle',
  1: 'Initiating',
  2: 'ST_TRANSFORM',
  4: 'Starting',
  6: 'Resuming',
  16: 'Working',
  18: 'Resuming',
  32: 'Paused',
  36: 'Paused',
  38: 'Pausing',
  48: 'Paused',
  50: 'Pausing',
  64: 'Completed',
  66: 'Completing',
  68: 'Preparing',
  128: 'Aborted',
  UNKNOWN: 'Unknown',
};

// Core
export default window['EasyManipulator'] = class EasyManipulator extends EventEmitter {
  private machines: IDeviceInfo[] = [];

  private isWorking = false;

  private device?: IDeviceInfo;

  private selection = 0;

  private checkDiscovery?: (cancelled?: boolean) => void;

  private connecting?: Promise<SelectionResult>;

  private preparation = 0;

  private file?: IWrappedTaskFile;

  private session?: ParserSession;

  private task?: { bytes: Blob; model: WorkAreaModel };

  constructor() {
    super();
    discoverManager.register('easy-manipulator', (machines) => {
      this.machines = Object.values(machines).filter((m) => m.model.startsWith('fb'));
      this.checkDiscovery?.();

      if (!this.device) return;

      const device = this.machines.find((m) => m.uuid === this.device?.uuid);

      if (!device) return;

      this.setDevice(device);

      if (this.isWorking && device.st_id === 64) {
        this.isWorking = false;
        this.emit('DONE');

        // A synchronous DONE listener may have started another selection.
        if (this.device === device && !targetChange(device, DeviceMaster.currentDevice?.info)) this.quit();
      }
    });
  }

  private setDevice = (device: IDeviceInfo) => {
    this.device = device;

    if (this.task?.model !== device.model) this.task = undefined;
  };

  addEventListener(event: string, listener: (...args: any[]) => void) {
    this.addListener(event, listener);
  }

  removeEventListener(event: string, listener: (...args: any[]) => void) {
    this.removeListener(event, listener);
  }

  private findMachine = (machineName: string) =>
    new Promise<IDeviceInfo | undefined>((resolve) => {
      const finish = (device?: IDeviceInfo) => {
        window.clearTimeout(timer);
        this.checkDiscovery = undefined;
        resolve(device);
      };
      const timer = window.setTimeout(finish, 3000);

      this.checkDiscovery = (cancelled) => {
        const device = this.machines.find((m) => m.name === machineName);

        if (cancelled || device) finish(device);
      };
      this.checkDiscovery();
    });

  async selectMachine(machineName: string) {
    const selection = ++this.selection;

    this.checkDiscovery?.(true);
    this.device = undefined;
    this.isWorking = false;

    // DeviceMaster.select changes a shared connection and cannot be cancelled by a timer.
    // Let a pending connection finish before handing the newest selection to it.
    if (this.connecting) await Promise.allSettled([this.connecting]);

    if (selection !== this.selection) return false;

    const device = await this.findMachine(machineName);
    const message = `Unable to select device: ${machineName}`;

    if (selection !== this.selection) return false;

    if (!device) {
      this.emit('ERROR', { detail: { error: message } });

      return false;
    }

    let result: SelectionResult;

    try {
      this.connecting = DeviceMaster.select(device);
      result = await this.connecting;
    } catch (error) {
      if (selection === this.selection) this.emit('ERROR', { detail: { error } });

      return false;
    } finally {
      this.connecting = undefined;
    }

    if (selection !== this.selection) return false;

    const latest = this.machines.find((m) => m.uuid === device.uuid) ?? device;

    if (!result.success || targetChange(device, latest) || targetChange(device, DeviceMaster.currentDevice?.info)) {
      this.emit('ERROR', { detail: { error: result.error ?? message } });

      return false;
    }

    this.setDevice(latest);
    this.isWorking = latest.st_id === 16;

    return true;
  }

  private getModel = () => this.device?.model ?? useDocumentStore.getState().workarea;

  private disposeParser = (error?: unknown) => {
    const session = this.session;

    this.session = undefined;
    session?.interrupt?.(error);
    session?.parser.dispose();
  };

  // Ghost keeps the file and a single response handler on the socket. Reuse only an
  // idle socket with this file and model. A late response must never reach a new command.
  private prepareTask = async (file: IWrappedTaskFile, model: WorkAreaModel, calculate: boolean) => {
    if (this.session?.interrupt || this.session?.model !== model) this.disposeParser();

    const reuse = this.session;

    if (!this.session) {
      const parser = svgLaserParser({
        onFatal: (error) => {
          if (this.session?.parser === parser) this.disposeParser(error);
        },
        type: 'svgeditor',
      });

      this.session = { model, parser };
    }

    const session = this.session;
    const interrupted = new Promise<never>((_, reject) => {
      session.interrupt = reject;
    });

    const run = async () => {
      if (!reuse) {
        const { message, res } = await session.parser.uploadToSvgeditorAPI(file, {
          engraveDpi: useGlobalPreferenceStore.getState().engrave_dpi,
          model,
        });

        if (!res) throw message ?? new Error('Unable to upload BVG');
      }

      if (!calculate || session !== this.session) return;

      return new Promise<Calculation>((resolve, reject) => {
        const request = session.parser.getTaskCode([], {
          codeType: 'fcode',
          fileMode: '-f',
          model,
          onError: reject,
          onFinished: (bytes, timeCost) => resolve({ bytes, timeCost }),
        });

        request.catch(reject);
      });
    };

    try {
      return await Promise.race([run(), interrupted]);
    } catch (error) {
      if (this.session === session) this.disposeParser(error);

      throw error;
    } finally {
      session.interrupt = undefined;
    }
  };

  async loadBVG(bvgString: string) {
    const preparation = ++this.preparation;
    const isCurrent = () => preparation === this.preparation;

    this.task = undefined;
    this.file = undefined;
    this.disposeParser();

    try {
      const prepared = await prepareBvg(bvgString, isCurrent);

      if (!prepared || !isCurrent()) return false;

      await this.prepareTask(prepared.uploadFile, this.getModel(), false);

      if (!isCurrent()) return false;

      this.file = prepared.uploadFile;
    } catch (error) {
      if (isCurrent()) this.emit('ERROR', { detail: { error } });

      return false;
    }

    this.emit('LOAD');

    return true;
  }

  async calculate() {
    const failed = { success: false, timeCost: 0 };

    if (!this.file) {
      this.emit('ERROR', { detail: { error: 'No BVG loaded' } });

      return failed;
    }

    const preparation = ++this.preparation;
    const model = this.getModel();

    this.task = undefined;

    let result: Calculation | undefined;

    try {
      result = await this.prepareTask(this.file, model, true);
    } catch (error) {
      if (preparation === this.preparation) this.emit('ERROR', { detail: { error } });

      return failed;
    }

    if (!result || preparation !== this.preparation) return failed;

    if (model !== this.getModel()) {
      this.emit('ERROR', { detail: { error: 'Machine model changed' } });

      return failed;
    }

    const { bytes, timeCost } = result;

    // CALCULATED listeners can synchronously call start().
    this.task = { bytes, model };
    this.emit('CALCULATED', { detail: { fileTimeCost: timeCost, taskCodeBlob: bytes } });

    return { success: true, timeCost };
  }

  async start() {
    if (!this.device) {
      const error = 'No Machine Selected';

      this.emit('ERROR', { detail: { error } });

      return false;
    }

    if (this.task?.model !== this.device.model) {
      const error = 'No Calculated Task';

      this.emit('ERROR', { detail: { error } });

      return false;
    }

    const device = { ...this.device };
    const { bytes } = this.task;
    const targetChanged = bindDispatchTarget(device, () => this.device);
    const isCurrent = () => !targetChanged();

    try {
      const { acquired } = await tryLaunch(device, async () => {
        if (!isCurrent()) throw new Error('Machine selection changed');

        const dispatch = await stageDispatch({ bytes, device, kind: 'job', name: '', origin: 'api' });

        try {
          if (!isCurrent()) throw new Error('Machine selection changed');

          await DeviceMaster.go(
            bytes,
            (progress) => this.emit('UPLOADING', { detail: { progress } }),
            undefined,
            undefined,
            isCurrent,
          );
        } catch (error) {
          await dispatch.fail(error);
          throw error;
        }

        void dispatch.accept();

        if (isCurrent()) this.isWorking = true;

        beginMaintenanceRun(device);
        deviceEventEmitter.emit(DeviceOperationEvents.JobStarted, device);
      });

      if (!acquired) throw new Error('Machine is busy');

      return true;
    } catch (error) {
      this.emit('ERROR', { detail: { error } });

      return false;
    }
  }

  private canControl = () => {
    if (this.device && !targetChange(this.device, DeviceMaster.currentDevice?.info)) return true;

    this.emit('ERROR', { detail: { error: 'No Machine Selected' } });

    return false;
  };

  pause() {
    if (!this.canControl()) return false;

    DeviceMaster.pause();

    return true;
  }

  resume() {
    if (!this.canControl()) return false;

    DeviceMaster.resume();

    return true;
  }

  abort() {
    if (!this.canControl()) return false;

    this.isWorking = false;
    DeviceMaster.stop();
    DeviceMaster.quit();

    return true;
  }

  quit() {
    if (!this.canControl()) return false;

    DeviceMaster.quit();

    return true;
  }

  kick() {
    if (!this.canControl()) return false;

    DeviceMaster.kick();

    return true;
  }

  getStatus() {
    if (!this.device) {
      const error = 'No Machine Selected';

      this.emit('ERROR', { detail: { error } });

      return false;
    }

    const { st_id: id, st_prog: prog } = this.device;

    return { progress: prog, state: MACHINE_STATUS[id] };
  }
};
