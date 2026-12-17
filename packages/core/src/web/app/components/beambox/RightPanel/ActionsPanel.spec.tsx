import React from 'react';

import { act, fireEvent, render, within } from '@testing-library/react';

import * as curveModel from '@core/app/svgedit/text/curve/model';
import { fluxIDEvents, getCurrentUser } from '@core/helpers/api/flux-id';
import i18n from '@core/helpers/i18n';
import { VariableTextType } from '@core/interfaces/ObjectPanel';
import { useScreenStore } from '@core/app/stores/screenStore';

const mockShowCropPanel = jest.fn();
const mockSvgNestButtons = jest.fn();

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
  getRevision: () => 0,
}));
jest.mock('@core/app/actions/dialog-caller', () => ({
  showCropPanel: (...args: any[]) => mockShowCropPanel(...args),
  showImageEditPanel: jest.fn(),
  showStampMakerPanel: (...args: any[]) => mockShowStampMakerPanel(...args),
  showSvgNestButtons: (...args: any[]) => mockSvgNestButtons(...args),
  showTabPanel: jest.fn(),
}));

const getFileFromDialog = jest.fn();

jest.mock('@core/implementations/dialog', () => ({
  getFileFromDialog,
}));

const convertTextToPathFontFunc = jest.fn();

jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  convertTextToPath: (...args: any[]) => convertTextToPathFontFunc(...args),
}));

const mockTraceImage = jest.fn();
const mockShowStampMakerPanel = jest.fn();
const colorInvert = jest.fn();
const mockRemoveBackground = jest.fn();
const mockPotrace = jest.fn();

jest.mock('@core/helpers/image-edit', () => ({
  colorInvert,
  potrace: (...args: any[]) => mockPotrace(...args),
  removeBackground: (...args: any[]) => mockRemoveBackground(...args),
  traceImage: (...args: any[]) => mockTraceImage(...args),
}));

const renderText = jest.fn();

jest.mock('@core/app/svgedit/text/textedit', () => ({
  renderText,
}));

const editTextPath = jest.fn();
const detachText = jest.fn();
const attachTextToPath = jest.fn();

jest.mock('@core/app/actions/beambox/textPathEdit', () => ({
  attachTextToPath,
  detachText,
  editPath: editTextPath,
}));

const mockShowCurvePanel = jest.fn();
const mockShowRotaryWarped = jest.fn();
const mockShowSharpenPanel = jest.fn();
const mockShowUpscaleModal = jest.fn();

jest.mock('@core/app/components/dialogs/image', () => ({
  showCurvePanel: (...args: any[]) => mockShowCurvePanel(...args),
  showRotaryWarped: (...args: any[]) => mockShowRotaryWarped(...args),
  showSharpenPanel: (...args: any[]) => mockShowSharpenPanel(...args),
  showUpscaleModal: (...args: any[]) => mockShowUpscaleModal(...args),
}));

const openNonstopProgress = jest.fn();
const popById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress,
  popById,
}));

const toSelectMode = jest.fn();

jest.mock('@core/app/svgedit/text/textactions', () => ({
  isEditing: true,
  toSelectMode,
}));

const mockGetVariableTextType = jest.fn();

jest.mock('@core/helpers/variableText', () => ({
  getVariableTextType: mockGetVariableTextType,
}));

jest.mock('@core/helpers/web-need-connection-helper', () => (callback: any) => callback());

const mockCheckConnection = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  checkConnection: mockCheckConnection,
}));

const getSVGAsync = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync,
}));

const disassembleUse = jest.fn();

jest.mock('@core/app/svgedit/operations/disassembleUse', () => disassembleUse);
jest.mock('@core/app/svgedit/operations/delete', () => ({ deleteElements: jest.fn() }));

const mockConvertSelectedToSymbol = jest.fn();
const mockGetConvertBlockReason = jest.fn().mockReturnValue(null);
const mockUnlinkSelectedSymbols = jest.fn();

jest.mock('@core/app/svgedit/symbolDef/convertToSymbol', () => ({
  convertSelectedToSymbol: (...args) => mockConvertSelectedToSymbol(...args),
  getConvertBlockMessage: () => '',
}));
jest.mock('@core/app/svgedit/symbolDef/convertCheck', () => ({
  getConvertBlockReason: (...args) => mockGetConvertBlockReason(...args),
}));
jest.mock('@core/app/svgedit/symbolDef/editMode/session', () => ({ enterSymbolEditMode: jest.fn() }));
jest.mock('@core/app/svgedit/symbolDef/library/actions', () => ({ addFileSymbolToLibrary: jest.fn() }));
jest.mock('@core/app/svgedit/symbolDef/unlinkSymbol', () => ({
  unlinkSelectedSymbols: (...args) => mockUnlinkSelectedSymbols(...args),
}));

const decomposePath = jest.fn();
const simplifyPath = jest.fn();
const replaceBitmap = jest.fn();
const pathActions = {
  toEditMode: jest.fn(),
};

getSVGAsync.mockImplementation((callback: any) => {
  callback({
    Canvas: { decomposePath, pathActions, simplifyPath },
    Editor: { replaceBitmap },
  });
});

const clearSelection = jest.fn();

const mockUngroupTempGroup = jest.fn();
const mockMultiSelect = jest.fn();
const mockGetSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection,
  getSelectedElements: (...args: any[]) => mockGetSelectedElements(...args),
  multiSelect: (...args: any[]) => mockMultiSelect(...args),
  ungroupTempGroup: (...args: any[]) => mockUngroupTempGroup(...args),
}));

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (layer: Element, key: string) => Number(layer.getAttribute('data-' + key) ?? 15),
}));

const mockGetObjectLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (...args: any[]) => mockGetObjectLayer(...args),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: any[]) => mockOpenMessage(...args) },
  MessageLevel: { INFO: 3 },
}));

const convertSvgToPath = jest.fn();
const convertTextToPath = jest.fn();
const dispatchConvertToPath = jest.fn();

jest.mock('@core/helpers/path/convertToPath', () => ({
  convertSvgToPath,
  convertTextToPath,
  dispatchConvertToPath,
}));

const convertSvgToImage = jest.fn();

