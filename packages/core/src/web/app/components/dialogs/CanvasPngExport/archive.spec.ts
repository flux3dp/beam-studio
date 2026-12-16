import JSZip from 'jszip';

import { buildArchive, pageName } from './archive';

const pages = [
  { id: 'a', name: 'cover' },
  { id: 'b', name: 'inside' },
  { id: 'c', name: 'cover' },
];
const bytes = () => new Uint8Array([1, 2, 3]).buffer;

test('include only checked pages, in source order, with unique names', async () => {
  const render = jest.fn(async () => bytes());
  const blob = await buildArchive(pages, new Set(['c', 'a']), render);

  expect(render.mock.calls).toEqual([[pages[0]], [pages[2]]]);

  const result = await JSZip.loadAsync(blob);

  expect(Object.keys(result.files)).toEqual(['01 - cover.png', '03 - cover.png']);
});
test('no partial output when page two fails', async () => {
  const render = jest.fn().mockResolvedValueOnce(bytes()).mockRejectedValueOnce(new Error('Failed'));

  await expect(buildArchive(pages, new Set(['a', 'b', 'c']), render)).rejects.toThrow('Failed');
  expect(render).toHaveBeenCalledTimes(2);
});
test('reject stale ids, empty sets and unsafe filenames', async () => {
  const render = jest.fn();

  await expect(buildArchive(pages, new Set(['x']), render)).rejects.toThrow();
  await expect(buildArchive(pages, new Set(), render)).rejects.toThrow();
  expect(render).not.toHaveBeenCalled();
  expect(pageName('..\\tmp/q:*?\u202E.jpg', 0)).toBe('01 - .._tmp_q____.jpg.png');
  expect(pageName('...', 5)).toBe('06.png');
});
