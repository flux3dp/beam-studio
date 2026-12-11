import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';

import { renderBitmap } from './bitmap';
import { commit } from './commit';
import { bake, prepareScene, renderImages } from './scene';
import { createField, shearGrid } from './utils/field';

jest.mock('./bitmap', () => ({ renderBitmap: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(), getSelectedElements: jest.fn(), multiSelect: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (el: Element) => ({ elem: el.closest('.layer') }),
}));
jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/selector', () => ({}));
jest.mock('@core/app/stores/canvas/canvasStore', () => ({ useCanvasStore: { getState: () => ({ mode: "Draw" }) } }));

jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb) => cb({ Canvas: { call: jest.fn(), handleGenerateSensorArea: jest.fn() } }),
  getSVGEdit: () => window.svgedit,
}));

beforeEach(() => {
  jest.clearAllMocks();
  undoManager.resetUndoStack();
  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };
});

const load = (body: string) => {
  document.body.innerHTML = '<svg id="svgcontent"><g class="layer"><title>A</title>' + body + '<circle id="after"/></g></svg>';
  const root = document.querySelector<SVGElement>('#object')!;

  jest.mocked(selectionManager.getSelectedElements).mockReturnValue([root]);
  return root;
};

test('one shear command replaces geometry and restores the complete original with undo', async () => {
  const root = load('<g id="object"><rect width="20" height="10" fill="none" stroke="red"/><path data-vertex-corners="metadata" d="M1 2L4 7"/></g>');
  const before = document.body.innerHTML;
  const scene = await prepareScene(root);

  bake(scene,createField(shearGrid(scene.box,45,0)),new Map());
  expect(document.body.innerHTML).toBe(before);
  commit(scene,undoManager.getRevision());
  const after = document.body.innerHTML;
  expect(document.querySelector('#object')!.children).toHaveLength(2);
  expect(document.querySelectorAll('#object path')).toHaveLength(2);
  expect(after).not.toContain('data-vertex-corners');
  expect(after).toContain('stroke="red"');
  expect(undoManager.getUndoStackSize()).toBe(1);
  expect(undoManager.undo()).toBe(true);
  expect(document.body.innerHTML).toBe(before);
  expect(undoManager.redo()).toBe(true);
  expect(document.body.innerHTML).toBe(after);
});

test('source and processed pixels change together; input comes from origImage', async () => {
  const root = load('<image id="object" width="10" height="20" origImage="colour" href="threshold" data-threshold="81"/>');
  root.setAttribute('origImage','colour');
  const before = root.outerHTML;
  const scene = await prepareScene(root);
  const points = shearGrid(scene.box,15,0);

  jest.mocked(renderBitmap).mockResolvedValue({ box: {height:20,width:16,x:-3,y:0},display:'new-display',pixels:320,source:'new-source' });
  const images = await renderImages(scene,points,new AbortController().signal,jest.fn());
  expect(jest.mocked(renderBitmap).mock.calls[0][0].image).toMatchObject({source:'colour',display:'threshold',threshold:81});
  bake(scene,createField(points),images);
  commit(scene,undoManager.getRevision());
  const img = document.querySelector('#object')!;
  expect(img.getAttribute('origImage')).toBe('new-source');
  expect(img.getAttributeNS('http://www.w3.org/1999/xlink','href')).toBe('new-display');
  expect(img.getAttribute('x')).toBe('-3');
  expect(undoManager.undo()).toBe(true);
  expect(document.querySelector('#object')!.outerHTML).toBe(before);
  expect(undoManager.redo()).toBe(true);
  expect(document.querySelector('#object')).toBe(img);
});

test.each(['data-np="1"', 'data-stl="x"', 'data-lock="true"', 'clip-path="url(#cut)"','data-vt-type="2"'])('rejects whole group containing %s',async attr => {
  const root = load('<g id="object"><rect width="10" height="10"/><path '+attr+' d="M0 0L10 10"/></g>');
  await expect(prepareScene(root)).rejects.toThrow();
  expect(undoManager.getUndoStackSize()).toBe(0);
});
