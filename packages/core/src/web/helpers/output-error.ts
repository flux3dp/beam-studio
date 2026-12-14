/**
 * output error log
 */
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { getPrintAndCutReport } from '@core/app/components/dialogs/PrintAndCut/utils/align/alignLog';
import alertConstants from '@core/app/constants/alert-constants';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import { MAX_TEXT_BYTES } from '@core/helpers/bug-report/limits';
import { cleanText, hideCredentials, secretKey } from '@core/helpers/bug-report/redact';
import { SCRUBBED_STORAGE_KEYS, scrubReport } from '@core/helpers/error-report/scrub';
import { getOS } from '@core/helpers/getOS';
import isWeb from '@core/helpers/is-web';
import Logger from '@core/helpers/logger';
import browser from '@core/implementations/browser';
import dialog from '@core/implementations/dialog';
import fs from '@core/implementations/fileSystem';
import os from '@core/implementations/os';
import store from '@core/implementations/storage';
import type { StorageKey } from '@core/interfaces/IStorage';

import i18n from './i18n';

const TRUNCATED_MARKER = '[... truncated for upload ...]\n';

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** The user-chosen machine name is personal; the model is what diagnostics need. */
const anonymizeDiscover = (discover: '' | Array<Record<string, { model: string }>>) =>
  discover
    ? discover.map((deviceMap) =>
        Object.fromEntries(
          Object.entries(deviceMap).map(([uuid, device]) => [uuid, { ...device, name: device.model }]),
        ),
      )
    : discover;

interface GetOutputOptions {
  /** embed captured images (print-and-cut failure photo); off for automatic uploads, which the user did not explicitly send */
  includeImages?: boolean;
  /** Extra precautions for the user-initiated export. Independent of automatic upload consent. */
  manual?: boolean;
  /**
   * cap on the joined report text; the fluxghost backend log absorbs the cut (oldest lines dropped)
   * because every other section is already bounded by its logger. Unlimited when undefined.
   */
  maxLength?: number;
  /**
   * automatic-upload mode (docs/prd/error-report-upload §7.2): drop storage keys that embed user
   * paths, replace machine names with the model, and rewrite home directories to `~` in the whole text.
   * Manual export has a separate, explicit collector and never enables automatic submission.
   */
  scrub?: boolean;
}

/** fluxghost log section, trimmed to `budget` characters (header included) when one is given */
const backendSection = (budget?: number): string[] => {
  const header = '\n\n======::backend::======\n';

  if (!window.FLUX.logFile) return [header, 'Not available\n'];

  try {
    const buf = String(fs.readFile(window.FLUX.logFile, 'utf8'));

    if (budget === undefined || header.length + buf.length <= budget) return [header, buf];

    const keep = Math.max(0, budget - header.length - TRUNCATED_MARKER.length);

    return [header, TRUNCATED_MARKER, buf.slice(buf.length - keep)];
  } catch (err) {
    return [header, `Open backend log failed: ${err}\n`];
  }
};

const getOutput = ({
  includeImages = true,
  manual = false,
  maxLength,
  scrub = false,
}: GetOutputOptions = {}): string[] => {
  const output: string[] = [];
  const replacer = manual ? hideCredentials : undefined;
  const logger = Logger('');
  let allLog = logger.getAll();
  const reportInfo = {
    discoverDeviceList: scrub || manual ? anonymizeDiscover(allLog.discover || '') : allLog.discover || '',
    general: allLog.generic || '',
    localStorage: {},
    swiftray: allLog.swiftray || '',
    ws: allLog.websocket || '',
  };

  allLog = null;

  if (window.electron) {
    output.push('======::os::======\n');
    output.push(`OS: ${getOS()}\nARCH: ${os.arch()}\nRELEASE: ${os.release()}\n`);
    output.push(`USER-AGENT: ${navigator.userAgent}\n`);
  }

  output.push('\n\n======::devices::======\n');
  output.push(JSON.stringify(reportInfo.discoverDeviceList, replacer, 2));

  // the backend section is inserted here once the rest of the report has been measured
  const backendAt = output.length;

  output.push('\n\n======::ws::======\n');
  output.push(JSON.stringify(reportInfo.ws, replacer, 2));

  output.push('\n\n======::swiftray::======\n');
  output.push(`swiftray version: ${swiftrayClient.version}\n`);
  output.push(JSON.stringify(reportInfo.swiftray, replacer, 2));

  output.push('\n\n======::storage::======\n');

  const keys = Object.keys(store.getStore()) as StorageKey[];

  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];

    if (manual && key === 'auto-save-config') {
      const config = store.get('auto-save-config');

      if (config) {
        const { enabled, fileNumber, timeInterval } = config;

        output.push('auto-save-config=' + JSON.stringify({ enabled, fileNumber, timeInterval }) + '\n\n');
      }

      continue;
    }

    if ((scrub || manual) && SCRUBBED_STORAGE_KEYS.includes(key)) continue;

    let value = store.get(key);

    if (key === 'flux-rsa-key' || (manual && secretKey.test(key))) value = '[hidden]';

    output.push(`${key}=${typeof value === 'object' ? JSON.stringify(value, replacer) : value}\n\n`);
  }

  output.push('\n\n======::generic::======\n');
  output.push(JSON.stringify(reportInfo.general, replacer, 2));

  output.push('\n\n======::print-and-cut::======\n');
  output.push(getPrintAndCutReport({ includeImage: includeImages && !manual }));

  // scrubReport only shortens, so measuring before it keeps the cap an upper bound
  const budget = maxLength === undefined ? undefined : maxLength - output.join('').length;

  output.splice(backendAt, 0, ...backendSection(budget));

  // one pass over the joined text catches paths from every section, including ones added later
  if (manual) return [output.map(cleanText).join('').replace(TRUNCATED_MARKER, '[... truncated for archive ...]\n')];

  return scrub ? [scrubReport(output.join(''))] : output;
};

