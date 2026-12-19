import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import { ObjectPanelContext } from '../contexts/ObjectPanelContext';

const get = jest.fn();

jest.mock('@core/implementations/storage', () => ({
  get: () => get(),
  getStore: () => ({}),
}));

const mockIsFitText = jest.fn().mockReturnValue(false);
const mockGetIsVertical = jest.fn().mockReturnValue(false);

jest.mock('@core/app/svgedit/text/textedit', () => ({
  isFitText: (...args: any[]) => mockIsFitText(...args),
}));

jest.mock('@core/app/svgedit/text/textedit/getters', () => ({
  getIsVertical: (...args: any[]) => mockGetIsVertical(...args),
}));

const mockSetFitTextBBox = jest.fn();

jest.mock('@core/app/svgedit/text/fitText', () => ({
  setFitTextBBox: (...args: any[]) => mockSetFitTextBBox(...args),
}));

const mockReRenderImageSymbol = jest.fn();

jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({
  reRenderImageSymbol: (...args) => mockReRenderImageSymbol(...args),
}));

const mockChangeSelectedAttribute = jest.fn();
const mockSetSvgElemPosition = jest.fn();
const mockChangeSelectedAttributeNoUndo = jest.fn();
const setSvgElemSize = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) => {
    callback({
      Canvas: {
        changeSelectedAttribute: (...args) => mockChangeSelectedAttribute(...args),
        changeSelectedAttributeNoUndo: (...args) => mockChangeSelectedAttributeNoUndo(...args),
        setSvgElemPosition: (...args) => mockSetSvgElemPosition(...args),
        setSvgElemSize: (...args) => setSvgElemSize(...args),
      },
    });
  },
}));

const mockAddCommandToHistory = jest.fn();
const mockBeginUndoableChange = jest.fn();
const mockFinishUndoableChange = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args) => mockAddCommandToHistory(...args),
  beginUndoableChange: (...args) => mockBeginUndoableChange(...args),
  finishUndoableChange: (...args) => mockFinishUndoableChange(...args),
}));

const mockGetBBox = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBox: (...args: unknown[]) => mockGetBBox(...args),
}));

const mockSetRotationAngle = jest.fn();

jest.mock('@core/app/svgedit/transform/rotation', () => ({
  setRotationAngle: (...args) => mockSetRotationAngle(...args),
}));

const mockResizeSelector = jest.fn();

jest.mock('@core/app/svgedit/selector', () => ({
  resizeSelector: (...args) => mockResizeSelector(...args),
}));

jest.mock('./ShapeTransform', () => () => <div>Shape transform</div>);

jest.mock('./FlipButtons', () => () => <div>Mock FlipButtons</div>);

jest.mock('./PositionInput', () => ({ onChange, type, value }: any) => (
  <div>
    <div>Mock PositionInput</div>
    <div>type: {type}</div>
    <p>value: {value}</p>
    <button id={`position-${type}`} onClick={() => onChange(type, 100)} type="button">
      position-{type}
    </button>
  </div>
));

jest.mock('./SizeInput', () => ({ onBlur, onChange, type, value }: any) => (
  <div>
    <div>Mock SizeInput</div>
    <div>type: {type}</div>
    <p>value: {value}</p>
    <input
      id={`size-${type}`}
      onBlur={onBlur}
      onChange={(event) =>
        onChange(type === 'w' ? 'width' : type === 'h' ? 'height' : type, Number(event.target.value))
      }
    />
  </div>
));

jest.mock('./Rotation', () => ({ onChange, value }: any) => (
  <div>
    <div>Mock Rotation</div>
    <p>value: {value}</p>
    <button onBlur={() => onChange(1000, true)} onClick={() => onChange(1000)} type="button">
      rotation
    </button>
  </div>
));

jest.mock('./RatioLock', () => ({ isLocked, onClick }: any) => (
  <div>
    <div>Mock RatioLock</div>
    <p>isLocked: {isLocked ? 'true' : 'false'}</p>
    <button onClick={onClick} type="button">
      lock
    </button>
  </div>
));

const mockForceUpdate = jest.fn();

jest.mock('@core/helpers/use-force-update', () => () => mockForceUpdate);

const mockCreateBatchCommand = jest.fn();

jest.mock('@core/app/svgedit/history/HistoryCommandFactory', () => ({
  createBatchCommand: (...args) => mockCreateBatchCommand(...args),
}));

