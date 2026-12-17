import { readJobProgress } from '../jobProgress';
import { cleanText, hideCredentials, secretKey } from '../redact';

import { ReviewError } from './zip';

export const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

export const field = (value: unknown) => {
  if (typeof value === 'string' && !/^(?:undefined|null)$/i.test(value)) return value.slice(0, 2048);

  if (typeof value === 'number' && Number.isFinite(value)) return String(value);

  return '';
};

const list = (value: unknown) =>
  Array.isArray(value) ? value.map(field).filter(Boolean).join(', ').slice(0, 4096) : '';
const gib = (value: unknown) =>
  typeof value === 'number' && value >= 0 ? (value / 1024 ** 3).toFixed(2) + ' GiB' : '';

// Optional legacy sections can be incomplete. Keep their text even if structured decoding fails.
const json = (value = ''): unknown => {
  if (value.length > 2 * 1024 * 1024) return;

  try {
    return JSON.parse(value);
  } catch {
    return;
  }
};

function sections(text: string) {
  const result = new Map<string, string>();
  const header = /^======::(os|devices|backend|ws|swiftray|storage|generic|print-and-cut)::======[ \t]*$/gim;
  let start = 0;
  let name = '';

  for (const match of text.matchAll(header)) {
    if (name) result.set(name, text.slice(start, match.index).trim());
    else if (text.slice(0, match.index).trim()) throw new ReviewError();

    name = match[1].toLowerCase();

    if (result.has(name)) throw new ReviewError();

    start = match.index + match[0].length;
  }

  if (name) result.set(name, text.slice(start).trim());

  if (result.size < 2 || !(result.has('storage') || (result.has('devices') && result.has('backend')))) {
    throw new ReviewError();
  }

  return result;
}

function settings(text = '') {
  const rows = new Map<string, string>();
  let key = '';
  let start = 0;
  const save = (end: number) => {
    if (!key) return;

    const raw = text.slice(start, end).trim();

    if (secretKey.test(key)) {
      rows.set(key, '[hidden]');
    } else if (raw.startsWith('{') || raw.startsWith('[')) {
      const data = json(raw);

      try {
        // No indentation here. Maliciously deep JSON must not expand quadratically.
        rows.set(key, data ? JSON.stringify(data, hideCredentials) : cleanText(raw));
      } catch {
        rows.set(key, cleanText(raw));
      }
    } else {
      rows.set(key, raw);
    }
  };

  for (const match of text.matchAll(/^([\w.-]{1,160})=/gm)) {
    save(match.index);

    if (rows.size >= 4096 || rows.has(match[1])) throw new ReviewError();

    key = match[1];
    start = match.index + match[0].length;
  }
  save(text.length);

  return rows;
}

function deviceInfo(data: unknown) {
  const device = record(data);

  return {
    alive: typeof device.alive === 'boolean' ? device.alive : undefined,
    ip: field(device.ipaddr) || field(device.addr),
    model: field(device.model),
    source: field(device.source),
    state: field(device.st_id),
    uuid: field(device.uuid),
    version: field(device.version),
  };
}

function discoveredDevices(data: unknown) {
  const found = new Map<string, ReturnType<typeof deviceInfo>>();

  for (const batch of Array.isArray(data) ? data : [data]) {
    for (const [id, device] of Object.entries(record(batch))) {
      const info = deviceInfo(device);

      if (info.model) found.set(info.uuid || id, info);

      if (found.size > 128) throw new ReviewError('limit');
    }
  }

  return found;
}

// Seeing a version, device, preference or opened websocket is not evidence of conversion.
function inferCommands(ws: unknown, swift: unknown) {
  const hints = new Set<string>();

  if (Array.isArray(swift)) {
    for (const item of swift) {
      if (record(item).action === 'convert') hints.add('swiftray · action=convert');
    }
  }

  if (Array.isArray(ws)) {
    for (const item of ws) {
      const { log, url } = record(item);

      if (!field(url).includes('svgeditor') || !Array.isArray(log)) continue;

      for (const command of log) {
        const sent = /^> (go|g2f|divide_svg(?:_by_layer)?|svgeditor_upload|upload_plain_svg)\b/.exec(field(command));

        if (sent) hints.add('fluxghost · ws > ' + sent[1]);
      }
    }
  }

  return [...hints];
}

export interface Issue {
  count: number;
  detail: string;
  source: string;
  type: string;
}

