import React from 'react';

import { act, render, screen } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

import type { FileData } from '@core/helpers/fileImportHelper';

const mockSetupTextInputEvents = jest.fn();

jest.mock('@core/app/svgedit/text/setupTextInputEvents', () => mockSetupTextInputEvents);

import SvgEditor from './SvgEditor';

const mockImportFileInCurrentTab = jest.fn();

jest.mock('@core/helpers/fileImportHelper', () => ({
  importFileInCurrentTab: (...args) => mockImportFileInCurrentTab(...args),
}));

// the launch helper reaches the tab controller and, through it, the whole editor; no template is
// handed over in these tests
jest.mock('@core/helpers/projectTemplates/launch', () => ({
  takeTemplateLaunchFromLocation: () => undefined,
}));

jest.mock('@core/app/components/beambox/PathPreview', () => () => <div>MockPathPreview</div>);
jest.mock('@core/app/components/beambox/CanvasesPanel/CanvasChooser', () => ({
  __esModule: true,
  CanvasChooserSheet: () => null,
  default: () => null,
}));
jest.mock('@core/app/components/beambox/LayerColorBar', () => () => <div>MockLayerColorBar</div>);

const mockUseLayerColorBarVisible = jest.fn(() => true);

jest.mock('@core/app/components/beambox/LayerColorBar/useLayerColorBarVisible', () => ({
  useLayerColorBarVisible: () => mockUseLayerColorBarVisible(),
}));
jest.mock('@core/app/components/beambox/InnerEngraving/InnerEngravingCanvas', () => () => (
  <div>MockInnerEngravingCanvas</div>
));
jest.mock('./CanvasControl', () => () => <div>MockCanvasControl</div>);
jest.mock('./TimeEstimationButton', () => () => <div>MockTimeEstimationButton</div>);
jest.mock('@core/app/widgets/dockable/ToolBarDrawer', () => ({ children }) => <div>{children}</div>);
jest.mock('@core/app/components/Chat', () => () => <div>MockChat</div>);
jest.mock('@core/app/components/Chat/MobileBeamy', () => () => <div>MockMobileBeamy</div>);

const mockIsMobile = jest.fn(() => false);

jest.mock('@core/app/stores/screenStore', () => ({
  ...jest.requireActual('@core/app/stores/screenStore'),
  useIsMobile: () => mockIsMobile(),
}));
jest.mock('@core/app/components/AiGenerate', () => () => <div>MockAiGenerate</div>);
jest.mock('@core/app/components/AiGenerate/mobile/MobileAiGenerate', () => () => <div>MockAiGenerate</div>);
jest.mock('@core/app/components/Generators', () => () => <div>MockGenerators</div>);
jest.mock('@core/app/components/Generators/mobile/MobileGenerators', () => () => <div>MockGenerators</div>);
jest.mock('@core/app/components/dialogs/ElementPanel/ElementPanel', () => () => <div>MockElementPanel</div>);
jest.mock('@core/app/components/ObjectList', () => () => <div>MockObjectList</div>);
jest.mock('@core/app/components/SymbolsDrawer', () => () => <div>MockSymbolsDrawer</div>);

jest.mock('@core/app/components/browserCopies/EditorBrowserCopies', () => () => <div>MockEditorBrowserCopies</div>);
jest.mock('@core/app/components/autoSaveRecovery/EditorBackupRecovery', () => () => (
  <div>MockEditorBackupRecovery</div>
));
jest.mock('./Banner', () => () => <div>MockBanner</div>);
jest.mock('./ElementTitle', () => () => <div>MockElementTitle</div>);
jest.mock('./EmptyCanvasHint', () => () => <div>MockEmptyCanvasHint</div>);
jest.mock('./FileDropOverlay', () => () => <div>MockFileDropOverlay</div>);
jest.mock('./KeyboardShapeHint', () => () => <div>MockKeyboardShapeHint</div>);
jest.mock('./LandscapeHint', () => () => <div>MockLandscapeHint</div>);
jest.mock('./PreviewFloatingBar', () => () => <div>MockPreviewFloatingBar</div>);
jest.mock('@core/app/components/beambox/TopBar/TopBarHints', () => ({
  __esModule: true,
  default: () => <div id="canvas-drawing-hint">MockDrawingHint</div>,
  DRAWING_HINT_ID: 'canvas-drawing-hint',
}));
jest.mock('./Ruler', () => () => <div>MockRuler</div>);
jest.mock('./SelectionActions', () => () => <div>MockSelectionActions</div>);
jest.mock('./SelectionStatus', () => () => <div>MockSelectionStatus</div>);
jest.mock('./Workarea', () => () => <div>MockWorkarea</div>);

const mockInit = jest.fn();

jest.mock('@core/app/actions/beambox/svg-editor', () => ({ init: () => mockInit() }));

Object.defineProperty(window, '$', { value: jest.fn() });

const mockZoom = jest.fn();

jest.mock('@core/app/svgedit/workarea', () => ({ zoom: (...args) => mockZoom(...args) }));

