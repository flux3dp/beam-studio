import { tryWorkerBoolean } from '@core/helpers/swiftray-boolean/client';
import type { Request } from '@core/helpers/swiftray-boolean/engine';

import selectionManager from '../selection';

import { captureBoolean } from './booleanGeometry';
import { doBooleanOperationOnSelected, previewSubtraction } from './booleanOperation';
import { deleteElements } from './delete';
import { booleanOperationByPaperjs } from './pathActions';

jest.mock('@core/app/actions/alert-caller', () => ({}));
jest.mock('@core/helpers/i18n', () => ({}));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (el: Element) => ({
    elem: document.getElementById(el.getAttribute('data-original-layer') || 'lower'),
  }),
}));
jest.mock('@core/helpers/swiftray-boolean/client', () => ({
  ...jest.requireActual('@core/helpers/swiftray-boolean/client'),
  tryWorkerBoolean: jest.fn(),
}));
jest.mock('../history/history', () => ({ BatchCommand: jest.fn() }));
jest.mock('../history/utils/handleHistoryActionOptions', () => ({ handleHistoryActionOptions: jest.fn() }));
jest.mock('../selection', () => ({ getSelectedElements: jest.fn() }));
jest.mock('./pathActions', () => ({ booleanOperationByPaperjs: jest.fn() }));
jest.mock('./delete', () => ({ deleteElements: jest.fn() }));

let group: SVGGElement;
const mockSelect = jest.mocked(selectionManager.getSelectedElements);
const mockWorker = jest.mocked(tryWorkerBoolean);

beforeEach(() => {
  document.body.innerHTML =
    '<svg><g id="lower"/><g id="upper"/><g data-tempgroup="true"><rect id="a" width="40" height="30" data-next-sibling="b"/><path id="b" d="M0 0H30V20H0Z" fill-rule="evenodd"/></g></svg>';
  group = document.querySelector('g[data-tempgroup]')!;
  jest.clearAllMocks();
  mockSelect.mockImplementation((split) => (split ? (Array.from(group.children) as SVGElement[]) : [group]));
});

it('previews the document order including shifted selection and original layers without ungrouping', async () => {
  mockWorker.mockResolvedValue('M0 0Z');
  group.append(group.firstElementChild!);
  group.lastElementChild!.removeAttribute('data-next-sibling');

  const before = group.outerHTML;

  await expect(previewSubtraction(group)).resolves.toBe('M0 0Z');

  const request: Request = mockWorker.mock.calls[0][0];

  expect(request.operands.map((o) => o.evenOdd)).toEqual([false, true]);
  expect(group.outerHTML).toBe(before);
  expect(mockSelect).not.toHaveBeenCalledWith(true);
  group.lastElementChild!.setAttribute('data-original-layer', 'upper');
  expect(captureBoolean(group, 'diff')?.elements.map((el) => el.id)).toEqual(['b', 'a']);
});

it.each(['detach', 'change', 'replace', 'deselect'])('ignores a pending operation after %s', async (change) => {
  let finish!: (result: string) => void;

  mockWorker.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );

  const pending = doBooleanOperationOnSelected('diff');

  if (change === 'detach') group.remove();

  if (change === 'change') group.firstElementChild!.setAttribute('width', '90');

  if (change === 'replace') group.firstElementChild!.replaceWith(group.firstElementChild!.cloneNode(true));

  if (change === 'deselect') mockSelect.mockReturnValue([]);

  finish('');
  await pending;
  expect(mockSelect).not.toHaveBeenCalledWith(true);
  expect(deleteElements).not.toHaveBeenCalled();
  expect(booleanOperationByPaperjs).not.toHaveBeenCalled();
});

it('keeps an empty region distinct from an engine failure', async () => {
  mockWorker.mockResolvedValue('');
  await doBooleanOperationOnSelected('intersect');
  expect(deleteElements).toHaveBeenCalledWith(Array.from(group.children), true);
  expect(booleanOperationByPaperjs).not.toHaveBeenCalled();
});

it('uses JS for a small fallback but avoids a synchronous large hover and never converts text on hover', async () => {
  mockWorker.mockResolvedValue(null);
  jest.mocked(booleanOperationByPaperjs).mockReturnValue('M0 0Z');
  expect(await previewSubtraction(group)).toEqual('M0 0Z');
  group.lastElementChild!.setAttribute('d', 'M0 0H20V20Z'.repeat(400));
  expect(await previewSubtraction(group)).toBeNull();
  group.innerHTML = '<text>A</text><rect width="40" height="30"/>';
  expect(await previewSubtraction(group)).toBeNull();
  expect(booleanOperationByPaperjs).toHaveBeenCalledTimes(1);
  expect(mockSelect).not.toHaveBeenCalledWith(true);
});

it('captures CSS corner radii without changing the original attributes', () => {
  const rect = group.firstElementChild!;

  rect.setAttribute('rx', '3');
  rect.setAttribute('ry', '2');
  jest.spyOn((rect as SVGElement).style, 'getPropertyValue').mockImplementation((key) => {
    if (key === 'rx') return '10px';

    return key === 'ry' ? '7px' : '';
  });

  expect(captureBoolean(group, 'intersect')?.request.operands[0].d).toContain('a10 7');
  expect(rect.getAttribute('rx')).toBe('3');
  expect(rect.getAttribute('ry')).toBe('2');
});

it('preserves elliptical radii and the local matrix for a CSS-transformed Paper operand', async () => {
  const rect = group.firstElementChild!;

  rect.setAttribute('rx', '10');
  rect.setAttribute('ry', '3');
  rect.setAttribute('style', 'transform:translate(70px,40px)');
  Object.assign(group, {
    getScreenCTM: () => ({ inverse: () => ({ multiply: () => ({ a: 1, b: 0, c: 0, d: 1, e: 70, f: 40 }) }) }),
  });
  Object.assign(rect, { getScreenCTM: () => ({}) });
  jest.mocked(booleanOperationByPaperjs).mockReturnValue(null);
  await doBooleanOperationOnSelected('intersect');

  const [html] = jest.mocked(booleanOperationByPaperjs).mock.calls[0];

  expect(html).toContain('ry="3"');
  expect(html).toContain('matrix(1 0 0 1 70 40)');
  expect(rect.hasAttribute('transform')).toBe(false);
});
