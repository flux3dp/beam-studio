import { resolveLinkedImages } from '@core/app/svgedit/operations/import/vectorImport/linkedImages';

import { rasterEffects } from './rasterEffects';

it('keeps the rest of the drawing after losing a filter image, without exposing the underlying solid', async () => {
  const { missing, source } = await resolveLinkedImages(`<svg xmlns="http://www.w3.org/2000/svg">
    <defs><filter id="photo"><feImage href="img/lost.png"/></filter></defs>
    <rect width="20" height="20" fill="red" filter="url(#photo)"/>
    <path d="M1 1L5 5"/>
  </svg>`);
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');

  expect(missing).toEqual(['img/lost.png']);
  expect(await rasterEffects(doc)).toBe(false);
  expect(doc.querySelector('rect')?.getAttribute('display')).toBe('none');
  expect(doc.querySelector('path')?.getAttribute('d')).toBe('M1 1L5 5');
});

it('leaves background-dependent blending for compatibility before separating objects', async () => {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">
    <defs><filter id="blend"><feBlend in="SourceGraphic" in2="BackgroundImage"/></filter></defs>
    <rect width="20" height="20" filter="url(#blend)"/>
  </svg>`,
    'image/svg+xml',
  );

  await expect(rasterEffects(doc)).rejects.toThrow('effect-backdrop');
  expect(doc.querySelector('rect')?.getAttribute('filter')).toBe('url(#blend)');
});

it('keeps unavailable image results transparent through a displacement chain', async () => {
  const { skipped, source } = await resolveLinkedImages(`<svg xmlns="http://www.w3.org/2000/svg">
    <defs><filter id="f">
      <feImage href="a.png" result="tex"/><feImage href="b.png" result="map"/>
      <feDisplacementMap in="tex" in2="map" scale="40"/>
    </filter></defs><rect width="12" height="12" filter="url(#f)"/><text>Keep</text>
  </svg>`);
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');

  expect(skipped).toBe(2);
  expect(await rasterEffects(doc)).toBe(false);
  expect(doc.querySelector('rect')?.getAttribute('display')).toBe('none');
  expect(doc.querySelector('text')?.textContent).toBe('Keep');
});
