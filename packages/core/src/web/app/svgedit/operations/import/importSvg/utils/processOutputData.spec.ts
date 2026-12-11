import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { ImportType } from '@core/interfaces/ImportSvg';

import importSvgString from '../../importSvgString';

import { processOutputData } from './processOutputData';

jest.mock('../../importSvgString', () => jest.fn(async () => []));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) => callback({ Canvas: { svgToString: jest.fn() } }),
}));
jest.mock('@core/implementations/fileSystem', () => ({}));

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'image/svg+xml');
const svgBlob = (body: string) =>
  Object.assign(new Blob(), {
    text: async () => `<svg xmlns="http://www.w3.org/2000/svg" width="100" viewBox="0 0 100 100">${body}</svg>`,
  });
const stroke = '<path fill="none" stroke-dasharray="7.055556 3.527778" stroke-linecap="round" d="M0 0h10"/>';
const original = svgBlob('');
const options = (type: ImportType) => ({
  parentCmd: {} as IBatchCommand,
  targetModule: LayerModule.LASER_10W_DIODE,
  type,
});

beforeEach(() => {
  jest.clearAllMocks();
  window.svgedit = { utilities: { text2xml: parse } } as typeof window.svgedit;
  document.body.innerHTML = '<svg id="svgcontent"></svg>';
});

test.each(['color', 'nolayer', 'layer'] as const)(
  'passes normalized physical strokes into the %s importer',
  async (type) => {
    await processOutputData(
      type === 'layer' ? { Artwork: svgBlob(stroke) } : { strokes: svgBlob(stroke) },
      original,
      options(type),
      type,
    );

    const [source, params] = jest.mocked(importSvgString).mock.calls[0];
    const path = (source as Document).querySelector('path')!;

    expect(path.getAttribute('stroke-dasharray')).toBe('2 1');
    expect(path.getAttribute('stroke-linecap')).toBe('round');
    expect(params.layerName).toBe(type === 'layer' ? 'Artwork' : undefined);
  },
);

test('a failed read of a later part leaves earlier layers uninserted', async () => {
  const broken = Object.assign(new Blob(), {
    text: async () => {
      throw new Error('read failed');
    },
  });

  await expect(
    processOutputData({ art: svgBlob(stroke), second: broken }, original, options('layer'), 'layer'),
  ).rejects.toThrow('read failed');
  expect(importSvgString).not.toHaveBeenCalled();
});