// Keep the most recent example per source and class. Repeated transport errors
// otherwise bury the exception at the end of a Python traceback.
export function findIssues(logs: Map<string, string>) {
  const issues = new Map<string, Issue>();

  for (const [source, text] of logs) {
    let trace = -1;

    for (const match of text.matchAll(
      /^(?:Traceback \(most recent call last\):|(?:[\w.]{1,120}\.)?([A-Za-z_][\w]{0,96})(?=:|$))/gm,
    )) {
      if (!match[1]) {
        trace = match.index;
        continue;
      }

      const type = match[1];

      if (trace < 0 && !/(?:Error|Exception|Failure|Timeout)$/.test(type)) continue;

      const key = source + '/' + type;
      const count = (issues.get(key)?.count ?? 0) + 1;
      const end = match.index + 1024;
      const snippet = text.slice(match.index, end).split('\n', 1)[0];
      const context = trace < 0 ? '' : text.slice(Math.max(trace, match.index - 4096), match.index);

      if (issues.size < 100 || issues.has(key)) issues.set(key, { count, detail: context + snippet, source, type });

      trace = -1;
    }
  }

  const swiftray = json(logs.get('swiftray')?.replace(/^swiftray version:.*$/im, ''));

  if (Array.isArray(swiftray)) {
    for (const item of swiftray) {
      const result = record(record(item).result);
      const error = record(result.error);
      const detail = field(error.message) || field(result.error);

      if (result.success !== false || !detail) continue;

      const type = field(error.name) || 'Swiftray';
      const key = 'swiftray/' + type;
      const count = (issues.get(key)?.count ?? 0) + 1;

      if (issues.size < 100 || issues.has(key)) issues.set(key, { count, detail, source: 'swiftray', type });
    }
  }

  return [...issues.values()].sort((a, b) => b.count - a.count);
}

export function parseText(text: string, manifest?: Record<string, unknown>) {
  const logs = sections(text.replace(/\r\n?/g, '\n'));
  const storage = settings(logs.get('storage'));

  logs.delete('storage');

  const preferences = record(json(storage.get('beambox-preference')));
  const devices = discoveredDevices(json(logs.get('devices')));
  const os = new Map<string, string>();

  for (const match of (logs.get('os') ?? '').matchAll(/^(OS|ARCH|RELEASE|USER-AGENT):[ \t]*(.*)$/gm)) {
    os.set(match[1], field(match[2]));
  }

  const swift = logs.get('swiftray') ?? '';
  const swiftVersion = /^swiftray version:[ \t]*(.*)$/im.exec(swift);
  const app = record(manifest?.app);
  const system = record(manifest?.system);
  const engine = record(manifest?.engine);
  const events = (Array.isArray(engine.events) ? engine.events : []).slice(-30).map((item: unknown) => {
    const event = record(item);

    return {
      at: field(event.at),
      durationMs: field(event.durationMs),
      engine: field(event.engine),
      error: field(event.error),
      stage: field(event.stage),
      status: field(event.status),
    };
  });
  const selected = storage.get('selected-device') ?? '';
  const device = manifest ? (manifest.device ? deviceInfo(manifest.device) : undefined) : devices.get(selected);

  // Old WS logs may include a truncated PEM in a single escaped JSON string.
  // Redact per string so an absent END delimiter cannot swallow later commands.
  if (logs.has('ws')) {
    logs.set('ws', logs.get('ws')!.replace(/-----BEGIN [^"\n-]*PRIVATE KEY-----[^"\n]*/g, '[hidden]'));
  }

  if (logs.has('devices')) logs.set('devices', cleanText(logs.get('devices')!));

  return {
    app: {
      language: field(app.language) || field(storage.get('active-lang')),
      platform: field(app.platform),
      swiftray: field(app.swiftrayVersion) || field(swiftVersion?.[1]),
      version: field(app.version) || field(storage.get('last-installed-version')),
      wasm: [field(app.wasmVersion), field(app.wasmRevision)].filter(Boolean).join(' · '),
    },
    createdAt: field(manifest?.createdAt),
    device,
    devices: [...devices.values()],
    events,
    hints: events.length ? [] : inferCommands(json(logs.get('ws')), json(swift.slice(swiftVersion?.[0].length))),
    jobProgress: readJobProgress(manifest?.jobProgress),
    legacy: !manifest,
    logs,
    model: field(preferences.model),
    preference: field(engine.preference) || field(preferences['path-engine']),
    storage,
    system: {
      antivirus: list(system.antivirus),
      arch: field(system.arch) || os.get('ARCH'),
      cores: field(system.logicalCores),
      cpu: field(system.cpu),
      estimate: field(system.estimatedMemoryGiB),
      free: gib(system.freeMemoryBytes),
      ips: list(system.ips),
      memory: gib(system.totalMemoryBytes),
      os: field(system.os) || os.get('OS'),
      release: field(system.release) || os.get('RELEASE'),
      timezone: field(system.timezone),
      userAgent: field(system.userAgent) || os.get('USER-AGENT'),
      version: field(system.osVersion),
    },
    truncated: text.includes('[... truncated'),
    workarea: field(preferences.workarea),
  };
}
