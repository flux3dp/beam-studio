import NS from '@core/app/constants/namespaces';

import { resolveLinkedImages } from './linkedImages';

const svg = (body: string) => `<svg xmlns="${NS.SVG}" xmlns:xlink="${NS.XLINK}">${body}</svg>`;

it('leaves existing embedded images alone', async () => {
  const source = svg('<image href="data:image/png;base64,AQ=="/>');
  const read = jest.fn();

  expect(await resolveLinkedImages(source, read)).toEqual({ skipped: 0, source });
  expect(read).not.toHaveBeenCalled();
});

it('reads a repeated link once, skips every failed instance, and preserves IDs and other artwork', async () => {
  const source = svg('<image href="a.png" id="a"/><image xlink:href="a.png"/><use href="#a"/><path d="M1 2H4"/>');
  const read = jest.fn().mockRejectedValue(new Error('Missing'));
  const result = await resolveLinkedImages(source, read);

  expect(read).toHaveBeenCalledTimes(1);
  expect(result.skipped).toBe(2);

  const doc = new DOMParser().parseFromString(result.source, 'image/svg+xml');

  expect(doc.querySelector('image')).toBeNull();
  expect(doc.getElementById('a')?.localName).toBe('g');
  expect(doc.querySelector('path')?.getAttribute('d')).toBe('M1 2H4');
});

it('does not use the page origin as a base or delegate other schemes or credentials to the file reader', async () => {
  const read = jest.fn();

  expect((await resolveLinkedImages(svg('<image href="local.png"/>'))).skipped).toBe(1);

  const source = svg('<image href="javascript:void(0)"/><image href="https://user@example.com/a.png"/>');

  expect((await resolveLinkedImages(source, read)).skipped).toBe(2);
  expect(read).not.toHaveBeenCalled();
});

it('resolves inherited xml:base and deduplicates equivalent paths', async () => {
  const read = jest.fn().mockRejectedValue(new Error('Unavailable'));
  const source = svg(
    '<image href="images/sub/icon.png"/><g xml:base="images/"><image xml:base="sub/" href="icon.png"/></g>',
  );

  expect((await resolveLinkedImages(source, read)).skipped).toBe(2);
  expect(read).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledWith('images/sub/icon.png', expect.any(Number));
});

it('does not shadow a valid image with a broken duplicate ID', async () => {
  const source = svg('<image id="a" href="no.png"/><image id="a" href="data:image/png;base64,AQ=="/><use href="#a"/>');
  const result = await resolveLinkedImages(source);
  const doc = new DOMParser().parseFromString(result.source, 'image/svg+xml');

  expect(result.skipped).toBe(1);
  expect(doc.querySelectorAll('[id="a"]')).toHaveLength(1);
  expect(doc.getElementById('a')?.localName).toBe('image');
  expect(doc.querySelector('use')).not.toBeNull();
});

it('discards a chain of uses of a missing image in reverse order', async () => {
  const source = svg('<use href="#first"/><use id="first" href="#photo"/><image id="photo" href="missing.png"/>');
  const result = await resolveLinkedImages(source);

  expect(result.skipped).toBe(1);
  expect(result.source).not.toMatch(/<use|<image/);
});

it('lists missing paths without exposing credentials or importing external use trees', async () => {
  const source = svg(
    '<image href="https://user:password@example.org/logos/test.png?token=secret"/><image href="img/icon.png?v=123"/>' +
      '<path id="mark" d="M2 3L4 5"/><use href="#mark"/><use href="remote.svg#card"/><use href="remote.svg#second"/>',
  );
  const read = jest.fn().mockRejectedValue(new Error('Missing'));
  const result = await resolveLinkedImages(source, read);

  expect(read).toHaveBeenCalledTimes(1);
  expect(result.missing).toEqual(['https://example.org/logos/test.png', 'img/icon.png']);
  expect(result.references).toEqual(['remote.svg']);
  expect(result.source).not.toMatch(/password|token|remote.svg|<image/);
  expect(result.source).toContain('href="#mark"');
});

it('resolves bounded CSS and ignores nested imports with a warning', async () => {
  const source = svg('<style>@import "style.css";@import "nested.css";</style><path/>');
  const read = jest.fn(async (href: string) =>
    new TextEncoder().encode(href === 'style.css' ? 'path{stroke:red}' : '@import "extra.css";'),
  );

  const result = await resolveLinkedImages(source, read);

  expect(result.references).toEqual(['nested.css']);
  expect(result.source).toContain('path{stroke:red}');
  expect(result.source).not.toContain('@import');
  expect(read).toHaveBeenCalledTimes(2);
});

it('replaces a missing filter input with transparent pixels and keeps the named result', async () => {
  const result = await resolveLinkedImages(
    svg(
      '<filter id="f"><feImage href="photos/lost.png" result="photo"/><feBlend in="photo" in2="SourceGraphic"/></filter>',
    ),
  );
  const doc = new DOMParser().parseFromString(result.source, 'image/svg+xml');

  expect(result.missing).toEqual(['photos/lost.png']);
  expect(result.skipped).toBe(1);
  expect(doc.querySelector('feFlood')?.getAttribute('result')).toBe('photo');
  expect(doc.querySelector('feFlood')?.getAttribute('flood-opacity')).toBe('0');
  expect(doc.querySelector('feBlend')?.getAttribute('in')).toBe('photo');
});