jest.mock('@core/helpers/convertToImage', () => ({
  convertSvgToImage,
}));

const mockUpdateElementColor = jest.fn();

jest.mock(
  '@core/helpers/color/updateElementColor',
  () =>
    (...args: any[]) =>
      mockUpdateElementColor(...args),
);

function tick() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

const tActionPanel = i18n.lang.beambox.right_panel.object_panel.actions_panel;
const mockAutoFit = jest.fn();

jest.mock('@core/app/svgedit/operations/autoFit', () => ({
  autoFit: mockAutoFit,
}));

const mockAddCanvasImageAsReference = jest.fn();

jest.mock('@core/app/components/AiGenerate/utils/addCanvasImageAsReference', () => ({
  addCanvasImageAsReference: (...args: any[]) => mockAddCanvasImageAsReference(...args),
  USE_IN_AI_CREATE_ID: 'use-in-ai-create',
}));

const mockShowArrayModal = jest.fn();

jest.mock('@core/app/components/dialogs/ArrayModal', () => ({
  showArrayModal: (...args: any[]) => mockShowArrayModal(...args),
}));

jest.mock('@core/helpers/image-edit-workers', () => ({}));

const mockPrepareAlphaOutline = jest.fn();

jest.mock('@core/helpers/swiftray-trace/oneClick', () => ({
  prepareAlphaOutline: (...args: unknown[]) => mockPrepareAlphaOutline(...args),
}));

const mockShowTracePreview = jest.fn();

jest.mock('@core/app/components/dialogs/TracePreview', () => ({
  showTracePreview: (...args: unknown[]) => mockShowTracePreview(...args),
}));

const mockShowTrim = jest.fn();

jest.mock('@core/app/components/dialogs/IntersectionTrim', () => ({
  showIntersectionTrim: (element: SVGElement) => mockShowTrim(element),
}));

const mockShowSimplifyPreview = jest.fn();

jest.mock('@core/app/components/dialogs/SimplifyPreview', () => ({
  showSimplifyPreview: (element: SVGPathElement) => mockShowSimplifyPreview(element),
}));

const mockShowOffsetModal = jest.fn();

jest.mock('@core/app/components/dialogs/OffsetModal', () => ({
  showOffsetModal: (...args: any[]) => mockShowOffsetModal(...args),
}));

import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';

import ActionsPanel from './ActionsPanel';