const chooseFormat = () =>
  new Promise<'txt' | 'zip' | null>((resolve) => {
    const { lang } = i18n;

    alertCaller.popUp({
      buttons: [
        { isDismiss: true, label: lang.alert.cancel, onClick: () => resolve(null) },
        { label: 'TXT', onClick: () => resolve('txt') },
        { autoFocus: true, className: 'primary', label: 'ZIP', onClick: () => resolve('zip') },
      ],
      caption: lang.topbar.menu.bug_report,
      message: lang.error_report.archive_notice,
      onClose: () => resolve(null),
    });
  });

const manualReport = () => {
  const maxBytes = MAX_TEXT_BYTES;
  const report = getOutput({ manual: true, maxLength: maxBytes })[0];

  if (new Blob([report]).size <= maxBytes) return report;

  // Preserve settings when a multi-byte backend log exceeds the archive budget.
  const short = getOutput({ includeImages: false, manual: true, maxLength: Math.floor(maxBytes / 3) })[0];

  if (new Blob([short]).size <= maxBytes) return short;

  return (
    new TextDecoder().decode(new TextEncoder().encode(short).subarray(0, maxBytes - 100)) + '\n[... truncated ...]'
  );
};

export default {
  downloadErrorLog: async (): Promise<void> => {
    console.log('Output error log');

    const { lang } = i18n;
    let filename: string;

    try {
      const extension = await chooseFormat();

      if (!extension) return;

      const fileName = 'bug_report_' + Math.floor(Date.now() / 1000) + '.' + extension;
      const getContent = async () => {
        const report = manualReport();

        if (extension === 'txt') return report;

        const id = 'manual-bug-report';
        const message = lang.error_report.archive_progress;

        void progressCaller.openSteppingProgress({ id, message });
        try {
          const { createArchive } = await import('./bug-report/archive');

          const result = await createArchive(report, (name, percentage) =>
            progressCaller.update(id, { message: message + ' · ' + name, percentage }),
          );

          progressCaller.update(id, { message, percentage: 100 });

          return result;
        } finally {
          progressCaller.popById(id);
        }
      };
      const savedPath = await dialog.writeFileDialog(getContent, lang.beambox.popup.bug_report, fileName, [
        { extensions: [extension], name: getOS() === 'MacOS' ? extension + ' (*.' + extension + ')' : extension },
      ]);

      if (isWeb()) {
        // web always resolves null after asking the browser to download the suggested name
        filename = fileName;
      } else {
        // desktop resolves null when the user cancels the save dialog
        if (!savedPath) return;

        filename = savedPath.split(/[/\\]/).pop() || fileName;
      }
    } catch (error) {
      console.error('Failed to create the bug report file', error);
      alertCaller.popUpError({
        buttonLabels: [lang.alert.close],
        buttonType: alertConstants.CUSTOM,
        callbacks: () => {},
        message: lang.error_report.manual_file_failed,
      });

      return;
    }

    const message = isWeb() ? lang.error_report.manual_download_requested : lang.error_report.manual_file_saved;

    alertCaller.popUp({
      buttonLabels: [lang.alert.close, lang.welcome_page.help_center.submit_request],
      buttonType: alertConstants.CUSTOM,
      callbacks: [() => {}, () => browser.open(lang.topbar.menu.link.contact_us)],
      caption: lang.topbar.menu.bug_report,
      // Alert renders string messages as HTML; the file name is user-chosen text
      message: sprintf(message, { filename: escapeHtml(filename) }),
      primaryButtonIndex: 1,
    });
  },
  getOutput,
};
