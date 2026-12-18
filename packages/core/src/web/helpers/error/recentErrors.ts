import type { GuideProgress } from '../troubleshooting/progress';

import { recentErrorsPrefix } from './recentErrorsKey';
import { type SupportEvent, validEvent } from './supportEvent';

// Use one key per occurrence so tabs cannot replace one another's history.
const prefix = recentErrorsPrefix + 'v1.';
const limit = 20;
const memory = new Map<string, SupportEvent>();
const changed = 'beam-recent-errors-changed';
const keys = () => Object.keys(localStorage).filter((key) => key.startsWith(prefix));
let sequence = 0;

function readEntries() {
  const entries = new Map(memory);

  for (const key of keys()) {
    try {
      const event: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');

      if (validEvent(event)) {
        entries.set(key, event);
      } else if (event && typeof event === 'object' && 'checks' in event) {
        // An updated flow may invalidate an old path. Keep the original incident.
        const { checks: _checks, ...original } = event;

        if (validEvent(original)) entries.set(key, original);
      }
    } catch {
      // A damaged entry must not hide older errors.
    }
  }

  return entries;
}

const newestFirst = (entries: Map<string, SupportEvent>) =>
  [...entries].sort(([a, left], [b, right]) => right.time - left.time || b.localeCompare(a));

export function saveEvent(event: SupportEvent) {
  if (!validEvent(event)) return;

  // Keep rapid reports in arrival order even if the system clock has coarse resolution.
  const id = [prefix + event.time, String(sequence++).padStart(10, '0'), Math.random().toString(36).slice(2)].join('.');

  try {
    localStorage.setItem(id, JSON.stringify(event));
  } catch {
    memory.set(id, { ...event, issues: event.issues.map(({ code, key }) => ({ code, key })) });

    if (memory.size > limit) memory.delete(memory.keys().next().value!);
  }

  try {
    const entries = newestFirst(readEntries()).filter(([key]) => !memory.has(key));

    for (const [key] of entries.slice(limit)) localStorage.removeItem(key);
  } catch {
    // Reading or pruning can fail independently of writing.
  }

  window.dispatchEvent(new Event(changed));

  return id;
}

// Merge only this branch against the latest copy, without re-inserting a
// dismissed or cleared record or changing the occurrence time.
export function updateChecks(id: string, code: number, progress?: GuideProgress) {
  if (!id.startsWith(prefix)) return;

  try {
    const event = memory.get(id) ?? readEntries().get(id);

    if (!event) return;

    const checks = { ...event.checks };

    if (progress) checks[code] = progress;
    else delete checks[code];

    const next = { ...event, checks };

    if (!validEvent(next)) return;

    if (memory.has(id)) memory.set(id, next);
    else localStorage.setItem(id, JSON.stringify(next));

    window.dispatchEvent(new Event(changed));

    return next;
  } catch {
    // The guide remains usable if storage access is denied.
    return;
  }
}

export function recentEvents() {
  let entries = memory;

  try {
    entries = readEntries();
  } catch {
    // Some browser profiles disable access to storage.
  }

  return newestFirst(entries)
    .slice(0, limit)
    .map(([id, event]) => ({ event, id, temporary: memory.has(id) }));
}

export function clearEvents() {
  memory.clear();

  try {
    keys().forEach((key) => localStorage.removeItem(key));
  } catch {
    // No persistent storage is available in this profile.
  } finally {
    window.dispatchEvent(new Event(changed));
  }
}

export function subscribeEvents(refresh: () => void) {
  const onStorage = ({ key }: StorageEvent) => {
    if (key === null || key.startsWith(prefix)) refresh();
  };

  window.addEventListener(changed, refresh);
  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener(changed, refresh);
    window.removeEventListener('storage', onStorage);
  };
}