describe('should render correctly', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockGetVariableTextType.mockReturnValue(VariableTextType.NONE);
  });

  test('no elements', () => {
    const { container } = render(<ActionsPanel elem={null as unknown as SVGElement} />);

    expect(container).toMatchSnapshot();
  });

  test.each(['text', 'path', 'g', 'use', 'rect', 'circle', 'image'])(
    'shows Stamp Maker only under conversions on a laser layer for %s',
    async (tag) => {
      document.body.innerHTML = `<svg><g class="layer"><${tag} id="art"/></g></svg>`;

      const layer = document.querySelector('.layer')!;

      mockGetObjectLayer.mockReturnValue({ elem: layer });

      const elem = document.querySelector<SVGElement>('#art')!;

      mockGetSelectedElements.mockReturnValue([elem]);

      const { container } = render(<ActionsPanel elem={elem} />);
      const button = container.querySelector('#stampMakerPanel')!;

      expect(button.closest('[role="group"]')).toHaveAccessibleName(
        i18n.lang.beambox.right_panel.object_panel.section_title.conversions,
      );
      fireEvent.click(button);
      expect(mockShowStampMakerPanel).toHaveBeenCalledTimes(1);
      await act(async () => layer.setAttribute('data-module', '5'));
      expect(container.querySelector('#stampMakerPanel')).toBeNull();
    },
  );

  test('image', async () => {
    mockGetObjectLayer.mockReturnValue({ elem: document.createElement('g') });
    document.body.innerHTML = '<svg><image id="svg_1" /></svg>';
    mockGetSelectedElements.mockReturnValue([]);

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    const blob = new Blob();

    getFileFromDialog.mockResolvedValueOnce(blob);

    fireEvent.click(getByText(tActionPanel.replace_with));
    await tick();
    expect(getFileFromDialog).toHaveBeenCalledTimes(1);
    expect(getFileFromDialog).toHaveBeenNthCalledWith(1, {
      filters: [
        {
          extensions: ['png', 'jpg', 'jpeg', 'jpe', 'jif', 'jfif', 'jfi', 'bmp', 'jp2', 'j2k', 'jpf', 'jpx', 'jpm'],
          name: 'Images',
        },
      ],
    });
    expect(replaceBitmap).toHaveBeenCalledTimes(1);
    expect(replaceBitmap).toHaveBeenNthCalledWith(1, blob, document.getElementById('svg_1'));

    jest.resetAllMocks();
    getFileFromDialog.mockResolvedValueOnce(null);
    fireEvent.click(getByText(tActionPanel.replace_with));
    await tick();
    expect(replaceBitmap).not.toHaveBeenCalled();

    fireEvent.click(getByText(tActionPanel.ai_bg_removal));
    expect(mockRemoveBackground).toHaveBeenCalledTimes(1);
    expect(mockRemoveBackground).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'));

    fireEvent.click(getByText(tActionPanel.trace));
    expect(mockTraceImage).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText(tActionPanel.grading));
    expect(mockShowCurvePanel).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText(tActionPanel.sharpen));
    expect(mockShowSharpenPanel).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText(tActionPanel.crop));
    expect(mockShowCropPanel).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Stamp Maker'));
    expect(mockShowStampMakerPanel).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText(tActionPanel.invert));
    expect(colorInvert).toHaveBeenCalledTimes(1);
    expect(colorInvert).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'));

    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
  });

  test('text', async () => {
    Object.defineProperty(window, 'FLUX', { value: { version: 'web' }, writable: true });
    document.body.innerHTML = '<text id="svg_1" />';

    const { container, getByText, rerender } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    convertTextToPathFontFunc.mockResolvedValueOnce({ path: null });
    fireEvent.click(getByText(tActionPanel.to_path));
    await tick();
    expect(dispatchConvertToPath).toHaveBeenCalledTimes(1);
    expect(dispatchConvertToPath).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'), {
      isToSelect: true,
      splitText: true,
    });

    convertTextToPathFontFunc.mockResolvedValueOnce({ path: null });
    fireEvent.click(getByText(tActionPanel.weld_text));
    await tick();
    expect(convertTextToPath).toHaveBeenCalledTimes(1);
    expect(convertTextToPath).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'), {
      isToSelect: true,
      weldingTexts: true,
    });

    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);

    mockGetVariableTextType.mockReturnValue(VariableTextType.NUMBER);
    rerender(<ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />);
    expect(container).toMatchSnapshot();
  });

  test.each([
    ['path', '#edit_path'],
    ['rect', '#array'],
    ['text', '#weld'],
    ['use', '#disassemble_use'],
    ['g', '#offset'],
  ])('keeps named command groups in reading order for %s', (tag, action) => {
    const elem = document.createElementNS('http://www.w3.org/2000/svg', tag);
    const { getAllByRole } = render(<ActionsPanel elem={elem} />);
    const titles = i18n.lang.beambox.right_panel.object_panel.section_title;
    const groups = getAllByRole('group');

    expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual([
      titles.actions,
      titles.conversions,
      titles.optimizations,
    ]);
    expect(groups[0].querySelector(action)).toBeEnabled();
    expect(groups[1].querySelector('#to_image')).toBeEnabled();
    expect(groups[2].querySelector('#smart-nest')).toBeEnabled();
  });

  test('text turned into a single-line font disables welding', async () => {
    document.body.innerHTML = '<text id="svg_1" />';

    const text = document.getElementById('svg_1') as unknown as SVGElement;
    const { getByText } = render(<ActionsPanel elem={text} />);
    const weldButton = () => getByText(tActionPanel.weld_text).closest('button');

    expect(weldButton()).not.toBeDisabled();

    // set from the text options panel, not through a rerender of this panel
    await act(async () => {
      text.setAttribute('data-single-line', 'true');
      await tick();
    });
    expect(weldButton()).toBeDisabled();
    expect(weldButton()).toHaveAttribute('aria-description', tActionPanel.disabled_by_single_line_font);

    await act(async () => {
      text.removeAttribute('data-single-line');
      await tick();
    });
    expect(weldButton()).not.toBeDisabled();
  });

  test('path from the Noun Project cannot be edited', () => {
    // licensed artwork: the same reason exports leave it out
    document.body.innerHTML = '<path id="svg_1" data-np="1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container.querySelector('#edit_path')).toBeDisabled();
    expect(container.querySelector('#simplify-preview')).toBeDisabled();

    fireEvent.click(getByText(tActionPanel.edit_path));
    expect(pathActions.toEditMode).not.toHaveBeenCalled();

    // the rest of the path actions stay available
    fireEvent.click(getByText(tActionPanel.decompose_path));
    expect(decomposePath).toHaveBeenCalledTimes(1);
  });

  test('path', () => {
    document.body.innerHTML = '<path id="svg_1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(i18n.lang.simplify_preview.button));
    expect(mockShowSimplifyPreview).toHaveBeenCalledWith(document.getElementById('svg_1'));
    expect(simplifyPath).not.toHaveBeenCalled();
    fireEvent.click(getByText(tActionPanel.simplify));
    expect(simplifyPath).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.edit_path));
    expect(pathActions.toEditMode).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.decompose_path));
    expect(decomposePath).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.offset));
    expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
  });

  test('trim follows the current three-line selection and its dash settings', async () => {
    document.body.innerHTML = `<svg id="svgcontent"><g class="layer"/>
      <g data-tempgroup="true">
        <path fill="none" stroke="blue" d="M0 50H400"/>
        <path fill="none" stroke="blue" d="M100 0V100"/>
        <line fill="none" stroke="blue" x1="300" x2="300" y2="100"/>
      </g></svg>`;

    const group = document.querySelector<SVGGElement>('[data-tempgroup]')!;
    const identity = Object.assign(new DOMMatrix(), { transformPoint: (p: DOMPoint) => p });
    const matrix = jest.spyOn(curveModel, 'matrixToCanvas').mockReturnValue(identity);

    mockGetObjectLayer.mockReturnValue({ elem: document.querySelector('.layer') });

    const { getByText, queryByText, rerender } = render(<ActionsPanel elem={group} />);
    const title = i18n.lang.trim_intersections.title;

    fireEvent.click(getByText(title));
    expect(mockShowTrim).toHaveBeenCalledWith(group);
    await act(async () => group.firstElementChild!.setAttribute('stroke-dasharray', '5 5'));
    expect(queryByText(title)).toBeNull();
    await act(async () => group.firstElementChild!.removeAttribute('stroke-dasharray'));
    expect(getByText(title)).toBeInTheDocument();
    rerender(<ActionsPanel elem={group} is3d />);
    expect(queryByText(title)).toBeNull();
    matrix.mockRestore();
  });

  test('disables path-only actions for a retained 3D path source', () => {
    document.body.innerHTML = '<rect id="svg_1" data-stl="1" />';

    const { container } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} is3d typeOverride="path" />,
    );

    expect(container.querySelector('button#simplify-preview')).toBeNull();
    expect(container.querySelector('button#edit_path')).toBeDisabled();
    expect(container.querySelector('button#decompose_path')).toBeDisabled();
    expect(container.querySelector('button#offset')).toBeDisabled();
    expect(container.querySelector('button#array')).toBeEnabled();
  });

  describe('button descriptions', () => {
    const hover = async (button: Element) => {
      await act(async () => {
        fireEvent.mouseEnter(button.parentElement as Element);
        await new Promise((resolve) => setTimeout(resolve, 200));
      });
    };

    describe('AI image tools', () => {
      const signInHint = (label: string) => `Sign in to your FLUX account to use ${label}, an AI image tool.`;

      test.each([
        ['bg-removal', 'ai_bg_removal'],
        ['upscale', 'ai_upscale'],
      ] as const)('signed out, %s says it needs a FLUX account', async (id, key) => {
        (getCurrentUser as jest.Mock).mockReturnValue(null);
        document.body.innerHTML = '<image id="svg_1" />';

        const { container, findByText } = render(
          <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
        );
        const button = container.querySelector(`button#${id}`) as Element;

        expect(button).toHaveAttribute('aria-description', signInHint(tActionPanel[key]));
        await hover(button);
        expect(await findByText(signInHint(tActionPanel[key]))).toBeInTheDocument();
      });

      test('signed in, the AI tools have no sign-in hint', () => {
        (getCurrentUser as jest.Mock).mockReturnValue({ email: 'a@b.c', info: {} });
        document.body.innerHTML = '<image id="svg_1" />';

        const { container } = render(<ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />);

        expect(container.querySelector('button#bg-removal')).not.toHaveAttribute('aria-description');
        expect(container.querySelector('button#upscale')).not.toHaveAttribute('aria-description');
        expect(container.querySelector('button#upscale')).toHaveAttribute('title', tActionPanel.ai_upscale);
      });

      test('the hint goes away when the user signs in', () => {
        (getCurrentUser as jest.Mock).mockReturnValue(null);
        document.body.innerHTML = '<image id="svg_1" />';

        const { container, unmount } = render(
          <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
        );
        const onUpdateUser = (fluxIDEvents.on as jest.Mock).mock.calls.find(([event]) => event === 'update-user')?.[1];

        expect(container.querySelector('button#upscale')).toHaveAttribute('aria-description');
        (getCurrentUser as jest.Mock).mockReturnValue({ email: 'a@b.c', info: {} });
        act(() => onUpdateUser());
        expect(container.querySelector('button#upscale')).not.toHaveAttribute('aria-description');

        unmount();
        expect(fluxIDEvents.off).toHaveBeenCalledWith('update-user', onUpdateUser);
      });
    });

    test('an enabled Offset button explains what it does instead of repeating its label', async () => {
      document.body.innerHTML = '<path id="svg_1" />';

      const { container, findByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );
      const offset = container.querySelector('button#offset') as Element;

      expect(offset).not.toHaveAttribute('title');
      await hover(offset);
      expect(await findByText(tActionPanel.offset_desc)).toBeInTheDocument();
    });

    test('a disabled Offset button does not show the description', async () => {
      document.body.innerHTML = '<rect id="svg_1" data-stl="1" />';

      const { container, queryByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} is3d typeOverride="path" />,
      );

      await hover(container.querySelector('button#offset') as Element);
      expect(queryByText(tActionPanel.offset_desc)).not.toBeInTheDocument();
    });

    test.each([
      ['tab', 'tab_desc'],
      ['auto-fit', 'auto_fit_desc'],
      ['smart-nest', 'smart_nest_desc'],
    ] as const)('an enabled %s button shows its description', async (id, key) => {
      document.body.innerHTML = '<path id="svg_1" />';

      const { container, findByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );
      const button = container.querySelector(`button#${id}`) as Element;

      expect(button).toBeEnabled();
      expect(button).not.toHaveAttribute('title');
      await hover(button);
      expect(await findByText(tActionPanel[key])).toBeInTheDocument();
    });

    test('a Tabs button disabled by infill still explains why instead of describing itself', async () => {
      document.body.innerHTML = '<path id="svg_1" fill="#000000" />';

      const { container, findByText, queryByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );
      const tabButton = container.querySelector('button#tab') as Element;

      expect(tabButton).toBeDisabled();
      expect(tabButton).toHaveAttribute('aria-description', tActionPanel.disabled_by_infilled);
      await hover(tabButton);
      expect(await findByText(tActionPanel.disabled_by_infilled)).toBeInTheDocument();
      expect(queryByText(tActionPanel.tab_desc)).not.toBeInTheDocument();
    });

    test('Decompose shows its full name and what it does', async () => {
      document.body.innerHTML = '<path id="svg_1" />';

      const { container, findByRole } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );
      const button = container.querySelector('button#decompose_path') as Element;

      expect(button).not.toHaveAttribute('title');
      expect(button).toHaveAttribute('aria-description', tActionPanel.decompose_path_desc);
      await hover(button);

      const tooltip = await findByRole('tooltip');

      expect(tooltip).toHaveTextContent(tActionPanel.decompose_path);
      expect(tooltip).toHaveTextContent(tActionPanel.decompose_path_desc);
    });

    test('the tooltip also opens on keyboard focus', async () => {
      document.body.innerHTML = '<path id="svg_1" />';

      const { container, findByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );

      await act(async () => {
        fireEvent.focus(container.querySelector('button#decompose_path') as Element);
        await new Promise((resolve) => setTimeout(resolve, 200));
      });
      expect(await findByText(tActionPanel.decompose_path_desc)).toBeInTheDocument();
    });

    test.each([
      ['one path', '<path id="svg_1" />'],
      ['several paths', '<svg><g id="svg_1" data-tempgroup="true"><path id="svg_2" /><path id="svg_3" /></g></svg>'],
    ])('Simplify on %s explains what it does', async (_, html) => {
      document.body.innerHTML = html;

      const { container, findByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );
      const button = container.querySelector('button#simplify') as Element;

      expect(button).not.toHaveAttribute('title');
      await hover(button);
      expect(await findByText(tActionPanel.simplify_desc)).toBeInTheDocument();
    });

    test.each([
      ['one text object', '<text id="svg_1" />'],
      ['multiple texts', '<svg><g id="svg_1" data-tempgroup="true"><text id="svg_2" /><text id="svg_3" /></g></svg>'],
    ])('Weld Text explains the loss of editable text for %s', async (_, html) => {
      document.body.innerHTML = html;

      const { container, findByRole } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );
      const button = container.querySelector('button#weld') as Element;

      expect(button).toHaveAttribute('aria-description', tActionPanel.weld_text_desc);
      await hover(button);

      const tooltip = await findByRole('tooltip');

      expect(tooltip).toHaveTextContent(tActionPanel.weld_text);
      expect(tooltip).toHaveTextContent(tActionPanel.weld_text_desc);
    });

    test('Disassemble explains what it does', async () => {
      document.body.innerHTML = '<use id="svg_1" />';

      const { container, findByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );

      await hover(container.querySelector('button#disassemble_use') as Element);
      expect(await findByText(tActionPanel.disassemble_use_desc)).toBeInTheDocument();
    });

    test('a Disassemble button disabled by variable text shows the reason instead', async () => {
      document.body.innerHTML = '<use id="svg_1" />';
      mockGetVariableTextType.mockReturnValue(VariableTextType.NUMBER);

      const { container, findByText, queryByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );
      const button = container.querySelector('button#disassemble_use') as Element;

      expect(button).toBeDisabled();
      expect(button).toHaveAttribute('aria-description', tActionPanel.disabled_by_variable_text);
      await hover(button);
      expect(await findByText(tActionPanel.disabled_by_variable_text)).toBeInTheDocument();
      expect(queryByText(tActionPanel.disassemble_use_desc)).not.toBeInTheDocument();
    });

    test.each([
      ['trace', 'trace_desc'],
      ['potrace', 'outline_desc'],
    ] as const)('the image %s button says what it produces and what happens to the original', async (id, key) => {
      document.body.innerHTML = '<image id="svg_1" />';

      const { container, findByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );
      const button = container.querySelector(`button#${id}`) as Element;

      expect(button).not.toHaveAttribute('title');
      expect(button).toHaveAttribute('aria-description', tActionPanel[key]);
      await hover(button);
      expect(await findByText(tActionPanel[key])).toBeInTheDocument();
    });

    test('a Trace button disabled by gradient shows the reason instead', async () => {
      document.body.innerHTML = '<image id="svg_1" data-shading="true" />';

      const { container, findByText, queryByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );
      const button = container.querySelector('button#trace') as Element;

      expect(button).toBeDisabled();
      expect(button).toHaveAttribute('aria-description', tActionPanel.disabled_by_gradient);
      await hover(button);
      expect(await findByText(tActionPanel.disabled_by_gradient)).toBeInTheDocument();
      expect(queryByText(tActionPanel.trace_desc)).not.toBeInTheDocument();
    });

    test('buttons without a description keep their label as title and their disabled tooltip', async () => {
      document.body.innerHTML = '<path id="svg_1" data-np="1" />';

      const { container, findByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );
      const editPath = container.querySelector('button#edit_path') as Element;

      expect(editPath).toHaveAttribute('title', tActionPanel.edit_path);
      await hover(editPath);
      expect(await findByText(tActionPanel.disabled_by_noun_project)).toBeInTheDocument();
    });
  });

  test.each(['image', 'use'])('groups desktop bitmap commands by purpose for %s', (tag) => {
    document.body.innerHTML = `
      <svg>
        <symbol id="source" data-bitmap="1"><image href="blob:photo" /></symbol>
        <image href="blob:photo" />
        <use data-bitmap="1" href="#source" />
      </svg>`;

    const element = document.querySelector<SVGElement>(`svg > ${tag}`)!;

    mockGetSelectedElements.mockReturnValue([element]);

    const { getByRole } = render(<ActionsPanel elem={element} />);
    const titles = i18n.lang.beambox.right_panel.object_panel.section_title;
    const group = (name: string) => within(getByRole('group', { name }));
    const actions = group(titles.actions);
    const conversions = group(titles.conversions);

    expect(actions.getByRole('button', { name: tActionPanel.replace_with })).toBeEnabled();
    expect(actions.getByRole('button', { name: tActionPanel.replace_fit })).toBeEnabled();
    expect(actions.getByRole('button', { name: tActionPanel.save_processed_png })).toBeEnabled();
    expect(conversions.getByRole('button', { name: tActionPanel.outline })).toBeEnabled();
    expect(conversions.getByRole('button', { name: i18n.lang.trace_preview.alpha_options })).toHaveAttribute(
      'aria-haspopup',
      'menu',
    );

    const preview = conversions.getByRole('button', { name: i18n.lang.trace_preview.title });
    const centerline = conversions.getByRole('button', { name: i18n.lang.trace_preview.centerline });

    expect(preview).toBeEnabled();
    expect(centerline).toBeEnabled();
    expect(preview.parentElement?.nextElementSibling).toContainElement(centerline);
    fireEvent.click(centerline);
    expect(mockShowTracePreview).toHaveBeenCalledWith(element, 'centerline');
    expect(group(titles.optimizations).getByRole('button', { name: tActionPanel.ai_bg_removal })).toBeEnabled();
  });

  test('offers preview for gradient images while keeping one-click Trace disabled', () => {
    document.body.innerHTML = '<svg><image href="data:image/png;base64,XY" data-shading="true" /></svg>';

    const image = document.querySelector('image')!;

    mockGetSelectedElements.mockReturnValue([image]);

    const { container, getByRole } = render(<ActionsPanel elem={image} />);
    const preview = getByRole('button', { name: i18n.lang.trace_preview.title });

    expect(container.querySelector('#trace')).toBeDisabled();
    expect(container.querySelector('#potrace')).toBeEnabled();
    fireEvent.click(preview);
    expect(mockShowTracePreview).toHaveBeenCalledWith(image);
    fireEvent.click(getByRole('button', { name: i18n.lang.trace_preview.centerline }));
    expect(mockShowTracePreview).toHaveBeenLastCalledWith(image, 'centerline');
    expect(mockTraceImage).not.toHaveBeenCalled();
    expect(mockPotrace).not.toHaveBeenCalled();
  });

  test('opens the transparency preview on demand and retains the one-click Outline command', async () => {
    document.body.innerHTML = '<svg><image href="blob:cutout" data-shading="true" /></svg>';

    const image = document.querySelector('image')!;
    const preview = { target: { element: image } };

    mockGetSelectedElements.mockReturnValue([image]);
    mockPrepareAlphaOutline.mockResolvedValue(preview);

    const { container, findByText, getByRole } = render(<ActionsPanel elem={image} />);
    const options = getByRole('button', { name: i18n.lang.trace_preview.alpha_options });

    fireEvent.click(container.querySelector('#potrace')!);
    expect(mockPotrace).toHaveBeenCalledWith(image);
    expect(mockPrepareAlphaOutline).not.toHaveBeenCalled();
    fireEvent.click(options);
    fireEvent.click(await findByText(`${i18n.lang.trace_preview.alpha}…`));
    expect(mockShowTracePreview).toHaveBeenCalledWith(preview);
    expect(mockPotrace).toHaveBeenCalledTimes(1);
    expect(mockPrepareAlphaOutline.mock.calls[0][1].aborted).toBe(true);
  });

  test('explains why opaque or empty images have no transparency action', async () => {
    document.body.innerHTML = '<svg><image href="blob:opaque" /></svg>';

    const image = document.querySelector('image')!;

    mockGetSelectedElements.mockReturnValue([image]);
    mockPrepareAlphaOutline.mockResolvedValue(null);

    const { findByText, getByRole } = render(<ActionsPanel elem={image} />);

    fireEvent.click(getByRole('button', { name: i18n.lang.trace_preview.alpha_options }));
    expect((await findByText(i18n.lang.trace_preview.alpha_required)).closest('[role="menuitem"]')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(mockShowTracePreview).not.toHaveBeenCalled();
  });

  test('secondary bitmap actions follow the processed xlink and never replace the default command', async () => {
    document.body.innerHTML = '<svg><image id="photo" width="60" height="40" /></svg>';

    const image = document.querySelector('image')!;

    mockGetSelectedElements.mockReturnValue([image]);

    const { container, getByRole } = render(<ActionsPanel elem={image} />);
    const fit = getByRole('button', { name: tActionPanel.replace_fit });
    const save = getByRole('button', { name: tActionPanel.save_processed_png });

    expect(fit).toBeDisabled();
    expect(save).toBeDisabled();
    await act(async () => {
      image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', 'data:image/png;base64,XY');
    });
    expect(save).toBeEnabled();
    expect(fit).toBeEnabled();
    getFileFromDialog.mockResolvedValueOnce(null);
    fireEvent.click(fit);
    await tick();
    expect(getFileFromDialog).toHaveBeenCalledTimes(1);
    expect(replaceBitmap).not.toHaveBeenCalled();
    expect(container.querySelector('#replace_with')).toBeEnabled();
    await act(async () => {
      image.setAttribute('data-np', '1');
    });
    expect(save).toBeDisabled();
  });

  describe('Use in AI Create', () => {
    test('follows Generative Upscale for a single image and hands the image over', () => {
      document.body.innerHTML = '<image id="svg_1" />';

      const { container } = render(<ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />);
      const button = container.querySelector('button#use-in-ai-create') as HTMLElement;

      expect(button).toHaveTextContent(tActionPanel.use_in_ai_create);
      expect(container.querySelector('button#upscale')?.parentElement?.nextElementSibling).toContainElement(button);
      fireEvent.click(button);
      expect(mockAddCanvasImageAsReference).toHaveBeenCalledWith(document.getElementById('svg_1'));
    });

    test('is not offered for a 3D projection, a group or a multi-selection', () => {
      document.body.innerHTML =
        '<image id="svg_1" data-stl-photo="1" /><g id="svg_2"><image /></g><g id="svg_3" data-tempgroup="true"><image /><image /></g>';

      ['svg_1', 'svg_2', 'svg_3'].forEach((id) => {
        const { container, unmount } = render(
          <ActionsPanel
            elem={document.getElementById(id) as unknown as SVGElement}
            is3d={id === 'svg_1'}
            typeOverride={id === 'svg_1' ? 'image' : undefined}
          />,
        );

        expect(container.querySelector('#use-in-ai-create')).toBeNull();
        unmount();
      });
    });
  });

  test('keeps pixel-only photo actions available in 3D', () => {
    document.body.innerHTML = '<image id="svg_1" data-stl-photo="1" />';

    const { container } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} is3d typeOverride="image" />,
    );

    expect(container.querySelector('button#imageEditPanel')).toBeEnabled();
    expect(container.querySelector('button#bg-removal')).toBeEnabled();
    expect(container.querySelector('button#grading')).toBeEnabled();
    expect(container.querySelector('button#sharpen')).toBeEnabled();
    expect(container.querySelector('button#invert')).toBeEnabled();
    expect(container.querySelector('button#array')).toBeEnabled();
    expect(container.querySelector('button#replace_with')).toBeEnabled();
    expect(container.querySelector('#replace-to-fit')).toBeNull();
    expect(container.querySelector('#save-processed-png')).toBeNull();
    expect(container.querySelector('button#crop')).toBeDisabled();
    expect(container.querySelector('button#potrace')).toBeDisabled();
  });

  test('rect', () => {
    document.body.innerHTML = '<rect id="svg_1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(tActionPanel.to_path));
    expect(dispatchConvertToPath).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.offset));
    expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
  });

  test('ellipse', () => {
    document.body.innerHTML = '<ellipse id="svg_1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(tActionPanel.to_path));
    expect(dispatchConvertToPath).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.offset));
    expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
  });

  test('polygon', () => {
    document.body.innerHTML = '<polygon id="svg_1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(tActionPanel.to_path));
    expect(dispatchConvertToPath).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.offset));
    expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
  });

  test('line', () => {
    document.body.innerHTML = '<line id="svg_1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(tActionPanel.to_path));
    expect(dispatchConvertToPath).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.offset));
    expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
  });

  test('use', () => {
    document.body.innerHTML = '<use id="svg_1" />';

    const { container, getByText, rerender } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(tActionPanel.disassemble_use));
    expect(disassembleUse).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);

    mockGetVariableTextType.mockReturnValue(VariableTextType.NUMBER);
    rerender(<ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />);
    expect(container).toMatchSnapshot();
  });

  describe('g', () => {
    test('multiple selection', () => {
      document.body.innerHTML = `
        <g id="svg_3" data-tempgroup="true">
          <rect id="svg_1" />
          <ellipse id="svg_2" />
        </g>
      `;

      const { container, getByText } = render(
        <ActionsPanel elem={document.getElementById('svg_3') as unknown as SVGElement} />,
      );

      expect(container).toMatchSnapshot();

      fireEvent.click(getByText(tActionPanel.offset));
      expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText(tActionPanel.array));
      expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText(tActionPanel.smart_nest));
      expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
    });

    test('multiple selection with use', () => {
      // Real SVG namespace so nodeName is lowercase, as on the canvas
      document.body.innerHTML = `
        <svg>
          <g id="svg_3" data-tempgroup="true">
            <use id="svg_1" />
            <use id="svg_2" />
          </g>
        </svg>
      `;

      const { container, getByText, rerender } = render(
        <ActionsPanel elem={document.getElementById('svg_3') as unknown as SVGElement} />,
      );

      expect(container).toMatchSnapshot();

      fireEvent.click(getByText(tActionPanel.disassemble_use));
      expect(disassembleUse).toHaveBeenCalledTimes(1);

      mockGetVariableTextType.mockReturnValue(VariableTextType.NUMBER);
      rerender(<ActionsPanel elem={document.getElementById('svg_3') as unknown as SVGElement} />);
      expect(getByText(tActionPanel.disassemble_use).closest('button')).toBeDisabled();
    });

    test('convert check ignores the image border rect of a temp group', () => {
      document.body.innerHTML = `
        <svg>
          <g id="svg_3" data-tempgroup="true">
            <image id="svg_1" />
            <rect data-imageborder="true" />
            <path id="svg_2" />
          </g>
        </svg>
      `;
      useSelectedElementStore.setState({ canConvertToSymbol: true });

      render(<ActionsPanel elem={document.getElementById('svg_3') as unknown as SVGElement} />);

      expect(mockGetConvertBlockReason).toHaveBeenCalledWith([
        document.getElementById('svg_1'),
        document.getElementById('svg_2'),
      ]);
      useSelectedElementStore.setState({ canConvertToSymbol: false });
    });

    test('single selection', () => {
      document.body.innerHTML = '<g id="svg_1" />';

      const { container, getByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );

      expect(container).toMatchSnapshot();

      fireEvent.click(getByText(tActionPanel.array));
      expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText(tActionPanel.smart_nest));
      expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
    });
  });
});

