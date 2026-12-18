import en from '@core/app/lang/en';
import zhTW from '@core/app/lang/zh-tw';
import { clearEvents, recentEvents, saveEvent, updateChecks } from '@core/helpers/error/recentErrors';
import { captureEvent, supportText, validEvent } from '@core/helpers/error/supportEvent';

import { getGuide } from './guides';
import { startProgress, stepAt, validProgress } from './progress';

const event = captureEvent({ machineStatus: 48, message: en.monitor.HARDWARE_ERROR_BACK_OPENED }, en, () => 'fbb2')!;
const guide = getGuide('fbb2', 920)!;
const snapshot = startProgress(guide);
const progress = { ...snapshot, answers: [{ choice: 0, id: guide.start.id, values: [] }] };

afterEach(clearEvents);

describe('troubleshooting history', () => {
  it('stores answers on exactly one occurrence and retains the timestamp and status', () => {
    const first = saveEvent(event)!;
    const second = saveEvent(event)!;

    updateChecks(first, 920, progress);

    const entries = recentEvents();
    const original = entries.find(({ id }) => id === first)!.event;
    const copy = supportText(original).body;

    expect(entries.find(({ id }) => id === second)?.event.checks).toBeUndefined();
    expect(copy).toContain(supportText(event).body);
    expect(copy).toContain('Troubleshooting #920');
    expect(copy).toContain(guide.start.choices[0].label);
    expect(stepAt(guide, original.checks![920].answers).id).toBe('status');

    const translated = supportText(original, zhTW).body;

    expect(translated).toContain('排錯紀錄 #920');
    expect(translated).toContain('背蓋固定好了嗎？ → 已關閉並鎖緊螺絲');
    expect(translated).toContain(new Date(event.time).toISOString());
    expect(translated).toContain('(48)');
    expect(translated).not.toContain('**');
    expect(supportText(original).body).toBe(copy);
    updateChecks(first, 920);
    expect(supportText(recentEvents().find(({ id }) => id === first)!.event).body).toBe(supportText(event).body);
  });

  it('does not revive an incident after clearing, or accept a different code', () => {
    const id = saveEvent(event)!;

    expect(updateChecks(id, 912, startProgress(getGuide('fbb2', 912)!))).toBeUndefined();
    clearEvents();
    expect(updateChecks(id, 920, progress)).toBeUndefined();
    expect(recentEvents()).toEqual([]);
  });

  it('rejects invalid paths, private content and readings on the wrong steps', () => {
    for (const answers of [
      [{ choice: 0, id: 'help', values: [] }],
      [{ choice: 1.5, id: 'secure', values: [] }],
      [{ choice: 2, id: 'secure', values: [] }],
      [{ choice: 0, id: 'secure', values: ['1'] }],
      [{ choice: 0, id: 'secure', path: '/etc/private', values: [] }],
    ]) {
      expect(validProgress({ ...snapshot, answers }, guide)).toBe(false);
    }
    expect(validEvent({ ...event, checks: { 920: { ...snapshot, values: ['192.168.1.1'] } } })).toBe(false);
  });

  it('ignores a stale flow revision without losing the original event', () => {
    const id = saveEvent(event)!;

    localStorage.setItem(
      id,
      JSON.stringify({ ...event, checks: { 920: { ...progress, revision: progress.revision + 1 } } }),
    );
    expect(recentEvents()[0].event).toEqual(event);
  });

  it('preserves entered readings, never interprets missing measurements as zero', () => {
    const flow = getGuide('fbb2', 902)!;
    const hot = captureEvent({ message: en.monitor.HARDWARE_ERROR_OVER_TEMPERATURE }, en, () => 'fbb2')!;
    const entry = { ...hot, checks: { 902: { ...startProgress(flow), values: ['30.5', ''] } } };

    expect(validEvent(entry)).toBe(true);
    expect(supportText(entry).body).toContain('30.5');
    expect(supportText(entry).body).toContain('Not recorded');
    entry.checks[902].values = ['Private.log'];
    expect(validEvent(entry)).toBe(false);
    expect(supportText(entry).body).not.toContain('Private');
  });
});
