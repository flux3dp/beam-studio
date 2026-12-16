import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import deviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';
import dialog from '@core/implementations/dialog';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

export type Destination = 'export' | 'start' | 'upload';
export type Scope = 'from' | 'whole';

export function taskFilename(elapsed?: string) {
  const source = currentFileManager.getName() || i18n.lang.topbar.untitled;
  const name = source
    .replace(/\.(?:beam|fc)$/i, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
  const suffix = elapsed ? '-' + elapsed.replace(/:/g, '-') : '';

  return (name || 'untitled') + suffix + '.fc';
}

export async function savePreviewFile(blob: Blob, name: string) {
  const lang = i18n.lang.topmenu.file;

  await dialog.writeFileDialog(() => blob, lang.save_fcode, name, [{ extensions: ['fc'], name: lang.fcode_files }]);
}

/** Store a copy using the dashboard file protocol. Never overwrite or run a job. */
export async function uploadPreviewFile(blob: Blob, name: string, device: IDeviceInfo, signal: AbortSignal) {
  const connection = deviceMaster.currentDevice;
  const control = connection?.control;
  const current = () =>
    !signal.aborted && connection?.info.uuid === device.uuid && deviceMaster.currentDevice?.control === control;

  if (signal.aborted) return;

  const key = 'preview.upload';
  const { popup } = i18n.lang.beambox;

  MessageCaller.openMessage({ content: popup.progress.uploading, key, level: MessageLevel.LOADING });

  try {
    if (!control || !current()) throw new Error('Machine changed');

    const directory = 'SD';
    const listing = await deviceMaster.ls(directory);

    if (listing.error || !Array.isArray(listing.files)) throw new Error('No file listing');

    const taken = new Set([...listing.files, ...(listing.directories ?? [])].map((item) => item.toLowerCase()));
    const base = name.replace(/[\s']/g, '_').slice(0, -3);
    let target = base + '.fc';

    for (let i = 2; taken.has(target.toLowerCase()); i++) target = base + '-' + i + '.fc';

    if (!current()) throw new Error('Machine changed');

    await deviceMaster.uploadToDirectory(blob, directory, target);

    MessageCaller.openMessage({
      content: popup.successfully_uploaded + ' · ' + target,
      duration: 3,
      key,
      level: MessageLevel.SUCCESS,
    });
  } catch {
    MessageCaller.openMessage({
      content: i18n.lang.beambox.ai_generate.upload.error,
      duration: 3,
      key,
      level: MessageLevel.ERROR,
    });
  }
}
