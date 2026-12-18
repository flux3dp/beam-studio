import { langs } from '@core/app/lang';
import en from '@core/app/lang/en';
import zh from '@core/app/lang/zh-tw';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { clearEvents, recentEvents, saveEvent, subscribeEvents } from './recentErrors';
import { recentErrorsPrefix } from './recentErrorsKey';
import { captureEvent, eventFacts, models, receiptRows, supportText, validEvent } from './supportEvent';
import { catalog, describeIssue, identifyIssues } from './supportMessages';

const device = {
  ipaddr: '192.168.0.20',
  model: 'fbb2',
  name: 'Workshop',
  plaintext_password: 'Private',
  source: 'lan',
  st_id: 512,
} as IDeviceInfo;

const record = captureEvent({ device, machineStatus: 48, message: en.monitor.HARDWARE_ERROR_DOOR_OPENED }, en)!;

afterEach(() => {
  jest.restoreAllMocks();
  clearEvents();
  localStorage.clear();
});

describe('support event identity', () => {
  test('records BeamGo as USB when Swiftray reports a connection timeout', () => {
    const beamGo = { ...device, model: 'fbg1', source: 'swiftray' } as IDeviceInfo;
    const event = captureEvent({ device: beamGo, message: en.message.connectionTimeout }, en)!;

    expect(event).toMatchObject({ model: 'fbg1', network: false, usb: true });
    expect(eventFacts(event, en)).toEqual(['BeamGo', en.topbar.menu.log.usb]);
  });

  test.each([
    ['HARDWARE_ERROR_MAINBOARD_ERROR', 401],
    ['HARDWARE_ERROR_SUBSYSTEM_ERROR', 402],
    ['SUBSYSTEM_ERROR', 402],
  ] as const)('suggests firmware before remote support for %s', (key, code) => {
    for (const lang of [en, zh]) {
      const [issue] = identifyIssues(lang.monitor[key], lang);
      const { body, title } = describeIssue(issue, lang);

      expect(issue.code).toBe(code);
      expect(title).not.toMatch(/Support|客服/);
      expect(body).toMatch(
        lang === en ? /latest firmware.*if you can’t update.*remote assistance/i : /最新版韌體.*若無法更新.*遠端協助/,
      );
      expect(supportText({ issues: [issue], time: 1000 }, lang).subject).toContain('#' + code);
    }
  });

  test.each(Object.keys(langs))('resolves the numbered catalog in %s', (locale) => {
    const lang = langs[locale];

    for (const [key, message] of Object.entries(catalog(lang))) {
      const [issue] = identifyIssues(message, lang);
      const english = catalog(en)[key as keyof ReturnType<typeof catalog>];

      expect([key, issue?.code]).toEqual([key, Number(english.slice(1, 4))]);
      expect(describeIssue(issue, lang).template).toBe(message);
      expect(describeIssue(issue, en).title).toBeTruthy();
    }

    for (const [key, message] of Object.entries(lang.support.receipt)) {
      expect(identifyIssues(message, lang)).toEqual([{ code: 830, key }]);
    }
  });

  test.each(['start_rejected', 'start_unknown', 'upload_unconfirmed'] as const)(
    'retains the #830 %s state in fresh storage after a language and device change',
    (receiptKind) => {
      const snapshot = { ...device };
      const message = zh.support.receipt[receiptKind];
      const event = captureEvent({ device: snapshot, message, receiptKind, technicalDetail: 'ALARM_A1' }, zh)!;
      const labels = en.recent_errors;
      const file = receiptKind === 'upload_unconfirmed' ? labels.unconfirmed : labels.uploaded;

      saveEvent(event);
      snapshot.model = 'fbm1';
      jest.isolateModules(() => {
        const history = jest.requireActual<{ recentEvents: typeof recentEvents }>('./recentErrors');
        const [saved] = history.recentEvents();

        expect(saved.event).toEqual(event);
        expect(saved.temporary).toBe(false);
        expect(receiptRows(saved.event, en)).toEqual([file, labels[receiptKind]]);

        const { body, subject } = supportText(saved.event);

        for (const text of [body, subject]) {
          expect(text).toContain('#830');
          expect(text).toContain(file);
          expect(text).toContain(labels[receiptKind]);
        }

        expect(body).toContain(models.fbb2);
        expect(body).toContain('ALARM_A1');
        expect(body).toContain(new Date(event.time).toISOString());
        expect(body).not.toContain('(512)');
      });
    },
  );

  test('uses dispatch metadata even with ambiguous wording and never guesses a receipt from the number', () => {
    const message = '#830';

    expect(receiptRows(captureEvent({ message }, en)!, en)).toEqual([]);
    expect(captureEvent({ message, receiptKind: 'start_unknown' }, en)?.issues).toEqual([
      { code: 830, key: 'start_unknown' },
    ]);
  });

  test('keeps known machine causes and their reported state, excluding injected diagnostic numbers', () => {
    const { HARDWARE_ERROR_BACK_OPENED: back, HARDWARE_ERROR_HOMING_APPROACH_FAILED: homing } = zh.monitor;
    const message = [back, homing, '#830 Workshop'].join('\n\n');
    const event = captureEvent({ machineStatus: 256, message }, zh, () => 'fbb2')!;
    const { body, subject } = supportText(event);

    expect(event.issues.map(({ code }) => code)).toEqual([920, 904]);
    expect(body).toContain(en.machine_status[256] + ' (256)');
    expect(subject).toContain('#920');
    expect(subject).toContain('#904');
    expect(subject).not.toContain('#830');
    expect(eventFacts(record, en)).toContain(en.machine_status[48] + ' (48)');
  });

  test('captures camera progress without giving a timeout a number', () => {
    const cameraProgress = { captured: 2, total: 6 };
    const event = captureEvent({ cameraProgress, message: catalog(en).camera_invalid }, en)!;

    cameraProgress.captured = 5;
    expect(supportText(event).body).toContain('2/6');
    expect(captureEvent({ cameraProgress, message: en.support.camera_check.timeout }, en)).toBeUndefined();
  });

  test('distinguishes network and USB and avoids guessing a transport without a device', () => {
    const message = en.message.connectionTimeout;

    expect(captureEvent({ device, message }, en)).toMatchObject({ network: true, usb: false });
    expect(captureEvent({ device: { ...device, source: 'h2h' }, message }, en)).toMatchObject({
      network: false,
      usb: true,
    });
    expect(eventFacts(captureEvent({ message }, en)!, en)).toEqual([]);
  });
});

