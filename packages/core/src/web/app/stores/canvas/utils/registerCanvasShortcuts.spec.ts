import { CanvasMode } from '@core/app/constants/canvasMode';

import { handleCanvasKeyDown, registerCanvasShortcuts } from './registerCanvasShortcuts';

const handlers: Record<string, () => void> = {};
const mockUnsubscribe = jest.fn();

jest.mock('@core/helpers/shortcuts', () => ({
  on: (keys: string[], handler: () => void) => {
    keys.forEach((key) => {
      handlers[key] = handler;
    });

    return mockUnsubscribe;
  },
}));

const mockIsAtPage = jest.fn();

jest.mock('@core/helpers/hashHelper', () => ({ isAtPage: () => mockIsAtPage() }));

const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

const mockSetMouseMode = jest.fn();
const mockLeaveNodeEditing = jest.fn();

jest.mock('./mouseMode', () => ({
  leaveNodeEditing: () => mockLeaveNodeEditing(),
  setMouseMode: (...args: unknown[]) => mockSetMouseMode(...args),
}));

const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: () => mockClearSelection() }));

const mockClickSelect = jest.fn();

jest.mock('@core/app/actions/canvas/clickSelect', () => ({
  clickSelect: (...args: unknown[]) => mockClickSelect(...args),
}));

const mockToggleDrawerMode = jest.fn();
const mockTogglePathPreview = jest.fn();
const mockGetState = jest.fn();

jest.mock('../canvasStore', () => ({ useCanvasStore: { getState: () => mockGetState() } }));

const mockImportImage = jest.fn();

jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({
  importEditorImage: () => mockImportImage(),
}));

const mockInsertKeyboardShape = jest.fn();

jest.mock('@core/app/svgedit/operations/insertKeyboardShape', () => ({
  insertKeyboardShape: (...args: unknown[]) => mockInsertKeyboardShape(...args),
}));

const mockIsMobile = jest.fn();

jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => mockIsMobile() }));

const mockGetStarted = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) => callback({ Canvas: { getStarted: () => mockGetStarted() } }),
}));

describe('registerCanvasShortcuts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAtPage.mockReturnValue(true);
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockGetState.mockReturnValue({ mode: CanvasMode.Draw, toggleDrawerMode: mockToggleDrawerMode });
    registerCanvasShortcuts();
  });

  test('the drawing tools switch the mouse mode on the 2D canvas', () => {
    handlers.m();
    expect(mockSetMouseMode).toHaveBeenLastCalledWith('rect');
    handlers.c();
    expect(mockSetMouseMode).toHaveBeenLastCalledWith('ellipse');
    handlers.p();
    expect(mockClearSelection).toHaveBeenCalledTimes(1);
    expect(mockClearSelection.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockLeaveNodeEditing.mock.invocationCallOrder[2],
    );
    expect(mockSetMouseMode).toHaveBeenLastCalledWith('path');
    handlers['\\']();
    expect(mockSetMouseMode).toHaveBeenLastCalledWith('line');
    expect(mockSetMouseMode).toHaveBeenCalledTimes(4);
    // each one puts away the nodes of a path being edited first
    expect(mockLeaveNodeEditing).toHaveBeenCalledTimes(4);
    expect(mockLeaveNodeEditing.mock.invocationCallOrder[0]).toBeLessThan(mockSetMouseMode.mock.invocationCallOrder[0]);
  });

  test('V goes back to the select tool like a right click, keeping the selection', () => {
    handlers.v();
    expect(mockClickSelect).toHaveBeenCalledTimes(1);
    expect(mockClickSelect).toHaveBeenCalledWith(false);
    expect(mockSetMouseMode).not.toHaveBeenCalled();
  });

  test('the drawing tools are ignored in inner engraving, the other shortcuts still work', () => {
    mockIsInnerEngravingActive.mockReturnValue(true);

    handlers.m();
    handlers.c();
    handlers.p();
    handlers['\\']();
    expect(mockSetMouseMode).not.toHaveBeenCalled();

    handlers.v();
    expect(mockClickSelect).toHaveBeenCalledWith(false);
    handlers.e();
    expect(mockToggleDrawerMode).toHaveBeenCalledWith('element-panel');
    handlers.i();
    expect(mockImportImage).toHaveBeenCalledTimes(1);
  });

  test('nothing fires outside the draw mode', () => {
    mockGetState.mockReturnValue({ mode: CanvasMode.PathPreview, toggleDrawerMode: mockToggleDrawerMode });

    handlers.m();
    handlers.v();
    expect(mockSetMouseMode).not.toHaveBeenCalled();
    expect(mockLeaveNodeEditing).not.toHaveBeenCalled();
    expect(mockClickSelect).not.toHaveBeenCalled();
  });

  describe('Escape in path preview', () => {
    beforeEach(() => {
      mockGetState.mockReturnValue({ mode: CanvasMode.PathPreview, togglePathPreview: mockTogglePathPreview });
      document.body.innerHTML = '';
    });

    test('leaves the preview', () => {
      handlers.Escape();
      expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
    });

    test('does nothing in draw mode', () => {
      mockGetState.mockReturnValue({ mode: CanvasMode.Draw, togglePathPreview: mockTogglePathPreview });
      handlers.Escape();
      expect(mockTogglePathPreview).not.toHaveBeenCalled();
    });

    test('leaves a dialog over the preview to close itself', () => {
      document.body.innerHTML = '<div class="ant-modal-wrap"><div class="ant-modal"></div></div>';
      handlers.Escape();
      expect(mockTogglePathPreview).not.toHaveBeenCalled();

      // a closed modal stays in the DOM, hidden
      document.querySelector<HTMLElement>('.ant-modal-wrap')!.style.display = 'none';
      handlers.Escape();
      expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
    });

    test('is ignored while typing in an editable element', () => {
      document.body.innerHTML = '<div contenteditable="true" tabindex="0"></div>';

      const editable = document.querySelector<HTMLElement>('[contenteditable]')!;

      Object.defineProperty(editable, 'isContentEditable', { value: true });
      editable.focus();
      handlers.Escape();
      expect(mockTogglePathPreview).not.toHaveBeenCalled();
    });
  });

  test('registers the same window-wide keys as before, Enter not among them', () => {
    expect(Object.keys(handlers).sort()).toEqual(['Escape', '\\', 'c', 'e', 'i', 'm', 'p', 'v']);
  });
});

