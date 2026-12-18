import en from '@core/app/lang/en';
import zhTW from '@core/app/lang/zh-tw';

import { guideText } from './guideText';
import { getGuide, guideCodes, hasGuide } from './guides';
import { readFlowchart } from './mermaid';

const expected = {
  fbb2: [900, 901, 902, 903, 904, 910, 912, 913, 916, 920, 921],
  fbm2: [900, 901, 902, 903, 904, 910, 912, 913, 929],
  fhx2rf: [901, 903, 904, 910, 912, 913, 916, 920, 921, 922],
};
const models = Object.keys(expected) as Array<keyof typeof expected>;
const cases = models.flatMap((model) => expected[model].map((code) => ({ code, model })));

describe('model-specific troubleshooting', () => {
  test('only offers supplied model and error combinations', () => {
    expect(guideCodes).toEqual(expected);
    expect(cases).toHaveLength(30);

    for (const model of [...models, 'fbm1', 'fhexa1', undefined] as const) {
      for (const code of new Set(cases.map((item) => item.code).concat([830, 999]))) {
        const supported = cases.some((item) => item.model === model && item.code === code);

        expect(hasGuide(model, code)).toBe(supported);

        if (!supported) expect(getGuide(model, code)).toBeUndefined();
      }
    }
  });

  test.each(cases)('$model #$code translates each check without changing what an answer means', ({ code, model }) => {
    const flow = getGuide(model, code)!;

    for (const step of flow.nodes.values()) {
      expect(guideText(step.title, zhTW)).toMatch(/[一-鿿]/);

      const labels = step.choices.map(({ label }) => guideText(label, zhTW));

      expect(new Set(labels).size).toBe(labels.length);

      const captions = (flow.media[step.id] ?? []).map(({ caption }) => guideText(caption, zhTW));
      const fields = (flow.readings?.[step.id] ?? []).map((field) => guideText(field, zhTW));

      for (const label of [...labels, ...captions, ...fields]) {
        expect(label).not.toContain('**');
        expect(label).toMatch(/[一-鿿]|^[\d.,°≤≥\s–-]+$/);
      }

      const english = guideText(step.instruction, en);
      const chinese = guideText(step.instruction, zhTW);

      expect(english.replaceAll('**', '')).toBe(step.instruction);
      expect(chinese).toMatch(/[一-鿿]/);
      for (const text of [chinese, english]) {
        const parts = text.split('**');

        expect(parts.length).toBeGreaterThan(1);
        expect(parts.length % 2).toBe(1);
        expect(parts.filter((_, i) => i % 2).every((part) => part.trim())).toBe(true);
      }
    }
  });

  test.each(cases)('$model #$code has complete paths and public media references', ({ code, model }) => {
    const { articles, media, nodes, readings, sections, source, start } = getGuide(model, code)!;
    const reached = new Set<string>();
    const outcomes = new Set<string>();
    const walk = (id: string, path: string[]) => {
      expect(path).not.toContain(id);

      if (reached.has(id)) return;

      const step = nodes.get(id)!;

      expect(step.id).toBe(id);
      expect(step.title.trim()).toBeTruthy();
      expect(step.instruction.trim()).toBeTruthy();
      reached.add(id);

      if (!step.choices.length) {
        outcomes.add(id);

        if (!['clear', 'emergency', 'ok', 'ready', 'uncertain'].includes(id)) {
          expect(step.title + step.instruction).toMatch(/FLUX Support/);
        }

        return;
      }

      const labels = step.choices.map(({ label }) => label.trim());

      expect(labels).not.toContain('');
      expect(new Set(labels).size).toBe(labels.length);
      step.choices.forEach(({ to }) => walk(to, [...path, id]));
    };

    walk(start.id, []);
    expect(reached).toEqual(new Set(nodes.keys()));
    expect(outcomes).toContain('help');
    expect(outcomes).toContain(code === 912 ? 'clear' : 'ok');
    expect(source).not.toMatch(/https?:|www\.|drive\.google|undefined|javascript:|re-?flash/i);
    expect(Object.keys(media).length).toBeGreaterThan(0);
    for (const id of [...Object.keys(sections), ...Object.keys(readings ?? {}), ...Object.keys(articles ?? {})]) {
      expect(reached).toContain(id);
    }
    for (const [id, examples] of Object.entries(media)) {
      expect(reached).toContain(id);
      for (const { caption, choice, id: ref } of examples) {
        if (choice) expect(nodes.get(id)?.choices.map(({ label }) => label)).toContain(choice);

        expect(ref).toMatch(/^(?:\d{12,}|[\w-]{11})$/);
        expect(caption.trim().length).toBeGreaterThan(0);
      }
    }
  });

  test.each([
    ['fbm2', '1.5', 'both fans'],
    ['fbb2', '3', 'all three fans'],
  ] as const)('%s applies its own flow minimum and fan count', (model, min, fans) => {
    for (const code of [900, 902]) {
      const { nodes } = getGuide(model, code)!;

      expect(nodes.get('flow')?.choices).toEqual([
        { label: `At least ${min} L/min`, to: code === 902 ? 'fans' : 'result' },
        { label: `Above 0 but below ${min} L/min`, to: 'hose' },
        { label: 'Exactly 0 L/min', to: 'hose' },
        { label: 'Missing or invalid value', to: 'help' },
      ]);
      expect(nodes.get('leak')?.choices).toEqual([]);
      expect(nodes.get('pump')?.choices).toHaveLength(3);

      if (code === 902) {
        expect(nodes.get('fans')?.title).toContain(fans);
        expect(nodes.get('cool')?.instruction).toContain('34°C');
        expect(nodes.get('compare')?.instruction).toContain('27°C');
      }
    }
  });

  test.each(cases.filter(({ code }) => [900, 902, 913].includes(code)))(
    '$model #$code finishes on current readings without waiting for a future job',
    ({ code, model }) => {
      const { nodes, start } = getGuide(model, code)!;

      expect(start.instruction).not.toMatch(/stop the job|switch off|unplug/i);
      expect(nodes.get('result')?.choices.map(({ to }) => to)).toEqual(['ok', 'help', 'help']);
      expect(nodes.get('ok')?.choices).toEqual([]);
      expect(nodes.has('history')).toBe(false);

      if (code === 900) {
        expect(start.choices.map(({ to }) => to)).toEqual(['access', 'flow', 'leak', 'help']);
        expect(nodes.get('access')?.instruction).toMatch(/switch off and unplug/i);
        expect(nodes.get('leak')?.choices).toEqual([]);
      }
    },
  );

  test.each(models)('%s handles a possible fire before any tests', (model) => {
    const { nodes, source, start } = getGuide(model, 912)!;
    const limit = model === 'fbm2' ? 3 : 4;

    expect(start.id).toBe('safety');
    expect(start.choices.map(({ to }) => to)).toEqual(['light', 'emergency', 'uncertain']);
    expect(nodes.get('uncertain')?.choices).toEqual([]);
    expect(nodes.get('light')?.choices.map(({ to }) => to)).toEqual(['clear', 'count', 'uncertain', 'emergency']);
    expect(nodes.get('low')?.choices.map(({ to }) => to)).toEqual(['verify', 'shade', 'help', 'emergency']);
    expect(source).not.toMatch(/later jobs?|call (?:local )?emergency/i);
    expect(nodes.get('emergency')?.choices).toEqual([]);
    expect(nodes.get('low')?.choices).toContainEqual(expect.objectContaining({ to: 'emergency' }));
    expect(nodes.get('count')?.instruction).toContain(model === 'fbm2' ? 'F1' : 'F2');
    expect(nodes.get('count')?.instruction).toContain('F3');
    expect(nodes.get('count')?.choices).toEqual([
      { label: `0 to ${limit - 1}`, to: 'low' },
      { label: `${limit} or more`, to: 'shade' },
      { label: 'Missing or unreadable', to: 'help' },
      { label: 'Flames, burning material or heavy smoke', to: 'emergency' },
    ]);
    expect(nodes.get('shade')?.choices.map(({ to }) => to)).toEqual(['lighting', 'help', 'help', 'emergency']);
    expect(source).not.toMatch(/(?:disable|turn off|switch off) (?:the )?(?:fire|sensor)|sensitivity to low/i);
  });

  test.each(models)('%s compares airflow against the machine’s displayed range', (model) => {
    const { nodes } = getGuide(model, 913)!;

    expect(nodes.get('speed')?.instruction).not.toMatch(/1150|1400/);
    expect(nodes.get('speed')?.instruction).toContain(model === 'fbm2' ? 'one minute' : 'Min and Max');
    expect(nodes.get('speed')?.choices.map(({ to }) => to)).toEqual(['result', 'nozzle', 'nozzle', 'nozzle', 'help']);
  });

  test.each(['fbb2', 'fhx2rf'] as const)('%s uses its own #910 procedure for #916 and #921', (model) => {
    for (const code of [916, 921]) {
      const guide = getGuide(model, code)!;

      expect(guide.articleCode).toBe(910);
      expect(guide.media).toEqual(getGuide(model, 910)?.media);
      expect(guide.nodes.get('result')?.instruction).toContain('#' + code);
      expect(guide.nodes.get('original')?.choices.find(({ label }) => label.startsWith('Nozzle'))?.to).toBe('stop');
    }
  });
});

