import JSZip from 'jszip';

import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import { getOS } from '@core/helpers/getOS';
import { getWebBuildDate } from '@core/helpers/getWebBuildDate';
import { getActiveLang } from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import { revision, wasmVersion } from '@core/helpers/svg-preprocessing/revision';
import os from '@core/implementations/os';
import store from '@core/implementations/storage';

import { collectFirmware, firmwareNames, type Selection } from './firmware';
import { snapshotProgress } from './jobProgress';
import { MAX_FIRMWARE_BYTES, MAX_LOG_BYTES, MAX_MANIFEST_BYTES } from './limits';
import { cleanText } from './redact';
import { recentOperations } from './trace';

const snapshot = (): null | Selection => {
  const device = TopBarController.getSelectedDevice();

  if (!device) return null;

  const { addr, alive, ipaddr, model, source, st_id, uuid, version } = device;

  return { alive, ipaddr: ipaddr || addr, model, source, st_id, uuid, version };
};

const systemInfo = async () => {
  const basic = {
    logicalCores: navigator.hardwareConcurrency || undefined,
    os: getOS(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    userAgent: navigator.userAgent,
  };

  if (isWeb()) {
    return { ...basic, estimatedMemoryGiB: (navigator as Navigator & { deviceMemory?: number }).deviceMemory };
  }

  let ips: string[] | undefined;

  try {
    const addresses = Object.values(os.networkInterfaces())
      .flat()
      .filter((entry) => entry && !entry.internal);

    ips = [...new Set(addresses.map(({ address }) => address))];
  } catch {
    // Interfaces can disappear while collecting diagnostics.
  }

  const hardware = await os.diagnostics?.().catch(() => undefined);

  return { ...basic, arch: os.arch(), ...hardware, ips, release: os.release() };
};

export async function createArchive(
  report: string,
  progress: (name: string, percentage: number) => void,
): Promise<Blob> {
  const zip = new JSZip();
  const device = snapshot();
  const createdAt = new Date().toISOString();
  const preferences = store.get('beambox-preference');
  const jobProgress = (preferences?.work_manager_max_files ?? 30) > 0 ? snapshotProgress(device?.uuid) : undefined;
  const engine = { events: recentOperations(), preference: preferences?.['path-engine'] };
  const app = {
    language: getActiveLang(),
    platform: isWeb() ? 'web' : 'desktop',
    swiftrayVersion: swiftrayClient.version,
    version: isWeb() ? getWebBuildDate() : (window as Window & { FLUX?: { version?: string } }).FLUX?.version,
    wasmRevision: revision,
    wasmVersion,
  };

  let available = MAX_FIRMWARE_BYTES;
  let pending = device ? firmwareNames(device.version).length : 0;
  const system = systemInfo().catch(() => ({}));
  const firmware = await collectFirmware(
    device,
    async (name, blob) => {
      // Keep the latest lines when an unusually large firmware log exceeds the reader's budget.
      const limit = Math.min(available - (pending - 1) * 1024 * 1024, MAX_LOG_BYTES);

      pending -= 1;

      if (!limit) return { name, reason: 'size-limit', status: 'skipped' };

      const raw = await blob.slice(-limit).text();
      const encoded = new TextEncoder().encode(cleanText(raw));
      const bytes = encoded.subarray(Math.max(0, encoded.length - limit));

      available -= bytes.length;
      zip.file('firmware/' + name, new Uint8Array(bytes));

      return {
        bytes: bytes.length,
        name,
        reason: blob.size > limit || encoded.length > limit ? 'truncated' : undefined,
        status: 'saved',
      };
    },
    progress,
  );

  const manifest = {
    app,
    createdAt,
    device,
    engine,
    firmware,
    format: 'beam-studio-bug-report',
    jobProgress,
    system: await system,
    version: 2,
  };

  const json = JSON.stringify(manifest, (_key, value) =>
    typeof value === 'string' ? cleanText(value).slice(0, 2048) : value,
  );

  if (new Blob([json]).size > MAX_MANIFEST_BYTES) throw new Error('Diagnostics metadata too large');

  zip.file('manifest.json', json);
  zip.file('bug_report.txt', report);

  return zip.generateAsync({ compression: 'DEFLATE', compressionOptions: { level: 3 }, type: 'blob' });
}
