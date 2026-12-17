import { errors } from './alignment/registration';
import { checkLabel } from './checkLabels';
import { compile } from './compile';
import { groupChecks } from './inspection';
import { newProject } from './project';
import sensor from './sensor.json';

it('localizes the sample checks while retaining original focus instructions and source identifiers', () => {
  const issues = groupChecks(compile(newProject(sensor, 'Sensor')));
  const group = issues.find((issue) => issue.group)!;

  expect(checkLabel(group.message, false)).toBe(group.message);
  expect(checkLabel(group.message, true)).toBe('Sensor-PTH.drl · T01 · Ø0.8 × 8 · 請選擇鍍通孔的導通方式。');
  expect(group.instruction).toBe('Choose a connection method for this PTH.');
  expect(checkLabel(issues.find((issue) => issue.step === 'alignment')!.message, true)).toBe('請選擇三個 CAD 基準點。');
});

it.each(Object.values(errors))('translates registration failure %s', (error) => {
  expect(checkLabel(error, false)).toBe(error);
  expect(checkLabel(error, true)).toMatch(/[一-龥]/);
});

it.each([
  ['v2 · top.gbr · Assign this layer before continuing.', 'v2 · top.gbr · 請先指定圖層用途。'],
  [
    '#3 · T02 · Board edge clearance -0.0240 mm, required 0.1000 mm.',
    '#3 · T02 · 板邊淨距 -0.0240 mm，至少需 0.1000 mm。',
  ],
  [
    '#1 · T01 · Duplicate or overlapping hole #2. Gap -0.8000 mm, required 0.1000 mm.',
    '#1 · T01 · 與孔位 #2 重複或重疊。間距 -0.8000 mm，至少需 0.1000 mm。',
  ],
  [
    '#4 · T03 · bottom PTH ring 0.0400 mm, required 0.1100 mm at Ø0.800 mm (nominal fallback).',
    '#4 · T03 · 底層 PTH 孔環 0.0400 mm，至少需 0.1100 mm（原始孔徑 Ø0.800 mm）。',
  ],
  [
    'Stock measures 60 × 34 mm. Board measures 36 × 24 mm. Select matching stock.',
    '板材尺寸為 60 × 34 mm，板框為 36 × 24 mm。請選擇相符的板材。',
  ],
  [
    'No matching plated hole for 3 at (16, 4.2) mm. Check the template revision or use plain stock.',
    '孔位 #3 (16, 4.2) mm 沒有相符的鍍通孔，請核對模板版本或改用一般板材。',
  ],
])('preserves details for %s', (message, translated) => {
  expect(checkLabel(message, false)).toBe(message);
  expect(checkLabel(message, true)).toBe(translated);
});

it.each(['file.drl · Line 5 · Unexpected command XY', 'Error: Unrecognized technical error', 'constructor', ''])(
  'passes through unknown messages verbatim: %s',
  (message) => {
    expect(checkLabel(message, true)).toBe(message);
  },
);
