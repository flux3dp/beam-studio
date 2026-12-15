jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));

window.svgedit.transformlist = {
  getTransformList: () => ({ numberOfItems: 0 }),
  removeElementFromListMap: jest.fn(),
};
window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };

import { isFreshDocument, markFreshDocument } from '@core/app/svgedit/freshDocumentStore';

import history from './history';
import { useHistoryStore } from './historyStore';
import { UndoManager } from './undoManager';

describe('UndoManager.appendCommandToLast', () => {
  let undoManager: UndoManager;
  let layer: Element;
  let image: Element;
  let other: Element;

  beforeEach(() => {
    undoManager = new UndoManager();
    document.body.innerHTML = `<svg><g id="layer" data-stl-point-spacing="0.5"><image id="image" data-grid="40,20" />
      </g><rect id="other" /></svg>`;
    layer = document.getElementById('layer')!;
    image = document.getElementById('image')!;
    other = document.getElementById('other')!;
  });

  /** A layer parameter change as the config panel records it: a batch on the layer group. */
  const changeSpacing = () => {
    const batch = new history.BatchCommand('Change stlPointSpacing');

    layer.setAttribute('data-stl-point-spacing', '0.25');
    batch.addSubCommand(new history.ChangeElementCommand(layer, { 'data-stl-point-spacing': '0.5' }));
    undoManager.addCommandToHistory(batch);
  };

  /** A follow-up on an object in that layer, already applied. */
  const followUp = () => {
    const batch = new history.BatchCommand('Update photo to 3D');

    image.setAttribute('data-grid', '80,40');
    batch.addSubCommand(new history.ChangeElementCommand(image, { 'data-grid': '40,20' }));

    return batch;
  };

  test('folds into a last step that involves any of the expected elements, so one undo reverts both', () => {
    changeSpacing();
    undoManager.appendCommandToLast(followUp(), 'Change stlPointSpacing', [image, layer]);

    expect(undoManager.getUndoStackSize()).toBe(1);

    undoManager.undo();
    expect(layer.getAttribute('data-stl-point-spacing')).toBe('0.5');
    expect(image.getAttribute('data-grid')).toBe('40,20');

    undoManager.redo();
    expect(layer.getAttribute('data-stl-point-spacing')).toBe('0.25');
    expect(image.getAttribute('data-grid')).toBe('80,40');
  });

  test('a last step that involves none of them gets its own step', () => {
    changeSpacing();
    undoManager.appendCommandToLast(followUp(), 'Update photo to 3D', image);
    expect(undoManager.getUndoStackSize()).toBe(2);

    undoManager.appendCommandToLast(followUp(), 'Update photo to 3D', [other]);
    expect(undoManager.getUndoStackSize()).toBe(3);
  });
});

describe('UndoManager history store', () => {
  test('canUndo and canRedo follow the undo stack', () => {
    const manager = new UndoManager();
    const rect = document.createElement('div');
    const addChange = () => {
      const batch = new history.BatchCommand('Change width');

      batch.addSubCommand(new history.ChangeElementCommand(rect, { width: '1' }));
      manager.addCommandToHistory(batch);
    };
    const flags = () => {
      const { canRedo, canUndo } = useHistoryStore.getState();

      return { canRedo, canUndo };
    };

    expect(flags()).toEqual({ canRedo: false, canUndo: false });

    addChange();
    expect(flags()).toEqual({ canRedo: false, canUndo: true });

    manager.undo();
    expect(flags()).toEqual({ canRedo: true, canUndo: false });

    manager.redo();
    expect(flags()).toEqual({ canRedo: false, canUndo: true });

    manager.undo();
    addChange();
    expect(flags()).toEqual({ canRedo: false, canUndo: true });

    manager.resetUndoStack();
    expect(flags()).toEqual({ canRedo: false, canUndo: false });
  });
});

