/** A local illustration for trying image placement without selecting a file.
 * The same PNG follows the regular image path through crop, bleed, preview and import. */
export function sampleImage(): string {
  const canvas = document.createElement('canvas');

  canvas.width = canvas.height = 1600;

  const ctx = canvas.getContext('2d')!;

  ctx.scale(1.6, 1.6);
  function area(d: string, fill: string) {
    ctx.fillStyle = fill;
    ctx.fill(new Path2D(d));
  }

  const gradient = ctx.createLinearGradient(0, 0, 0, 680);

  gradient.addColorStop(0, '#efbb8a');
  gradient.addColorStop(0.65, '#fae6bd');
  gradient.addColorStop(1, '#fff3cf');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1000, 1000);
  ctx.fillStyle = '#cf5337';
  ctx.beginPath();
  ctx.arc(622, 350, 159, 0, Math.PI * 2);
  ctx.fill();
  for (const [x, y, w] of [
    [82, 260, 280],
    [140, 274, 164],
    [515, 320, 305],
    [644, 331, 244],
    [290, 430, 225],
    [660, 422, 322],
  ]) {
    area(`M${x} ${y} q${w * 0.42} -8 ${w} 0 q${-w * 0.45} 4 ${-w} 0`, '#fae4ba');
  }
  for (const [x, y, s] of [
    [243, 220, 1],
    [320, 197, 0.7],
    [360, 241, 0.9],
    [280, 259, 0.46],
    [410, 199, 0.55],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    area('M-30 -9 Q-10 -9 0 1 Q9 -11 30 -10 Q10 -6 0 7 Q-12 -5 -30 -9', '#244457');
    ctx.restore();
  }
  area('M0 563 Q92 538 220 492 Q322 468 446 332 L465 335 486 331 Q658 503 1000 556 V700 H0Z', '#43677a');
  area(
    'M465 335 L486 331 Q658 503 1000 556 V640 L774 586 588 510 616 510 532 445 562 488 479 396 500 454 450 380 Z',
    '#7999a1',
  );
  area(
    'M365 410 L446 332 L465 335 486 331 Q529 375 580 408 L535 390 547 410 488 371 512 418 473 380 459 399 456 368 411 427 425 393 370 438 408 393 Z',
    '#fff0d0',
  );
  area('M0 493 Q134 488 295 571 T688 600 L1000 528 V710 H0Z', '#97b1ac');
  area('M0 510 Q146 520 275 602 Q406 640 617 635 Q764 550 1000 500 V731 H0Z', '#547d86');
  area('M0 531 Q125 543 287 648 H0Z M490 655 Q771 628 1000 546 V690Z', '#294e60');

  const water = ctx.createLinearGradient(0, 645, 0, 1000);

  water.addColorStop(0, '#fae1ae');
  water.addColorStop(0.52, '#a2b8b1');
  water.addColorStop(1, '#638a92');
  ctx.fillStyle = water;
  ctx.fillRect(0, 648, 1000, 352);
  for (let i = 0; i < 100; i++) {
    const x = ((i * 317) % 1075) - 70;
    const y = ((i * 43) % 311) + 657;
    const w = 36 + ((i * 23) % 115);

    area(`M${x} ${y} q${w * 0.4} -4 ${w} 0 l${-w * 0.7} 3Z`, i % 3 ? '#ffefd1' : '#6a949a');
  }
  for (const [x, sign] of [
    [0, 1],
    [1000, -1],
  ]) {
    ctx.save();
    ctx.translate(x, sign > 0 ? 0 : 100);
    ctx.scale(sign, 1);
    area('M0 622 Q132 693 289 749 L170 753 339 789 220 795 563 939 600 1000 H0Z', '#183946');
    for (let i = 0; i < 19; i++) {
      const a = i * 19;
      const b = 675 + i * 10;
      const h = (130 + ((i * 47) % 220)) * (1 - i / 22);

      ctx.save();
      ctx.translate(a, b);
      ctx.scale(h / 200, h / 200);
      area(
        'M0 -200 L-15 -150 -6 -153 -31 -110 -15 -115 -46 -68 -21 -72 -56 -24 -4 -31 -4 9 5 9 5 -30 53 -26 24 -74 46 -68 15 -115 29 -112 7 -151 15 -149 Z',
        '#183946',
      );
      ctx.restore();
    }
    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}
