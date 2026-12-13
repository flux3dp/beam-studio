import { langs } from '@core/app/lang';
import storage from '@core/implementations/storage';

import { isSvgPreprocessingEnabled } from './svgPreprocessingPreference';

jest.mock('@core/implementations/storage', () => ({ get: jest.fn() }));

const mockGet = jest.mocked(storage.get);

test.each([undefined, null, {}])('defaults missing profile or setting %p to local processing', (record) => {
  mockGet.mockReturnValueOnce(record as ReturnType<typeof storage.get>);
  expect(isSvgPreprocessingEnabled()).toBe(true);
});

test.each([{ 'svg-preprocessing': 1 }, { 'svg-preprocessing': 'true' }, { 'svg-preprocessing': null }])(
  'invalid data %p keeps compatibility mode',
  (record) => {
    mockGet.mockReturnValueOnce(record as ReturnType<typeof storage.get>);
    expect(isSvgPreprocessingEnabled()).toBe(false);
  },
);

test('reads the latest committed value each time, bypassing the renderer cache', () => {
  mockGet
    .mockReturnValueOnce({ 'svg-preprocessing': true } as ReturnType<typeof storage.get>)
    .mockReturnValueOnce({ 'svg-preprocessing': false } as ReturnType<typeof storage.get>);
  expect(isSvgPreprocessingEnabled()).toBe(true);
  expect(isSvgPreprocessingEnabled()).toBe(false);
  expect(mockGet).toHaveBeenLastCalledWith('beambox-preference', false);
});

test('falls back to the previous engine if the platform storage read throws', () => {
  mockGet.mockImplementationOnce(() => {
    throw new Error('storage blocked');
  });
  expect(isSvgPreprocessingEnabled()).toBe(false);
});

test.each(Object.keys(langs))('%s keeps the switch label and rendering warning', (code) => {
  const { settings } = langs[code];

  expect(settings.svg_preprocessing).toContain('2.0');
  expect(settings.svg_preprocessing_description).toContain('SVG');
});