jest.mock('../ObjectPanelItem');

const mockGetDimensionValues = jest.fn();
const mockUpdateDimensionValues = jest.fn();

const mockElement = {
  getAttribute: jest.fn(),
  querySelectorAll: jest.fn(),
  setAttribute: jest.fn(),
  tagName: 'image',
};

import DimensionPanel from './DimensionPanel';

const renderDimensionPanel = (elem: any) => {
  return render(
    <ObjectPanelContext
      value={{ getDimensionValues: mockGetDimensionValues, updateDimensionValues: mockUpdateDimensionValues } as any}
    >
      <DimensionPanel elem={elem} />
    </ObjectPanelContext>,
  );
};

describe('test DimensionPanel', () => {
  test('refreshes rotated text-path coordinates on commit while keeping the original size', () => {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    group.setAttribute('data-textpath-g', '1');
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = { height: 200, rotation: 0, width: 1200, x: 1100, y: 1000 };
    });
    mockGetBBox.mockReturnValue({ height: 650, width: 1500, x: 1053, y: 799 });

    const { getByText } = renderDimensionPanel(group);

    fireEvent.click(getByText('rotation'));
    expect(mockGetBBox).not.toHaveBeenCalled();
    fireEvent.blur(getByText('rotation'));
    expect(mockGetBBox).toHaveBeenCalledTimes(1);
    expect(mockGetBBox).toHaveBeenCalledWith(group, { ignoreRotation: false, useShapeBounds: false });
    expect(mockUpdateDimensionValues).toHaveBeenLastCalledWith({ rotation: -80, x: 1053, y: 799 });
  });

  beforeEach(() => {
    jest.resetAllMocks();
    mockElement.querySelectorAll.mockReturnValue([]);
    mockElement.tagName = 'image';
  });

  test('no elements', () => {
    const { container } = renderDimensionPanel(null);

    expect(container).toMatchSnapshot();
  });

  test('unsupported element', () => {
    document.body.innerHTML = '<unsupported id="svg_1" />';

    const { container } = renderDimensionPanel(document.getElementById('svg_1'));

    expect(container).toMatchSnapshot();
  });

  it('shoud render correctly on desktop', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 4,
        isRatioFixed: true,
        rotation: 0,
        width: 3,
        x: 1,
        y: 2,
      };
    });

    const { container } = renderDimensionPanel(mockElement);

    expect(container).toMatchSnapshot();
  });

  it('shoud render correctly on mobile', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 4,
        isRatioFixed: true,
        rotation: 0,
        width: 3,
        x: 1,
        y: 2,
      };
    });

    const { container } = renderDimensionPanel(mockElement);

    expect(container).toMatchSnapshot();
  });

  test('change position', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 1526,
        isRatioFixed: true,
        rotation: 0,
        width: 1080,
        x: 0,
        y: 0,
      };
    });

    const { getByText } = renderDimensionPanel(mockElement);

    expect(mockGetDimensionValues).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('position-x'));
    expect(mockChangeSelectedAttribute).toHaveBeenCalledTimes(1);
    expect(mockChangeSelectedAttribute).toHaveBeenNthCalledWith(1, 'x', 1000, [mockElement]);
    expect(mockSetSvgElemPosition).not.toHaveBeenCalled();
    expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(1);
    expect(mockUpdateDimensionValues).toHaveBeenNthCalledWith(1, {
      x: 1000,
    });
    expect(mockForceUpdate).toHaveBeenCalledTimes(1);

    jest.resetAllMocks();

    fireEvent.click(getByText('position-y'));
    expect(mockChangeSelectedAttribute).toHaveBeenCalledTimes(1);
    expect(mockChangeSelectedAttribute).toHaveBeenNthCalledWith(1, 'y', 1000, [mockElement]);
    expect(mockSetSvgElemPosition).not.toHaveBeenCalled();
    expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(1);
    expect(mockUpdateDimensionValues).toHaveBeenNthCalledWith(1, {
      y: 1000,
    });
    expect(mockForceUpdate).toHaveBeenCalledTimes(1);
  });

  test('change rotation', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 300,
        isRatioFixed: true,
        rotation: 0,
        width: 200,
        x: 0,
        y: 0,
      };
    });

    const { getByText } = renderDimensionPanel(mockElement);

    expect(mockSetRotationAngle).not.toHaveBeenCalled();
    fireEvent.click(getByText('rotation'));
    expect(mockSetRotationAngle).toHaveBeenCalledTimes(1);
    expect(mockSetRotationAngle).toHaveBeenNthCalledWith(1, mockElement, -80, { addToHistory: false });
    expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(1);
    expect(mockUpdateDimensionValues).toHaveBeenNthCalledWith(1, {
      rotation: -80,
    });
    expect(mockForceUpdate).toHaveBeenCalledTimes(1);
  });

  test('change toggle ratio lock', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 300,
        isRatioFixed: true,
        rotation: 0,
        width: 200,
        x: 0,
        y: 0,
      };
    });

    const { getByText } = renderDimensionPanel(mockElement);

    expect(mockChangeSelectedAttribute).not.toHaveBeenCalled();
    mockElement.getAttribute.mockReturnValueOnce('true');
    fireEvent.click(getByText('lock'));
    expect(mockElement.getAttribute).toHaveBeenCalledWith('data-ratiofixed');
    expect(mockChangeSelectedAttribute).toHaveBeenCalledTimes(1);
    expect(mockChangeSelectedAttribute).toHaveBeenNthCalledWith(1, 'data-ratiofixed', 'false', [mockElement]);
    expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(1);
    expect(mockUpdateDimensionValues).toHaveBeenNthCalledWith(1, {
      isRatioFixed: false,
    });
  });

  test('change size', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 300,
        isRatioFixed: true,
        rotation: 0,
        width: 200,
        x: 0,
        y: 0,
      };
    });

    const { container } = renderDimensionPanel(mockElement);
    const inputW = container.querySelector('#size-w')!;

    expect(mockBeginUndoableChange).not.toHaveBeenCalled();
    expect(mockChangeSelectedAttributeNoUndo).not.toHaveBeenCalled();
    expect(mockFinishUndoableChange).not.toHaveBeenCalled();

    const mockCmd = { isEmpty: () => false };

    mockFinishUndoableChange.mockReturnValue(mockCmd);

    const addSubCommand = jest.fn();
    const isEmpty = jest.fn();

    mockCreateBatchCommand.mockReturnValue({
      addSubCommand,
      isEmpty,
    });
    fireEvent.change(inputW, { target: { value: '100' } });
    expect(mockBeginUndoableChange).toHaveBeenCalledTimes(2);
    expect(mockBeginUndoableChange).toHaveBeenNthCalledWith(1, 'width', [mockElement]);
    expect(mockBeginUndoableChange).toHaveBeenNthCalledWith(2, 'height', [mockElement]);
    expect(mockChangeSelectedAttributeNoUndo).toHaveBeenCalledTimes(2);
    expect(mockChangeSelectedAttributeNoUndo).toHaveBeenNthCalledWith(1, 'width', 1000, [mockElement]);
    expect(mockChangeSelectedAttributeNoUndo).toHaveBeenNthCalledWith(2, 'height', 1500, [mockElement]);
    expect(mockFinishUndoableChange).toHaveBeenCalledTimes(2);
    expect(mockCreateBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockCreateBatchCommand).toHaveBeenNthCalledWith(1, 'Object Panel Size Change');
    expect(addSubCommand).toHaveBeenCalledTimes(2);
    expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(1);
    expect(mockUpdateDimensionValues).toHaveBeenLastCalledWith({ height: 1500, width: 1000 });
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockForceUpdate).toHaveBeenCalledTimes(1);
    expect(mockReRenderImageSymbol).not.toHaveBeenCalled();
  });

  it('preserves the displayed proportions of a circle stretched inside a selection', () => {
    mockElement.tagName = 'circle';
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = { height: 400, width: 600 };
    });
    mockCreateBatchCommand.mockReturnValue({ addSubCommand: jest.fn(), isEmpty: () => false });

    const { container } = renderDimensionPanel(mockElement);

    fireEvent.change(container.querySelector('#size-w')!, { target: { value: '90' } });
    expect(setSvgElemSize).toHaveBeenCalledTimes(1);
    expect(setSvgElemSize).toHaveBeenCalledWith('width', 900);
    expect(mockUpdateDimensionValues).toHaveBeenCalledWith({ height: 600, width: 900 });
  });

  it('skips zero height when resizing an aspect-locked horizontal path', () => {
    mockElement.tagName = 'path';
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = { height: 0, isRatioFixed: true, width: 300 };
    });
    mockCreateBatchCommand.mockReturnValue({ addSubCommand: jest.fn(), isEmpty: () => false });
    setSvgElemSize.mockClear();

    const { container } = renderDimensionPanel(mockElement);

    fireEvent.change(container.querySelector('#size-w')!, { target: { value: '55' } });
    expect(setSvgElemSize).toHaveBeenCalledTimes(1);
    expect(setSvgElemSize).toHaveBeenCalledWith('width', 550);
  });

  it.each(['0.001', '0.005'])('applies the diameter minimum to ellipse radius %s', (radius) => {
    mockElement.tagName = 'ellipse';
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = { rx: 300, ry: 200 };
    });
    mockCreateBatchCommand.mockReturnValue({ addSubCommand: jest.fn(), isEmpty: () => false });
    mockFinishUndoableChange.mockReturnValue({ isEmpty: () => false });

    const { container } = renderDimensionPanel(mockElement);

    fireEvent.change(container.querySelector('#size-rx')!, { target: { value: radius } });
    expect(mockChangeSelectedAttributeNoUndo).toHaveBeenCalledWith('rx', 0.05, [mockElement]);
    expect(mockUpdateDimensionValues).toHaveBeenCalledWith({ rx: 0.05 });
  });

  test('rerender image symbol', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 300,
        isRatioFixed: true,
        rotation: 0,
        width: 200,
        x: 0,
        y: 0,
      };
    });
    mockElement.tagName = 'use';

    const { container } = renderDimensionPanel(mockElement);
    const inputW = container.querySelector('#size-w')!;

    fireEvent.blur(inputW);
    expect(mockReRenderImageSymbol).toHaveBeenCalledTimes(1);
    expect(mockReRenderImageSymbol).toHaveBeenLastCalledWith(mockElement);
  });
});

