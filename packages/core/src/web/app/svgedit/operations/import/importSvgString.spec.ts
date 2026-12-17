import NS from '@core/app/constants/namespaces';
import { getGroupIds, getGroupMembers } from '@core/app/svgedit/group/crossLayerGroup';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import importSvgString from './importSvgString';

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (svg: unknown) => void) =>
    callback({
      Canvas: {
        call: jest.fn(),
        handleGenerateSensorArea: jest.fn(),
        prepareDividedSvg: jest.fn(),
        setHref: (element: Element, href: string) => element.setAttribute('href', href),
      },
    }),
}));
jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    addSubCommand = jest.fn();
    isEmpty = () => false;
  },
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => ({ height: 10, width: 20, x: 0, y: 0 }) }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/layer/deleteLayer', () => ({ removeDefaultLayerIfEmpty: jest.fn() }));
jest.mock('@core/helpers/layer/layer-helper', () => ({ getObjectLayer: () => null }));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({ getDefaultModule: () => 15 }));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({
  makeImageSymbol: jest.fn(),
  makeSymbol: () => document.createElementNS('http://www.w3.org/2000/svg', 'symbol'),
}));
jest.mock('./appendUseElement', () => () => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'use');

  document.querySelector('g.layer')!.appendChild(element);

  return { command: {}, element };
});

const svg = (body: string) => new DOMParser().parseFromString(`<svg xmlns="${NS.SVG}">${body}</svg>`, 'image/svg+xml');
const parentCmd = { addSubCommand: jest.fn() } as unknown as IBatchCommand;
const makeImageSymbol = jest.mocked(symbolMaker.makeImageSymbol);

beforeEach(() => {
  jest.clearAllMocks();
  document.body.innerHTML = '<svg id="svgcontent"><g class="layer"></g></svg>';
});

it('puts mapped groups on the placed uses, including after switching to the image preview', async () => {
  const source = svg('<path fill="red"/><path fill="blue"/><path fill="blue" data-group-ids="foreign"/>');
  const [red, blue] = source.querySelectorAll('path');
  const sourceGroups = new WeakMap<Element, string[]>([
    [red, ['outer']],
    [blue, ['outer', 'inner']],
  ]);

  makeImageSymbol.mockResolvedValue(Object.assign(document.createElementNS(NS.SVG, 'symbol'), { id: 'preview' }));

  const uses = await importSvgString(source, { parentCmd, sourceGroups, type: 'color' });

  expect(uses.map(getGroupIds)).toEqual([['outer'], ['outer', 'inner'], []]);
  expect(getGroupMembers('outer')).toEqual(uses.slice(0, 2));
  expect(uses.every((use) => use.getAttribute('href') === '#preview')).toBe(true);
  expect(parentCmd.addSubCommand).toHaveBeenCalledTimes(1);
});

it('stops scheduling grouped previews when the document changes during the first batch', async () => {
  const source = svg('<path/>'.repeat(12));
  const sourceGroups = new WeakMap<Element, string[]>();

  source.querySelectorAll('path').forEach((path, index) => sourceGroups.set(path, [`group-${index}`]));
  makeImageSymbol.mockResolvedValue(null).mockImplementationOnce(async () => {
    notifyDocumentReplaced();

    return null;
  });

  expect(await importSvgString(source, { parentCmd, sourceGroups, type: 'color' })).toEqual([]);
  expect(makeImageSymbol).toHaveBeenCalledTimes(4);
  expect(parentCmd.addSubCommand).not.toHaveBeenCalled();
});

it('keeps many small grouped placements as vectors without spawning a thumbnail worker for each one', async () => {
  const source = svg('<path d="M0 0h1"/>'.repeat(40));
  const sourceGroups = new WeakMap<Element, string[]>();

  source.querySelectorAll('path').forEach((path, i) => sourceGroups.set(path, [`row-${i}`]));

  const uses = await importSvgString(source, { parentCmd, sourceGroups, type: 'color' });

  expect(uses).toHaveLength(40);
  expect(getGroupIds(uses[36])).toEqual(['row-36']);
  expect(makeImageSymbol).not.toHaveBeenCalled();
});
