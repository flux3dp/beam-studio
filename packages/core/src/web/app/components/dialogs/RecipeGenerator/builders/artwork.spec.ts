import paper from 'paper';

import { loadShape } from '@core/helpers/generator/loadShape';

import { loadArtwork, loadIcon, normalizeArtwork } from './artwork';

jest.mock('@core/helpers/generator/loadShape', () => ({ loadShape: jest.fn() }));

const source = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M10 20 H50 V60 H10 Z M20 30 V50 H40 V30 Z"/></svg>';

beforeAll(() => paper.setup(document.createElement('canvas')));

test('retains the clear centre and restores the existing paper project', () => {
  const active = paper.project;
  const ink = new paper.CompoundPath({ insert: false, pathData: normalizeArtwork(source) });

  expect(ink.bounds.width).toBeCloseTo(100);
  expect(ink.contains(new paper.Point(50, 50))).toBe(false);
  expect(ink.contains(new paper.Point(5, 5))).toBe(true);
  expect(paper.project).toBe(active);
});

test('one load serves both ends of a plate, with retry after a missing icon', async () => {
  const loader = jest.mocked(loadShape);

  loader.mockResolvedValueOnce(null).mockResolvedValueOnce(source);
  await expect(loadIcon('sample')).rejects.toThrow('Element unavailable');

  const art = await loadArtwork('sample', 'sample');

  expect(art.sample).toBeTruthy();
  expect(loader).toHaveBeenCalledTimes(2);
});