describe('UndoManager history version and next undo command', () => {
  test('every history change bumps the version and getNextUndoCommand follows the pointer', () => {
    const manager = new UndoManager();
    const rect = document.createElement('div');
    const makeChange = () => {
      const batch = new history.BatchCommand('Change width');

      batch.addSubCommand(new history.ChangeElementCommand(rect, { width: '1' }));

      return batch;
    };
    const version = () => useHistoryStore.getState().version;
    let last = version();
    const expectBumped = () => {
      expect(version()).toBeGreaterThan(last);
      last = version();
    };

    expect(manager.getNextUndoCommand()).toBeUndefined();

    const first = makeChange();

    manager.addCommandToHistory(first);
    expectBumped();
    expect(manager.getNextUndoCommand()).toBe(first);

    const second = makeChange();

    manager.addCommandToHistory(second);
    expectBumped();
    expect(manager.getNextUndoCommand()).toBe(second);

    manager.undo();
    expectBumped();
    expect(manager.getNextUndoCommand()).toBe(first);

    manager.redo();
    expectBumped();
    expect(manager.getNextUndoCommand()).toBe(second);

    manager.resetUndoStack();
    expectBumped();
    expect(manager.getNextUndoCommand()).toBeUndefined();
  });
});

describe('UndoManager and the fresh document', () => {
  beforeEach(() => {
    markFreshDocument();
    document.body.innerHTML = '<svg><g id="layer"></g><rect id="rect" /></svg>';
  });

  test("keeps the document fresh for the initial 'Create Layer' step", () => {
    const undoManager = new UndoManager();

    undoManager.addCommandToHistory(new history.BatchCommand('Create Layer'));

    expect(isFreshDocument()).toBe(true);
  });

  test('retires it on the first committed edit, and Undo does not bring it back', () => {
    const undoManager = new UndoManager();
    const rect = document.getElementById('rect')!;

    undoManager.addCommandToHistory(new history.BatchCommand('Create Layer'));
    rect.setAttribute('width', '20');
    undoManager.addCommandToHistory(new history.ChangeElementCommand(rect, { width: '10' }));

    expect(isFreshDocument()).toBe(false);

    undoManager.undo();
    undoManager.undo();
    expect(isFreshDocument()).toBe(false);
  });
});

describe('UndoManager.getLastCommand and getRevision', () => {
  test('track the latest step and every change of the history', () => {
    const undoManager = new UndoManager();
    const first = new history.BatchCommand('first');
    const second = new history.BatchCommand('second');

    expect(undoManager.getLastCommand()).toBeNull();

    const start = undoManager.getRevision();

    undoManager.addCommandToHistory(first);
    undoManager.addCommandToHistory(second);
    expect(undoManager.getLastCommand()).toBe(second);
    expect(undoManager.getRevision()).toBe(start + 2);

    undoManager.undo();
    expect(undoManager.getLastCommand()).toBe(first);

    undoManager.redo();
    // the same step is last again, but the history moved twice
    expect(undoManager.getLastCommand()).toBe(second);
    expect(undoManager.getRevision()).toBe(start + 4);

    undoManager.resetUndoStack();
    expect(undoManager.getLastCommand()).toBeNull();
    expect(undoManager.getRevision()).toBe(start + 5);
  });
});

describe('UndoManager.stash', () => {
  test('sets the history aside and puts it back', () => {
    const undoManager = new UndoManager();
    const command = (text: string) => new history.BatchCommand(text);

    undoManager.addCommandToHistory(command('a'));
    undoManager.addCommandToHistory(command('b'));
    undoManager.undo();

    const revision = undoManager.getRevision();
    const stashed = undoManager.stash();

    expect(undoManager.getRevision()).toBe(revision + 1);
    expect(useHistoryStore.getState()).toMatchObject({ canRedo: false, canUndo: false });

    expect(undoManager.getUndoStackSize()).toBe(0);
    expect(undoManager.getRedoStackSize()).toBe(0);

    undoManager.addCommandToHistory(command('edit'));
    expect(undoManager.getNextUndoCommandText()).toBe('edit');

    undoManager.restore(stashed);
    expect(undoManager.getRevision()).toBe(revision + 3);
    expect(useHistoryStore.getState()).toMatchObject({ canRedo: true, canUndo: true });
    expect(undoManager.getUndoStackSize()).toBe(1);
    expect(undoManager.getNextUndoCommandText()).toBe('a');
    expect(undoManager.getNextRedoCommandText()).toBe('b');
  });
});
