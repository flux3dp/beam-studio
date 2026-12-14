import { initialGuide } from './guide';
import { type Copy, fireCopy, rowText } from './text';
import { closeupFigure } from './figures';

const en: Copy = (english) => english;
const zh: Copy = (_, chinese) => chinese;

test('third mirror entrance uses flat tape in both languages, including re-taping', () => {
  const state = initialGuide();

  for (const st of ['k0', 'm2'] as const) {
    for (const v of ['first', 'again'] as const) {
      for (const c of [en, zh]) {
        const copy = fireCopy(c, state, { st, v });

        expect(copy.p!).not.toMatch(/ring|round hole|圓(形壓)?痕|圓孔/);
        expect(copy.p!).toMatch(/vertical|直貼/);
      }
    }
  }
  expect(rowText(zh, { k: 'tape', spot: 'm3in' })).toMatch(/直貼兩層/);
  expect(closeupFigure('m3in').xml).not.toMatch(/<(circle|ellipse)/);
  expect(closeupFigure('m2').xml).toMatch(/<circle/);
  for (const st of ['m1', 'q', 'm3'] as const) {
    expect(fireCopy(zh, state, { st, v: 'first' }).p!).toMatch(/圓(形壓)?痕/);
  }
});