describe('should render correctly in mobile', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useScreenStore.setState({ isMobile: true });
    mockGetVariableTextType.mockReturnValue(VariableTextType.NONE);
  });

  test('no elements', () => {
    const { container } = render(<ActionsPanel elem={null as unknown as SVGElement} />);

    expect(container).toMatchSnapshot();
  });

  test('the two conversions keep their own names, apart from each other and from the image Outline tool', () => {
    document.body.innerHTML = '<rect id="svg_1" />';

    const { container, getByText, queryByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );
    const toPath = container.querySelector('#to_path');
    const toImage = container.querySelector('#to_image');

    expect(toPath).toHaveTextContent(tActionPanel.to_path);
    expect(toImage).toHaveTextContent(tActionPanel.to_image);
    expect(toPath?.textContent).not.toBe(toImage?.textContent);
    expect(queryByText(tActionPanel.outline)).not.toBeInTheDocument();

    fireEvent.click(getByText(tActionPanel.to_image));
    expect(convertSvgToImage).toHaveBeenCalledTimes(1);
    expect(dispatchConvertToPath).not.toHaveBeenCalled();

    fireEvent.click(getByText(tActionPanel.to_path));
    expect(dispatchConvertToPath).toHaveBeenCalledTimes(1);
  });

  test('Use in AI Create sits between upscale and Smart Nest, named in full, and works from the keyboard', () => {
    document.body.innerHTML = '<image id="svg_1" />';

    const { container, getByRole } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );
    const item = getByRole('button', { name: tActionPanel.use_in_ai_create });

    expect(item.id).toBe('use-in-ai-create');
    expect(item).toHaveTextContent(i18n.lang.beambox.ai_generate.header.title);
    expect(item.previousElementSibling?.id).toBe('upscale');
    expect(item.nextElementSibling?.id).toBe('smart-nest');
    expect(container.querySelectorAll('[tabindex="0"]#use-in-ai-create')).toHaveLength(1);

    fireEvent.keyDown(item, { key: 'Enter' });
    expect(mockAddCanvasImageAsReference).toHaveBeenCalledWith(document.getElementById('svg_1'));
  });

  test('image', async () => {
    document.body.innerHTML = '<image id="svg_1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    const blob = new Blob();

    getFileFromDialog.mockResolvedValueOnce(blob);

    fireEvent.click(getByText(tActionPanel.replace_with_short));
    await tick();
    expect(getFileFromDialog).toHaveBeenCalledTimes(1);
    expect(getFileFromDialog).toHaveBeenNthCalledWith(1, {
      filters: [
        {
          extensions: ['png', 'jpg', 'jpeg', 'jpe', 'jif', 'jfif', 'jfi', 'bmp', 'jp2', 'j2k', 'jpf', 'jpx', 'jpm'],
          name: 'Images',
        },
      ],
    });
    expect(replaceBitmap).toHaveBeenCalledTimes(1);
    expect(replaceBitmap).toHaveBeenNthCalledWith(1, blob, document.getElementById('svg_1'));

    jest.resetAllMocks();
    getFileFromDialog.mockResolvedValueOnce(null);
    fireEvent.click(getByText(tActionPanel.replace_with_short));
    await tick();
    expect(replaceBitmap).not.toHaveBeenCalled();

    fireEvent.click(getByText(tActionPanel.outline_mobile));
    expect(mockPotrace).toHaveBeenCalledTimes(1);
    expect(mockPotrace).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'));

    fireEvent.click(getByText(tActionPanel.brightness));
    expect(mockShowCurvePanel).toHaveBeenCalledTimes(1);

    mockCheckConnection.mockReturnValueOnce(true);
    fireEvent.click(getByText(tActionPanel.sharpen));
    expect(mockShowSharpenPanel).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText(tActionPanel.crop));
    expect(mockShowCropPanel).toHaveBeenCalledTimes(1);

    // Note: Stamp Maker button is not available in mobile view

    fireEvent.click(getByText(tActionPanel.invert));
    expect(colorInvert).toHaveBeenCalledTimes(1);
    expect(colorInvert).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'));

    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText(tActionPanel.trace_mobile));
    expect(mockTraceImage).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText(tActionPanel.ai_bg_removal_short));
    expect(mockRemoveBackground).toHaveBeenCalledTimes(1);
    expect(mockRemoveBackground).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'));
  });

  test('text', async () => {
    Object.defineProperty(window, 'FLUX', {
      value: {
        version: 'web',
      },
      writable: true,
    });
    document.body.innerHTML = '<text id="svg_1" />';

    const { container, getByText, rerender } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    convertTextToPathFontFunc.mockResolvedValueOnce({ path: null });
    fireEvent.click(getByText(tActionPanel.to_path));
    await tick();
    expect(dispatchConvertToPath).toHaveBeenCalledTimes(1);
    expect(dispatchConvertToPath).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'), {
      isToSelect: true,
      splitText: true,
    });

    fireEvent.click(getByText(tActionPanel.weld_text));
    await tick();
    expect(convertTextToPath).toHaveBeenCalledTimes(1);
    expect(convertTextToPath).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'), {
      isToSelect: true,
      weldingTexts: true,
    });

    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);

    mockGetVariableTextType.mockReturnValue(VariableTextType.NUMBER);
    rerender(<ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />);
    expect(container).toMatchSnapshot();
  });

  test('path', () => {
    document.body.innerHTML = '<path id="svg_1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(tActionPanel.edit_path));
    expect(pathActions.toEditMode).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.decompose_path));
    expect(decomposePath).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.offset));
    expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
  });

  test('rect', () => {
    document.body.innerHTML = '<rect id="svg_1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(tActionPanel.to_path));
    fireEvent.click(getByText(tActionPanel.offset));
    expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
  });

  test('ellipse', () => {
    document.body.innerHTML = '<ellipse id="svg_1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(tActionPanel.to_path));
    expect(dispatchConvertToPath).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.offset));
    expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
  });

  test('polygon', () => {
    document.body.innerHTML = '<polygon id="svg_1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(tActionPanel.to_path));
    expect(dispatchConvertToPath).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.offset));
    expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
  });

  test('line', () => {
    document.body.innerHTML = '<line id="svg_1" />';

    const { container, getByText } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(tActionPanel.to_path));
    expect(dispatchConvertToPath).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.offset));
    expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
  });

  test('use', () => {
    document.body.innerHTML = '<use id="svg_1" />';

    const { container, getByText, rerender } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText(tActionPanel.disassemble_use));
    expect(disassembleUse).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.array));
    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText(tActionPanel.smart_nest));
    expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);

    mockGetVariableTextType.mockReturnValue(VariableTextType.NUMBER);
    rerender(<ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />);
    expect(container).toMatchSnapshot();
  });

  describe('g', () => {
    test('multiple selection', () => {
      document.body.innerHTML = `
        <g id="svg_3" data-tempgroup="true">
          <rect id="svg_1" />
          <ellipse id="svg_2" />
        </g>
      `;

      const { container, getByText } = render(
        <ActionsPanel elem={document.getElementById('svg_3') as unknown as SVGElement} />,
      );

      expect(container).toMatchSnapshot();
      fireEvent.click(getByText(tActionPanel.offset));
      expect(mockShowOffsetModal).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText(tActionPanel.array));
      expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText(tActionPanel.smart_nest));
      expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
    });

    test('single selection', () => {
      document.body.innerHTML = '<g id="svg_1" />';

      const { container, getByText } = render(
        <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} />,
      );

      expect(container).toMatchSnapshot();
      fireEvent.click(getByText(tActionPanel.array));
      expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText(tActionPanel.smart_nest));
      expect(mockSvgNestButtons).toHaveBeenCalledTimes(1);
    });
  });
});