describe('test DimensionPanel in mobile', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useScreenStore.setState({ isMobile: true });
    mockElement.querySelectorAll.mockReturnValue([]);
    mockElement.tagName = 'image';
  });

  test('no elements', () => {
    const { container } = renderDimensionPanel(null);

    expect(container).toMatchSnapshot();
  });

  test('unsupported element', () => {
    document.body.innerHTML = '<unsupported id="svg_1" />';

    const { container } = renderDimensionPanel(document.getElementById('svg_1'));

    expect(container).toMatchSnapshot();
  });

  it('shoud render correctly on desktop', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 4,
        isRatioFixed: true,
        rotation: 0,
        width: 3,
        x: 1,
        y: 2,
      };
    });

    const { container } = renderDimensionPanel(mockElement);

    expect(container).toMatchSnapshot();
  });

  it('shoud render correctly on mobile', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 4,
        isRatioFixed: true,
        rotation: 0,
        width: 3,
        x: 1,
        y: 2,
      };
    });

    const { container } = renderDimensionPanel(mockElement);

    expect(container).toMatchSnapshot();
  });

  test('change position', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 1526,
        isRatioFixed: true,
        rotation: 0,
        width: 1080,
        x: 0,
        y: 0,
      };
    });

    const { getByText } = renderDimensionPanel(mockElement);

    expect(mockGetDimensionValues).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('position-x'));
    expect(mockChangeSelectedAttribute).toHaveBeenCalledTimes(1);
    expect(mockChangeSelectedAttribute).toHaveBeenNthCalledWith(1, 'x', 1000, [mockElement]);
    expect(mockSetSvgElemPosition).not.toHaveBeenCalled();
    expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(1);
    expect(mockUpdateDimensionValues).toHaveBeenNthCalledWith(1, {
      x: 1000,
    });
    expect(mockForceUpdate).toHaveBeenCalledTimes(1);

    jest.resetAllMocks();

    fireEvent.click(getByText('position-y'));
    expect(mockChangeSelectedAttribute).toHaveBeenCalledTimes(1);
    expect(mockChangeSelectedAttribute).toHaveBeenNthCalledWith(1, 'y', 1000, [mockElement]);
    expect(mockSetSvgElemPosition).not.toHaveBeenCalled();
    expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(1);
    expect(mockUpdateDimensionValues).toHaveBeenNthCalledWith(1, {
      y: 1000,
    });
    expect(mockForceUpdate).toHaveBeenCalledTimes(1);
  });

  test('change rotation', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 300,
        isRatioFixed: true,
        rotation: 0,
        width: 200,
        x: 0,
        y: 0,
      };
    });

    const { getByText } = renderDimensionPanel(mockElement);

    expect(mockSetRotationAngle).not.toHaveBeenCalled();
    fireEvent.click(getByText('rotation'));
    expect(mockSetRotationAngle).toHaveBeenCalledTimes(1);
    expect(mockSetRotationAngle).toHaveBeenNthCalledWith(1, mockElement, -80, { addToHistory: false });
    expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(1);
    expect(mockUpdateDimensionValues).toHaveBeenNthCalledWith(1, {
      rotation: -80,
    });
    expect(mockForceUpdate).toHaveBeenCalledTimes(1);
  });

  test('change toggle ratio lock', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 300,
        isRatioFixed: true,
        rotation: 0,
        width: 200,
        x: 0,
        y: 0,
      };
    });

    const { getByText } = renderDimensionPanel(mockElement);

    expect(mockChangeSelectedAttribute).not.toHaveBeenCalled();
    mockElement.getAttribute.mockReturnValueOnce('true');
    fireEvent.click(getByText('lock'));
    expect(mockElement.getAttribute).toHaveBeenCalledWith('data-ratiofixed');
    expect(mockChangeSelectedAttribute).toHaveBeenCalledTimes(1);
    expect(mockChangeSelectedAttribute).toHaveBeenNthCalledWith(1, 'data-ratiofixed', 'false', [mockElement]);
    expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(1);
    expect(mockUpdateDimensionValues).toHaveBeenNthCalledWith(1, {
      isRatioFixed: false,
    });
  });

  test('change size', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 300,
        isRatioFixed: true,
        rotation: 0,
        width: 200,
        x: 0,
        y: 0,
      };
    });

    const { container } = renderDimensionPanel(mockElement);
    const inputW = container.querySelector('#size-w')!;

    expect(mockBeginUndoableChange).not.toHaveBeenCalled();
    expect(mockChangeSelectedAttributeNoUndo).not.toHaveBeenCalled();
    expect(mockFinishUndoableChange).not.toHaveBeenCalled();

    const mockCmd = { isEmpty: () => false };

    mockFinishUndoableChange.mockReturnValue(mockCmd);

    const addSubCommand = jest.fn();
    const isEmpty = jest.fn();

    mockCreateBatchCommand.mockReturnValue({
      addSubCommand,
      isEmpty,
    });
    fireEvent.change(inputW, { target: { value: '100' } });
    expect(mockBeginUndoableChange).toHaveBeenCalledTimes(2);
    expect(mockBeginUndoableChange).toHaveBeenNthCalledWith(1, 'width', [mockElement]);
    expect(mockBeginUndoableChange).toHaveBeenNthCalledWith(2, 'height', [mockElement]);
    expect(mockChangeSelectedAttributeNoUndo).toHaveBeenCalledTimes(2);
    expect(mockChangeSelectedAttributeNoUndo).toHaveBeenNthCalledWith(1, 'width', 1000, [mockElement]);
    expect(mockChangeSelectedAttributeNoUndo).toHaveBeenNthCalledWith(2, 'height', 1500, [mockElement]);
    expect(mockFinishUndoableChange).toHaveBeenCalledTimes(2);
    expect(mockCreateBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockCreateBatchCommand).toHaveBeenNthCalledWith(1, 'Object Panel Size Change');
    expect(addSubCommand).toHaveBeenCalledTimes(2);
    expect(mockUpdateDimensionValues).toHaveBeenCalledTimes(1);
    expect(mockUpdateDimensionValues).toHaveBeenLastCalledWith({ height: 1500, width: 1000 });
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockForceUpdate).toHaveBeenCalledTimes(1);
    expect(mockReRenderImageSymbol).not.toHaveBeenCalled();
  });

  test('rerender image symbol', () => {
    mockGetDimensionValues.mockImplementation((response) => {
      response.dimensionValues = {
        height: 300,
        isRatioFixed: true,
        rotation: 0,
        width: 200,
        x: 0,
        y: 0,
      };
    });
    mockElement.tagName = 'use';

    const { container } = renderDimensionPanel(mockElement);
    const inputW = container.querySelector('#size-w')!;

    fireEvent.blur(inputW);
    expect(mockReRenderImageSymbol).toHaveBeenCalledTimes(1);
    expect(mockReRenderImageSymbol).toHaveBeenLastCalledWith(mockElement);
  });
});