describe('Mermaid guide parser', () => {
  test('keeps the first step, instructions and branch order', () => {
    const { start } = readFlowchart('flowchart TD\r\n%% comment\r\nA["Test<br/>Check"]\nA -->|Yes| B\nB["Done"]');

    expect(start).toEqual({ choices: [{ label: 'Yes', to: 'B' }], id: 'A', instruction: 'Check', title: 'Test' });
  });

  test.each([
    ['wrong direction', 'flowchart LR\nA["Check"]'],
    ['no steps', 'flowchart TD'],
    ['duplicate step', 'flowchart TD\nA["One"]\nA["Two"]'],
    ['empty heading', 'flowchart TD\nA["<br/>Body"]'],
    ['missing target', 'flowchart TD\nA["Check"]\nA -->|Next| B'],
    ['missing origin', 'flowchart TD\nA["Check"]\nB -->|Next| A'],
    ['unlabelled arrow', 'flowchart TD\nA["Check"]\nA --> B\nB["Done"]'],
    ['duplicate label', 'flowchart TD\nA["Check"]\nB["Done"]\nA -->|Yes| B\nA -->|Yes| B'],
    ['loop', 'flowchart TD\nA["Check"]\nB["Again"]\nA -->|Yes| B\nB -->|Back| A'],
    ['unreachable step', 'flowchart TD\nA["Check"]\nB["Done"]'],
    ['callback', 'flowchart TD\nA["Check"]\nclick A callback'],
    ['style directive', 'flowchart TD\nA["Check"]\nstyle A fill:red'],
  ])('rejects %s', (_, source) => {
    expect(() => readFlowchart(source)).toThrow();
  });
});