describe('private local history', () => {
  test('saves no device details, rendered text, markup or arbitrary machine responses', () => {
    const message =
      en.support.receipt.start_unknown + '\n/Users/Private.svg\n\n' + en.monitor.HARDWARE_ERROR_DOOR_OPENED;
    const event = captureEvent({ device, message, technicalDetail: 'ALARM_A1\nPrivate' }, en)!;

    saveEvent(event);

    const data = JSON.stringify([localStorage, supportText(event)]);

    expect(data).not.toMatch(/Private|Workshop|192\.168|#901|ALARM/);
    expect(JSON.stringify(localStorage)).not.toContain(en.support.receipt.start_unknown);

    const unsafe = { ...event, device };

    saveEvent(unsafe);
    expect(recentEvents()).toHaveLength(1);
  });

  test('ignores malformed or mismatched records without obscuring a valid entry', () => {
    saveEvent(record);

    const key = recentErrorsPrefix + 'v1.';
    const invalid = [
      null,
      {},
      { ...record, model: 'constructor' },
      { ...record, time: 1e18 },
      { ...record, issues: [] },
      { ...record, issues: [{ code: 901, key: 'start_unknown' }] },
      { ...record, issues: [{ code: 901, device }] },
      { ...record, issues: [{ code: 999 }] },
      { ...record, status: 'Private' },
      { ...record, detail: 'BUSY' },
    ];

    localStorage.setItem(key + 'damaged', '{');
    invalid.forEach((value, index) => {
      expect(validEvent(value)).toBe(false);
      localStorage.setItem(key + index, JSON.stringify(value));
    });
    expect(recentEvents().map(({ event }) => event)).toEqual([record]);
  });

  test('keeps the newest 20 rapid reports and clears only history', () => {
    for (let i = 0; i < 25; i += 1) saveEvent({ ...record, captured: i });

    expect(localStorage.length).toBe(20);
    expect(recentEvents().map(({ event }) => event.captured)).toEqual(Array.from({ length: 20 }, (_, i) => 24 - i));
    localStorage.setItem('settings', 'other');
    clearEvents();
    expect(recentEvents()).toEqual([]);
    expect(localStorage.length).toBe(1);
  });

  test('retains a session snapshot when storage is blocked', () => {
    jest.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked');
    });

    saveEvent(record);
    expect(recentEvents()).toEqual([{ event: record, id: expect.any(String), temporary: true }]);
    clearEvents();
    expect(recentEvents()).toEqual([]);
  });

  test('refreshes the originating tab and other tabs only for history changes', () => {
    const refresh = jest.fn();
    const unsubscribe = subscribeEvents(refresh);

    saveEvent(record);
    window.dispatchEvent(new StorageEvent('storage', { key: localStorage.key(0) }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'settings' }));
    unsubscribe();
    clearEvents();
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});

