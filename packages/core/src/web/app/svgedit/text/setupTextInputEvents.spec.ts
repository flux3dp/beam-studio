jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => false }));
jest.mock('@core/helpers/getOS', () => ({ getOS: () => 'MacOS' }));
jest.mock('@core/helpers/shortcuts', () => ({ isInBaseScope: () => true }));
jest.mock('../history/utils', () => ({ redo: jest.fn(), undo: jest.fn() }));
jest.mock('./textactions', () => ({ isEditing: true, onArrowKey: jest.fn() }));
jest.mock('./textedit', () => ({ setTextContent: jest.fn() }));

import { undo } from '../history/utils';

import setupTextInputEvents from './setupTextInputEvents';
import textActions from './textactions';
import textedit from './textedit';

it('lets the active text input handle Cmd+Z without undoing canvas edits', () => {
  const input = document.createElement('input');

  input.id = 'text';
  document.body.appendChild(input);
  setupTextInputEvents();
  input.focus();

  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'z', metaKey: true });

  input.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
  input.value = 'original';
  input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'historyUndo' }));
  expect(textedit.setTextContent).toHaveBeenCalledWith('original');
  expect(undo).not.toHaveBeenCalled();
  input.remove();
});

it('forwards macOS Command and Shift for line-boundary selection', () => {
  const input = document.createElement('input');

  input.id = 'text';
  document.body.appendChild(input);
  setupTextInputEvents();
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', metaKey: true, shiftKey: true }));
  expect(textActions.onArrowKey).toHaveBeenCalledWith('ArrowLeft', true, true, false);
  input.remove();
});
