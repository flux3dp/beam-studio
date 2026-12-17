import childProcess from 'child_process';
import crypto from 'crypto';
import os from 'os';
import util from 'util';

import { match } from 'ts-pattern';

import type { IOperatingSystem } from '@core/interfaces/IOperatingSystem';

// ref: https://en.wikipedia.org/wiki/Darwin_(operating_system)#Release_history
// list to mac 11 because we support mac 11 and above
export const macKernelVersionMap = {
  '14.5.0': '10.10.5',
  '15.0.0': '10.11.0',
  '15.6.0': '10.11.6',
  '16.0.0': '10.12.0',
  '16.5.0': '10.12.4',
  '16.6.0': '10.12.6',
  '17.0.0': '10.13.0',
  '17.5.0': '10.13.4',
  '17.6.0': '10.13.5',
  '17.7.0': '10.13.6',
  '18.0.0': '10.14.0',
  '18.2.0': '10.14.1',
  '19.0.0': '10.15.0',
  '19.2.0': '10.15.2',
  '19.3.0': '10.15.3',
  '19.5.0': '10.15.5',
  '19.6.0': '10.15.6',
  '20.1.0': '11.0.0',
  '20.2.0': '11.1',
  '20.3.0': '11.2',
  '20.4.0': '11.3',
  '20.5.0': '11.4',
  '20.6.0': '11.5',
  '21.0.0': '12.0 beta 1',
  '21.0.1': '12.0',
  '21.1.0': '12.0.1',
  '21.2.0': '12.1',
  '21.3.0': '12.2',
  '21.4.0': '12.3',
  '21.5.0': '12.4',
  '21.6.0': '12.5',
  '22.0': '13.0 beta 1',
  '22.1.0': '13.0',
  '22.2.0': '13.1',
  '22.3.0': '13.2',
  '22.4.0': '13.3',
  '22.5.0': '13.4',
  '22.6.0': '13.5',
  '23.0.0': '14.0',
  '23.1.0': '14.1',
  '23.2.0': '14.2',
  '23.3.0': '14.3',
  '23.4.0': '14.4',
  '23.5.0': '14.5',
  '24.0.0': '15.0',
  '25.0.0': '26.0', // Thank you Apple
} as const;

export type MacKernelVersionMap = keyof typeof macKernelVersionMap;

const isMacOS15OrLater = (() => {
  try {
    if (os.type() !== 'Darwin') {
      return false;
    }

    const release = os.release();

    return Number.parseInt(release?.split('.')[0] || '0', 10) >= 24;
  } catch (e) {
    console.warn('Failed to determine macOS version:', e);

    return false;
  }
})();

// Same per-OS sources node-machine-id reads, inlined so no dependency and no rebuild
// (docs/prd/error-report-upload §7.1). Hashed so the raw hardware id never leaves the machine.
const MACHINE_ID_COMMANDS: Partial<Record<NodeJS.Platform, string>> = {
  darwin: 'ioreg -rd1 -c IOPlatformExpertDevice',
  linux: 'cat /var/lib/dbus/machine-id /etc/machine-id 2> /dev/null | head -n 1',
  win32: '%windir%\\System32\\REG.exe QUERY HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography /v MachineGuid',
};

const parseMachineId = (platform: NodeJS.Platform, raw: string): string =>
  match(platform)
    .with('darwin', () => raw.split('IOPlatformUUID')[1]?.split('\n')[0] ?? '')
    .with('win32', () => raw.split('REG_SZ')[1] ?? '')
    .otherwise(() => raw)
    .replace(/[="\s]/g, '')
    .toLowerCase();

const hashMachineId = (raw: string): string => {
  const id = parseMachineId(process.platform, raw);

  return id ? crypto.createHash('sha256').update(id).digest('hex') : '';
};

const machineIdCommand = MACHINE_ID_COMMANDS[process.platform];
let cachedMachineId: null | string = machineIdCommand ? null : '';

// Warm the cache off the renderer thread at startup (REG.exe can take seconds on a slow Windows
// box); the synchronous path below only runs if an error report beats it.
if (machineIdCommand) {
  childProcess.exec(machineIdCommand, { timeout: 2000 }, (error, stdout) => {
    if (cachedMachineId === null) cachedMachineId = error ? '' : hashMachineId(stdout);
  });
}

const machineId = (): string => {
  if (cachedMachineId !== null) return cachedMachineId;

  try {
    const raw = childProcess.execSync(machineIdCommand!, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000 });

    cachedMachineId = hashMachineId(raw.toString());
  } catch (e) {
    console.warn('Failed to read machine id:', e);
    cachedMachineId = '';
  }

  return cachedMachineId;
};

// Manual diagnostics only. Query the registered product names, without elevation or scanning processes.
const readAntivirusNames = async (): Promise<string[] | undefined> => {
  if (process.platform !== 'win32' || !process.env.SystemRoot) return undefined;

  try {
    const { stdout } = await util.promisify(childProcess.execFile)(
      process.env.SystemRoot + '\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct -ErrorAction Stop | Select-Object -ExpandProperty displayName',
      ],
      { maxBuffer: 16384, timeout: 2500, windowsHide: true },
    );

    return [
      ...new Set(
        stdout
          .split(/\r?\n/)
          .map((name) => name.trim())
          .filter(Boolean),
      ),
    ];
  } catch {
    return undefined;
  }
};

export default {
  arch: os.arch,
  diagnostics: async () => {
    const cpus = os.cpus();

    return {
      antivirus: await readAntivirusNames(),
      cpu: cpus[0]?.model,
      freeMemoryBytes: os.freemem(),
      logicalCores: cpus.length,
      osVersion: process.getSystemVersion?.() || os.version(),
      totalMemoryBytes: os.totalmem(),
    };
  },
  isMacOS15OrLater,
  machineId,
  networkInterfaces: os.networkInterfaces,
  process: {
    exec: util.promisify(childProcess.exec),
    execFile: util.promisify(childProcess.execFile),
    execSync: childProcess.execSync,
  },
  release: os.release,
  type: os.type,
} as IOperatingSystem;