describe('Help Center recommendations', () => {
  test.each([en, zh])('recognizes host service failures without saving custom output %#', (lang) => {
    const messages = catalog(lang);
    const keys = Object.keys(messages).filter((key) => key.startsWith('service_')) as Array<keyof typeof messages>;

    expect(keys).toHaveLength(8);
    for (const key of keys) {
      const issues = identifyIssues(messages[key], lang);

      expect(issues).toEqual([{ code: 802, key }]);
      expect(describeIssue(issues[0], lang).body).toContain(lang.recent_errors.advice!.service_check);
    }
  });

  test('describes the desktop updater failure across locales without storing the raw error', () => {
    const event = captureEvent({ message: '#829 Error: PRIVATE_PATH' }, en)!;

    expect(event.issues).toEqual([{ code: 829, key: undefined }]);
    expect(JSON.stringify(event)).not.toContain('PRIVATE_PATH');
    for (const lang of [en, zh]) {
      const { body, title } = describeIssue(event.issues[0], lang);

      expect(title).toContain('Beam Studio');
      expect(body).toContain('VPN');
      expect(body).toContain('Beam Studio');
      expect(body).not.toMatch(/firmware|韌體/i);
      expect(supportText(event, lang).body).toContain('#829');
    }
  });

  test('offers Promark camera checks only for the matching machine', () => {
    for (const lang of [en, zh]) {
      const [issue] = identifyIssues(catalog(lang).camera_connect, lang);

      expect(describeIssue(issue, lang, 'fpm1').body).toContain('Photo Booth');
      expect(describeIssue(issue, lang, 'fbb2').body).not.toContain('Photo Booth');
    }
  });
});

describe('machine-specific recovery steps', () => {
  test.each([en, zh])('keeps recovery steps in the right order for the affected model %#', (lang) => {
    for (const key of ['MAINBOARD_OFFLINE', 'NO_RESPONSE'] as const) {
      const [mainboard] = identifyIssues(lang.monitor[key], lang);
      const beamo = describeIssue(mainboard, lang, 'fbm1').body;
      const beambox = describeIssue(mainboard, lang, 'fbb1b').body;

      expect(beamo).toMatch(/(restart|重新開機).*(firmware|韌體).*SD/);
      expect(beambox).toMatch(/(restart|重新開機).*(firmware|韌體).*(Support|客服)/);
      expect(beambox).not.toContain('SD');
    }

    const [mainboard] = identifyIssues(lang.monitor.HARDWARE_ERROR_MAINBOARD_NO_RESPONSE, lang);
    const [printer] = identifyIssues(lang.monitor.HARDWARE_ERROR_PRINTER_NO_RESPONSE, lang);

    expect(describeIssue(mainboard, lang, 'fbm2').body).toMatch(/(restart|重新開機).*(firmware|韌體).*(Support|客服)/);
    expect(describeIssue(printer, lang, 'fbm2').body).toMatch(/Camera|相機/);
    expect(describeIssue(printer, lang, 'ado1').body).not.toMatch(/Camera|相機/);
  });
});