describe('text on path tells where the text moved', () => {
  const layers: Record<string, { elem: Element; title: string }> = {};
  const layer = (title: string) => {
    layers[title] ??= { elem: document.createElement('g'), title };

    return layers[title];
  };

  /** pairs of [text layer, path layer]; texts and paths are given in canvas order */
  const attach = (pairs: Array<[string, string]>) => {
    const texts = pairs.map(() => document.createElementNS('http://www.w3.org/2000/svg', 'text'));
    const paths = pairs.map(() => document.createElementNS('http://www.w3.org/2000/svg', 'path'));
    const layerOf = new Map<Element, string>();

    pairs.forEach(([textLayer, pathLayer], i) => {
      layerOf.set(texts[i], textLayer);
      layerOf.set(paths[i], pathLayer);
    });
    mockGetObjectLayer.mockImplementation((elem: Element) => layer(layerOf.get(elem)!));
    // ungroupTempGroup returns elements in reverse order
    mockUngroupTempGroup.mockReturnValue([...texts, ...paths].reverse());
    mockGetSelectedElements.mockReturnValue([document.createElementNS('http://www.w3.org/2000/svg', 'g')]);
    document.body.innerHTML = `
      <svg><g id="svg_3" data-tempgroup="true"><text id="svg_1" /><path id="svg_2" /></g></svg>
    `;

    const { container } = render(<ActionsPanel elem={document.getElementById('svg_3') as unknown as SVGElement} />);

    fireEvent.click(container.querySelector('button#create_textpath') as Element);
  };

  beforeEach(() => {
    jest.resetAllMocks();
    mockGetVariableTextType.mockReturnValue(VariableTextType.NONE);
  });

  test('text on another layer: one message naming the path layer', () => {
    attach([['A', 'B']]);
    expect(attachTextToPath).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'Text moved to “B” and now uses the destination layer settings.',
        duration: 6,
        level: 3,
      }),
    );
  });

  test('text already on the path layer: no message', () => {
    attach([['A', 'A']]);
    expect(attachTextToPath).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  test('two pairs to the same other layer name it once', () => {
    attach([
      ['A', 'B'],
      ['A', 'B'],
    ]);
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage.mock.calls[0][0].content).toBe(
      'Text moved to “B” and now uses the destination layer settings.',
    );
  });

  test('two other layers are listed in pairing order; same-layer pairs add nothing', () => {
    attach([
      ['A', 'C'],
      ['A', 'A'],
      ['A', 'B'],
    ]);
    expect(mockOpenMessage.mock.calls[0][0].content).toBe(
      'Text moved to “C” and “B” and now uses the destination layer settings.',
    );
  });

  test('three other layers are counted', () => {
    attach([
      ['A', 'B'],
      ['A', 'C'],
      ['A', 'D'],
    ]);
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage.mock.calls[0][0].content).toBe(
      "Text moved to 3 layers. Each text object now uses its path's layer settings.",
    );
  });
});
