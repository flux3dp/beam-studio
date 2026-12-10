import type React from 'react';

const mockAddDialogComponent = jest.fn();
const mockIsIdExist = jest.fn();
const mockPopDialogById = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAddDialogComponent(...args),
  isIdExist: (...args: unknown[]) => mockIsIdExist(...args),
  popDialogById: (...args: unknown[]) => mockPopDialogById(...args),
}));

const mockGetKeyboardOpener = jest.fn();

jest.mock('@core/app/contexts/utils/focusReturn', () => ({
  getKeyboardOpener: () => mockGetKeyboardOpener(),
}));

jest.mock('./EditorMachineSetup', () => ({
  __esModule: true,
  default: () => null,
  EDITOR_MACHINE_SETUP_ATTR: 'data-editor-machine-setup',
}));

import { EDITOR_MACHINE_SETUP_ID, showEditorMachineSetup } from './showEditorMachineSetup';

describe('showEditorMachineSetup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    document.body.innerHTML = '';
    mockIsIdExist.mockReturnValue(false);
    mockGetKeyboardOpener.mockReturnValue(null);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('opens one dialog over the editor', () => {
    showEditorMachineSetup();

    expect(mockAddDialogComponent).toHaveBeenCalledWith(EDITOR_MACHINE_SETUP_ID, expect.anything());
  });

  test('asked again, it brings focus back to the step on screen instead of opening another', () => {
    document.body.innerHTML = '<div data-editor-machine-setup><h1 tabindex="-1">Step</h1></div>';
    mockIsIdExist.mockReturnValue(true);

    showEditorMachineSetup();

    expect(mockAddDialogComponent).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.querySelector('h1'));
  });

  test('closing hands focus to the machine button when the control that opened it is gone', () => {
    document.body.innerHTML =
      '<button id="machine"><span data-machine-name>Classroom A</span></button><button id="footer">Add</button>';

    const footer = document.getElementById('footer')!;

    mockGetKeyboardOpener.mockReturnValue(footer);
    showEditorMachineSetup();
    footer.remove();

    const { onClose } = (mockAddDialogComponent.mock.calls[0][1] as React.ReactElement<{ onClose: () => void }>).props;

    onClose();
    jest.runAllTimers();

    expect(mockPopDialogById).toHaveBeenCalledWith(EDITOR_MACHINE_SETUP_ID);
    expect(document.activeElement).toBe(document.getElementById('machine'));
  });

  test('a mouse user keeps focus where it is, as with other dialogs', () => {
    document.body.innerHTML = '<button id="machine"><span data-machine-name>Classroom A</span></button>';
    showEditorMachineSetup();

    const { onClose } = (mockAddDialogComponent.mock.calls[0][1] as React.ReactElement<{ onClose: () => void }>).props;

    onClose();
    jest.runAllTimers();

    expect(document.activeElement).toBe(document.body);
  });
});
