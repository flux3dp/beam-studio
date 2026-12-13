import { renderHook } from '@testing-library/react';

const mockOn = jest.fn();
const mockIsInBaseScope = jest.fn(() => true);
const mockIsFocusingOnInputs = jest.fn(() => false);

jest.mock('@core/helpers/shortcuts', () => ({
  __esModule: true,
  default: {
    isInBaseScope: () => mockIsInBaseScope(),
    on: (...args: unknown[]) => mockOn(...args),
  },
  isFocusingOnInputs: () => mockIsFocusingOnInputs(),
}));

const mockIsWeb = jest.fn(() => true);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockIsMobile = jest.fn(() => false);

jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => mockIsMobile() }));

const mockIsAtPage = jest.fn((_page: string) => true);

jest.mock('@core/helpers/hashHelper', () => ({ isAtPage: (page: string) => mockIsAtPage(page) }));

const mockMouseMode = jest.fn(() => 'select');

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: { getState: () => ({ mouseMode: mockMouseMode() }) },
}));

const mockEmit = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: () => ({ emit: (...args: unknown[]) => mockEmit(...args) }),
}));

import { MenuEvents } from '@core/app/constants/ipcEvents';
import { useMenuItemStatusStore } from '@core/app/stores/menuItemStatusStore';

import { canOpenFindFromKeyboard, canOpenFindNow, useFindShortcut, WEB_FIND_SHORTCUT } from './useFindShortcut';

type KeyInit = ConstructorParameters<typeof KeyboardEvent>[1];

const keyEvent = (init: KeyInit = {}) => new KeyboardEvent('keydown', { key: '/', metaKey: true, ...init });

describe('canOpenFindFromKeyboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';
    mockIsMobile.mockReturnValue(false);
    mockIsAtPage.mockReturnValue(true);
    mockIsInBaseScope.mockReturnValue(true);
    mockIsFocusingOnInputs.mockReturnValue(false);
    mockMouseMode.mockReturnValue('select');
    useMenuItemStatusStore.setState({ disabledKeys: new Set() });
  });

  test('takes the key on the editor canvas', () => {
    expect(canOpenFindFromKeyboard(keyEvent())).toBe(true);
    expect(mockIsAtPage).toHaveBeenCalledWith('editor');
  });

  test('never for auto-repeat or an IME composition', () => {
    expect(canOpenFindFromKeyboard(keyEvent({ repeat: true }))).toBe(false);
    expect(canOpenFindFromKeyboard(keyEvent({ isComposing: true }))).toBe(false);
    expect(canOpenFindFromKeyboard(keyEvent({ keyCode: 229 } as KeyInit))).toBe(false);
  });

  test('not at phone width, outside the editor, or in another shortcut scope (a dialog)', () => {
    mockIsMobile.mockReturnValue(true);
    expect(canOpenFindFromKeyboard(keyEvent())).toBe(false);

    mockIsMobile.mockReturnValue(false);
    mockIsAtPage.mockReturnValue(false);
    expect(canOpenFindFromKeyboard(keyEvent())).toBe(false);

    mockIsAtPage.mockReturnValue(true);
    mockIsInBaseScope.mockReturnValue(false);
    expect(canOpenFindFromKeyboard(keyEvent())).toBe(false);
  });

  test('not while the web menu entry is disabled; the desktop app gates its native item instead', () => {
    useMenuItemStatusStore.setState({ disabledKeys: new Set(['FIND_IN_BEAM_STUDIO']) });

    expect(canOpenFindFromKeyboard(keyEvent())).toBe(false);

    mockIsWeb.mockReturnValue(false);
    expect(canOpenFindNow()).toBe(true);
    mockIsWeb.mockReturnValue(true);
  });

  test('not while typing: fields, editable content, canvas text', () => {
    mockIsFocusingOnInputs.mockReturnValue(true);
    expect(canOpenFindFromKeyboard(keyEvent())).toBe(false);

    mockIsFocusingOnInputs.mockReturnValue(false);
    mockMouseMode.mockReturnValue('textedit');
    expect(canOpenFindFromKeyboard(keyEvent())).toBe(false);

    mockMouseMode.mockReturnValue('select');
    document.body.innerHTML = '<div contenteditable="true" tabindex="0" id="editable"></div>';

    const editable = document.getElementById('editable')!;

    Object.defineProperty(editable, 'isContentEditable', { value: true });
    editable.focus();
    expect(canOpenFindFromKeyboard(keyEvent())).toBe(false);
  });

  test('not while a dialog, drawer or menu is open', () => {
    document.body.innerHTML = '<div class="ant-modal-wrap"></div>';
    expect(canOpenFindFromKeyboard(keyEvent())).toBe(false);

    document.body.innerHTML = '<div class="ant-modal-wrap" style="display: none"></div>';
    expect(canOpenFindFromKeyboard(keyEvent())).toBe(true);

    document.body.innerHTML = '<div class="ant-drawer ant-drawer-open"></div>';
    expect(canOpenFindFromKeyboard(keyEvent())).toBe(false);

    document.body.innerHTML = '<ul class="szh-menu szh-menu--state-open"></ul>';
    expect(canOpenFindFromKeyboard(keyEvent())).toBe(false);
  });
});

describe('useFindShortcut', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';
    mockIsMobile.mockReturnValue(false);
    mockIsAtPage.mockReturnValue(true);
    mockIsInBaseScope.mockReturnValue(true);
    useMenuItemStatusStore.setState({ disabledKeys: new Set() });
  });

  test('registers ⌘/ (Ctrl+/) without blocking the browser default up front', () => {
    const unregister = jest.fn();

    mockOn.mockReturnValue(unregister);

    const { unmount } = renderHook(() => useFindShortcut(true));

    expect(WEB_FIND_SHORTCUT).toBe('Fnkey+/');
    expect(mockOn).toHaveBeenCalledWith(['Fnkey+/'], expect.any(Function), { isPreventDefault: false });

    unmount();
    expect(unregister).toHaveBeenCalled();
  });

  test('runs the menu command and prevents the default only when it takes the key', () => {
    renderHook(() => useFindShortcut(true));

    const [[, handler]] = mockOn.mock.calls;
    const accepted = keyEvent();
    const preventAccepted = jest.spyOn(accepted, 'preventDefault');

    handler(accepted);
    expect(preventAccepted).toHaveBeenCalled();
    expect(mockEmit).toHaveBeenCalledWith(MenuEvents.MenuClick, null, { id: 'FIND_IN_BEAM_STUDIO' });

    mockEmit.mockClear();

    const repeated = keyEvent({ repeat: true });
    const preventRepeated = jest.spyOn(repeated, 'preventDefault');

    handler(repeated);
    expect(preventRepeated).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
  });

  test('registers nothing in the desktop app', () => {
    renderHook(() => useFindShortcut(false));

    expect(mockOn).not.toHaveBeenCalled();
  });
});
