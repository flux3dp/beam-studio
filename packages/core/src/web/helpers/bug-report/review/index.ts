import { MAX_TEXT_BYTES } from '../limits';

import { field, findIssues, parseText, record } from './parse';
import { openZip, ReviewError } from './zip';

interface Firmware {
  bytes: number;
  name: string;
  reason: string;
  status: string;
}

const finish = (report: ReturnType<typeof parseText>, firmware: Firmware[] = []) => ({
  ...report,
  firmware,
  issues: findIssues(report.logs),
});

export async function readReport(file: File, signal?: AbortSignal) {
  if (signal?.aborted) throw new ReviewError();

  if (/\.txt$/i.test(file.name)) {
    if (file.size > MAX_TEXT_BYTES) throw new ReviewError('limit');

    const text = await file.text();

    if (signal?.aborted) throw new ReviewError();

    return finish(parseText(text));
  }

  const zip = await openZip(file, signal);
  const metadata = zip.get('manifest.json');

  if (!metadata) {
    const candidates = [...zip.keys()].filter((name) => /\.txt$/i.test(name));

    if (candidates.length !== 1 || [...zip.keys()].some((name) => /(?:^|\/)manifest\.json$/i.test(name))) {
      throw new ReviewError();
    }

    return finish(parseText(await zip.get(candidates[0])!.read()));
  }

  const manifest = record(JSON.parse(await metadata.read()));

  if (manifest.format !== 'beam-studio-bug-report') throw new ReviewError();

  if (manifest.version !== 2) throw new ReviewError('unsupported');

  const payload = zip.get('bug_report.txt');

  if (!payload || !Array.isArray(manifest.firmware) || manifest.firmware.length > 32) throw new ReviewError();

  const report = parseText(await payload.read(), manifest);
  const firmware: Firmware[] = [];
  const seen = new Set<string>();

  for (const item of manifest.firmware) {
    const { bytes, name, reason, status } = record(item);

    if (typeof name !== 'string' || !/^[a-z0-9_-]{1,96}\.log$/i.test(name) || seen.has(name)) throw new ReviewError();

    seen.add(name);

    const path = 'firmware/' + name;
    const entry = zip.get(path);
    const saved = status === 'saved';
    const available = saved && entry && (bytes == null || bytes === entry.size);

    if (available) report.logs.set(path, await entry.read());

    firmware.push({
      bytes: available ? entry.size : 0,
      name,
      reason: saved && !available ? 'missing' : field(reason),
      status: saved && !available ? 'failed' : field(status),
    });
  }

  return finish(report, firmware);
}

export type Report = Awaited<ReturnType<typeof readReport>>;