describe('guided maintenance and retesting', () => {
  test.each([
    ['fbm2', 14128368849935, '16522288091535', '4CZfKV_GciY'],
    ['fbb2', 11217964150671, '16521990503311', 'ks8zfavy47k'],
  ] as const)('%s offers a water tutorial and a path back to measurement', (model, article, unplug, video) => {
    for (const code of [900, 902]) {
      const { articles, media, nodes } = getGuide(model, code)!;

      expect(articles).toMatchObject({ dirty: article, refill: article });
      expect(nodes.get('quality')?.choices.find(({ label }) => label.includes('dirty'))?.to).toBe('dirty');
      expect(nodes.get('dirty')?.choices.map(({ to }) => to)).toEqual(['flow', 'leak', 'help']);
      expect(nodes.get('refill')?.choices[0].to).toBe('quality');
      expect(nodes.get('protection')?.instruction).toMatch(/power cord.*one minute/);
      expect(nodes.get('protection')?.choices[0].to).toBe('finalFlow');
      expect(media.pump[0].id).toBe(video);
      expect(media.protection.map(({ id }) => id)).toEqual([unplug, video]);
      for (const id of ['quality', 'refill', 'dirty', 'flow', 'retest', 'finalFlow']) {
        expect(media[id].length).toBeGreaterThan(0);
      }
    }
  });

  test.each(models)('%s presents a homing example and a direct lubrication tutorial', (model) => {
    const { articles, media } = getGuide(model, 904)!;

    expect(articles?.rails).toBe(model === 'fbm2' ? 13258878868111 : 11407915503247);
    expect(media.home.length).toBeGreaterThan(0);
    expect(media.rails.length).toBeGreaterThan(0);
  });
});