describe('handleCanvasKeyDown', () => {
  let workarea: HTMLDivElement;

  const keyDown = (
    key: string,
    init: Partial<Record<'altKey' | 'ctrlKey' | 'isComposing' | 'metaKey' | 'repeat' | 'shiftKey', boolean>> & {
      target?: Element;
    } = {},
  ) => {
    const { isComposing = false, target = workarea, ...rest } = init;
    const event = {
      altKey: false,
      ctrlKey: false,
      currentTarget: workarea,
      key,
      metaKey: false,
      nativeEvent: { isComposing },
      preventDefault: jest.fn(),
      repeat: false,
      shiftKey: false,
      target,
      ...rest,
    };

    handleCanvasKeyDown(event as any);

    return event;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '<div id="workarea" tabindex="0"><input id="inner" /></div>';
    workarea = document.getElementById('workarea') as HTMLDivElement;
    mockIsAtPage.mockReturnValue(true);
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockIsMobile.mockReturnValue(false);
    mockGetStarted.mockReturnValue(false);
    mockGetState.mockReturnValue({ mode: CanvasMode.Draw, mouseMode: 'rect' });
  });

  test.each(['rect', 'ellipse'])('Enter on the canvas adds the armed %s', (mouseMode) => {
    mockGetState.mockReturnValue({ mode: CanvasMode.Draw, mouseMode });

    const event = keyDown('Enter');

    expect(mockInsertKeyboardShape).toHaveBeenCalledTimes(1);
    expect(mockInsertKeyboardShape).toHaveBeenCalledWith(mouseMode);
    expect(event.preventDefault).toHaveBeenCalled();
  });

  test.each(['select', 'line', 'path', 'polygon', 'text', 'textedit', 'pathedit'])(
    'Enter does nothing with the %s tool',
    (mouseMode) => {
      mockGetState.mockReturnValue({ mode: CanvasMode.Draw, mouseMode });

      const event = keyDown('Enter');

      expect(mockInsertKeyboardShape).not.toHaveBeenCalled();
      expect(event.preventDefault).not.toHaveBeenCalled();
    },
  );

  test('a held Enter adds one shape only', () => {
    keyDown('Enter');
    keyDown('Enter', { repeat: true });
    keyDown('Enter', { repeat: true });
    expect(mockInsertKeyboardShape).toHaveBeenCalledTimes(1);
  });

  test.each(['altKey', 'ctrlKey', 'metaKey', 'shiftKey', 'isComposing'] as const)(
    'Enter with %s does nothing',
    (flag) => {
      const event = keyDown('Enter', { [flag]: true });

      expect(mockInsertKeyboardShape).not.toHaveBeenCalled();
      expect(event.preventDefault).not.toHaveBeenCalled();
    },
  );

  test('Enter in a control inside the canvas keeps its own meaning', () => {
    const event = keyDown('Enter', { target: document.getElementById('inner')! });

    expect(mockInsertKeyboardShape).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  test('Enter during a pointer gesture does nothing', () => {
    mockGetStarted.mockReturnValue(true);
    keyDown('Enter');
    expect(mockInsertKeyboardShape).not.toHaveBeenCalled();
  });

  test('Enter does nothing in inner engraving, in Path Preview or off the editor page', () => {
    mockIsInnerEngravingActive.mockReturnValue(true);
    keyDown('Enter');
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockGetState.mockReturnValue({ mode: CanvasMode.PathPreview, mouseMode: 'rect' });
    keyDown('Enter');
    mockGetState.mockReturnValue({ mode: CanvasMode.Draw, mouseMode: 'rect' });
    mockIsAtPage.mockReturnValue(false);
    keyDown('Enter');
    expect(mockInsertKeyboardShape).not.toHaveBeenCalled();
  });

  test('on desktop M and C stay with the window-wide shortcuts', () => {
    const event = keyDown('m');

    keyDown('c');
    expect(mockSetMouseMode).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  test('on mobile M and C arm the tools from the canvas', () => {
    mockIsMobile.mockReturnValue(true);
    mockGetState.mockReturnValue({ mode: CanvasMode.Draw, mouseMode: 'select' });

    keyDown('m');
    expect(mockSetMouseMode).toHaveBeenLastCalledWith('rect');
    keyDown('C');
    expect(mockSetMouseMode).toHaveBeenLastCalledWith('ellipse');
    keyDown('m', { ctrlKey: true });
    keyDown('m', { target: document.getElementById('inner')! });
    keyDown('p');
    expect(mockSetMouseMode).toHaveBeenCalledTimes(2);
  });

  test('other keys on the canvas are left alone', () => {
    ['Delete', 'ArrowLeft', ' ', 'Escape', 'Tab', 'v'].forEach((key) => {
      const event = keyDown(key);

      expect(event.preventDefault).not.toHaveBeenCalled();
    });
    expect(mockInsertKeyboardShape).not.toHaveBeenCalled();
    expect(mockSetMouseMode).not.toHaveBeenCalled();
  });
});