describe('test svg-editor', () => {
  test('should render correctly in mac', () => {
    const { container } = render(<SvgEditor />);

    expect(container).toMatchSnapshot();
  });

  test('should render correctly in win', () => {
    const { container } = render(<SvgEditor />);

    expect(container).toMatchSnapshot();
  });

  test('text editing input is out of the Tab order', () => {
    const { container } = render(<SvgEditor />);

    expect(container.querySelector('#text')).toHaveAttribute('tabindex', '-1');
  });

  test('should handle file correctly', () => {
    const mockFile: FileData = { filePath: 'mock-path', type: 'recent' };

    window.importingFile = mockFile;
    render(<SvgEditor />);
    expect(mockImportFileInCurrentTab).toHaveBeenCalledWith(mockFile);
    expect(window.importingFile).toBe(undefined);
  });

  test('selection actions share the top stack with recovery and leave drawers, previews and mobile alone', () => {
    const { rerender } = render(<SvgEditor />);
    const stack = screen.getByText('MockEditorBrowserCopies').parentElement!;

    expect(stack.lastElementChild).toHaveTextContent('MockSelectionActions');
    expect(stack).toContainElement(screen.getByText('MockEditorBackupRecovery'));

    act(() => useCanvasStore.getState().setMode(CanvasMode.PathPreview));
    expect(screen.queryByText('MockSelectionActions')).toBeNull();
    act(() => useCanvasStore.setState({ drawerMode: 'ai-chat', mode: CanvasMode.Draw }));
    expect(screen.queryByText('MockSelectionActions')).toBeNull();
    act(() => useCanvasStore.getState().setDrawerMode('none'));
    mockIsMobile.mockReturnValue(true);
    rerender(<SvgEditor key="mobile" />);
    mockIsMobile.mockReturnValue(false);
    expect(screen.queryByText('MockSelectionActions')).toBeNull();
  });

  describe('layer colour bar', () => {
    afterEach(() => {
      mockUseLayerColorBarVisible.mockReturnValue(true);
      act(() => useCanvasStore.getState().setMode(CanvasMode.Draw));
    });

    test('is a pill at the bottom left of the canvas, before Estimate time and the zoom control', () => {
      const { container } = render(<SvgEditor />);
      const pill = screen.getByText('MockLayerColorBar');
      const slot = pill.parentElement!;

      expect(container.querySelector('#workarea-container')).toContainElement(pill);
      // Fit and the selection clearance keep the drawing clear of it, as of the pills beside it
      expect(slot).toHaveAttribute('data-canvas-obstacle');
      expect(slot.nextElementSibling).toHaveAttribute('data-canvas-obstacle');
      expect(slot.nextElementSibling).toContainElement(screen.getByText('MockTimeEstimationButton'));
      expect(slot.nextElementSibling).toContainElement(screen.getByText('MockCanvasControl'));
      // no row of its own under the canvas any more
      expect(container.querySelector('#workarea-container')!.nextElementSibling).not.toHaveTextContent(
        'MockLayerColorBar',
      );
    });

    test('takes the place of the resolution read-out, which is gone', () => {
      const { container } = render(<SvgEditor />);

      expect(container.querySelectorAll('[data-canvas-obstacle]')).toHaveLength(2);
      expect(container).not.toHaveTextContent('DPI');
    });

    test('is left out when it is turned off or does not apply, and its empty slot takes no room', () => {
      mockUseLayerColorBarVisible.mockReturnValue(false);

      const { container } = render(<SvgEditor />);

      expect(screen.queryByText('MockLayerColorBar')).toBeNull();
      expect(container.querySelector('[data-canvas-obstacle]')).toBeEmptyDOMElement();
    });

    test('is left out of Path Preview', () => {
      render(<SvgEditor />);
      act(() => useCanvasStore.getState().setMode(CanvasMode.PathPreview));

      expect(screen.queryByText('MockLayerColorBar')).toBeNull();
    });
  });

  describe('Beamy', () => {
    afterEach(() => {
      mockIsMobile.mockReturnValue(false);
      act(() => useCanvasStore.getState().setDrawerMode('none'));
    });

    test('phones get the full-screen Beamy, not the side drawer', () => {
      mockIsMobile.mockReturnValue(true);
      render(<SvgEditor />);
      expect(screen.queryByText('MockMobileBeamy')).toBeNull();
      expect(screen.queryByText('MockChat')).toBeNull();

      act(() => useCanvasStore.getState().setDrawerMode('ai-chat'));
      expect(screen.getByText('MockMobileBeamy')).toBeInTheDocument();
      expect(screen.queryByText('MockChat')).toBeNull();
    });

    test('wider screens keep the side drawer', () => {
      render(<SvgEditor />);
      act(() => useCanvasStore.getState().setDrawerMode('ai-chat'));

      expect(screen.getByText('MockChat')).toBeInTheDocument();
      expect(screen.queryByText('MockMobileBeamy')).toBeNull();
    });
  });
});
