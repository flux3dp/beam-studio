import { getAvailability } from './availability';

const state = {
  canGroup: true,
  canPaste: false,
  canRedo: false,
  canUndo: true,
  canUngroup: false,
  drawing: true,
  element: null,
  innerEngraving: false,
  pathEditing: false,
};

test('document, selection, path editing, clipboard and history are independent', () => {
  expect(getAvailability(state)).toMatchObject({
    copy: false,
    cut: false,
    delete: false,
    open: true,
    paste: false,
    redo: false,
    save: true,
    undo: true,
  });
  expect(getAvailability({ ...state, pathEditing: true }).delete).toBe(true);
  expect(getAvailability({ ...state, canPaste: true }).paste).toBe(true);
});

test('groups count once and temporary image outlines never count', () => {
  document.body.innerHTML = '<svg><g><rect/><image/><rect data-imageborder="true"/></g></svg>';

  const element = document.querySelector('g')!;

  expect(getAvailability({ ...state, canUngroup: true, element })).toMatchObject({
    align: true,
    group: false,
    hflip: true,
    sameWidth: false,
    ungroup: true,
  });
  element.setAttribute('data-tempgroup', 'true');
  expect(getAvailability({ ...state, element })).toMatchObject({
    distribute: false,
    group: true,
    sameHeight: true,
    sameWidth: true,
  });
  element.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
  expect(getAvailability({ ...state, element }).distribute).toBe(true);
  expect(getAvailability({ ...state, element, innerEngraving: true })).toMatchObject({
    align: false,
    copy: true,
    hflip: false,
    sameHeight: false,
  });
  expect(Object.values(getAvailability({ ...state, drawing: false, element })).every((enabled) => !enabled)).toBe(true);
});
