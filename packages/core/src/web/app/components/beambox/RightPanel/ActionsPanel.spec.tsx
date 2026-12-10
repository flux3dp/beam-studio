import React from 'react';

import { act, fireEvent, getAllByText, render } from '@testing-library/react';

import i18n from '@core/helpers/i18n';
import { VariableTextType } from '@core/interfaces/ObjectPanel';
import { useScreenStore } from '@core/app/stores/screenStore';

const mockShowCropPanel = jest.fn();
const mockSvgNestButtons = jest.fn();

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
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
const replaceBitmap = jest.fn();
const pathActions = {
  toEditMode: jest.fn(),
};

getSVGAsync.mockImplementation((callback: any) => {
  callback({
    Canvas: { decomposePath, pathActions },
    Editor: { replaceBitmap },
  });
});

const clearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection,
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

const mockShowArrayModal = jest.fn();

jest.mock('@core/app/components/dialogs/ArrayModal', () => ({
  showArrayModal: (...args: any[]) => mockShowArrayModal(...args),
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

  test('image', async () => {
    document.body.innerHTML = '<image id="svg_1" />';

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

  test('disables path-only actions for a retained 3D path source', () => {
    document.body.innerHTML = '<rect id="svg_1" data-stl="1" />';

    const { container } = render(
      <ActionsPanel elem={document.getElementById('svg_1') as unknown as SVGElement} is3d typeOverride="path" />,
    );

    expect(container.querySelector('button#edit_path')).toBeDisabled();
    expect(container.querySelector('button#decompose_path')).toBeDisabled();
    expect(container.querySelector('button#offset')).toBeDisabled();
    expect(container.querySelector('button#array')).toBeEnabled();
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

    fireEvent.click(getAllByText(container, tActionPanel.outline)[0]);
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

    fireEvent.click(getByText(tActionPanel.trace));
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
    fireEvent.click(getAllByText(container, tActionPanel.outline)[0]);
    await tick();
    expect(dispatchConvertToPath).toHaveBeenCalledTimes(1);
    expect(dispatchConvertToPath).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'), {
      isToSelect: true,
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

    fireEvent.click(getAllByText(container, tActionPanel.outline)[0]);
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

    fireEvent.click(getAllByText(container, tActionPanel.outline)[0]);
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

    fireEvent.click(getAllByText(container, tActionPanel.outline)[0]);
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

    fireEvent.click(getAllByText(container, tActionPanel.outline)[0]);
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
