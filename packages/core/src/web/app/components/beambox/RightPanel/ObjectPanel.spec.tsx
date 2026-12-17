import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useScreenStore } from '@core/app/stores/screenStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import type { StlObject } from '@core/app/stores/stlStore';
import { useStlStore } from '@core/app/stores/stlStore';

import { ObjectPanelContext } from './contexts/ObjectPanelContext';

jest.mock(
  './ActionsPanel',
  () =>
    function DummyActionsPanel() {
      return <div>This is dummy ActionsPanel</div>;
    },
);

jest.mock('./ObjectNameRow', () => () => null);

jest.mock(
  './ObjectLayerRow',
  () =>
    function DummyObjectLayerRow() {
      return <div>This is dummy ObjectLayerRow</div>;
    },
);

jest.mock(
  './ActionsPanelStl',
  () =>
    function DummyActionsPanelStl() {
      return <div>This is dummy ActionsPanelStl</div>;
    },
);

jest.mock(
  './DimensionPanel/DimensionPanel',
  () =>
    function DummyDimensionPanel() {
      return <div>This is dummy DimensionPanel</div>;
    },
);

jest.mock(
  './DimensionPanel/DimensionPanelStl',
  () =>
    function DummyDimensionPanelStl() {
      return <div>This is dummy DimensionPanelStl</div>;
    },
);

jest.mock(
  './DimensionPanel/DimensionPanelStlMulti',
  () =>
    function DummyDimensionPanelStlMulti({ ids }: { ids: string[] }) {
      return <div>This is dummy DimensionPanelStlMulti {ids.join(',')}</div>;
    },
);

jest.mock(
  './OptionsPanel',
  () =>
    function DummyOptionsPanel() {
      return <div>This is dummy OptionsPanel</div>;
    },
);

jest.mock(
  './ConfigPanel/ConfigPanel',
  () =>
    function DummyConfigPanel() {
      return <div>This is dummy ConfigPanel</div>;
    },
);

jest.mock('./ObjectPanelItem', () => ({
  ActionList: function DummyObjectPanelActionList({ actions, id }: any) {
    return (
      <div id={id}>
        This is dummy ObjectPanelActionList
        {actions.map(({ icon, label, onClick }) => (
          <div key={label}>
            {icon}
            <button onClick={onClick} type="button">
              {label}
            </button>
          </div>
        ))}
      </div>
    );
  },
  Divider: function DummyObjectPanelDivider() {
    return <div>This is dummy ObjectPanelDivider</div>;
  },
  Item: function DummyObjectPanelItem({ id, label, onClick }: any) {
    return (
      <div id={id}>
        This is dummy ObjectPanelItem
        <button onClick={onClick} type="button">
          {label}
        </button>
      </div>
    );
  },
}));

const alignTop = jest.fn();
const alignMiddle = jest.fn();
const alignBottom = jest.fn();
const alignLeft = jest.fn();
const alignCenter = jest.fn();
const alignRight = jest.fn();

jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({
  alignBottom,
  alignCenter,
  alignLeft,
  alignMiddle,
  alignRight,
  alignTop,
}));

const getSVGAsync = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync,
}));

const calcPathClosed = jest.fn();
const makeSameSize = jest.fn();
const mockDistributeSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/operations/distribute', () => ({
  distributeSelectedElements: (...args: any[]) => mockDistributeSelectedElements(...args),
}));

const groupSelectedElements = jest.fn();
const ungroupSelectedElement = jest.fn();

jest.mock('@core/app/svgedit/group/group', () => ({
  groupSelectedElements: (...args: any[]) => groupSelectedElements(...args),
  ungroupSelectedElement: (...args: any[]) => ungroupSelectedElement(...args),
}));

const getLayerName = jest.fn();
const deleteSelected = jest.fn();

getSVGAsync.mockImplementation((callback) => {
  callback({
    Canvas: {
      calcPathClosed,
      getCurrentDrawing: () => ({ getLayerName }),
      makeSameSize,
    },
    Editor: { deleteSelected },
  });
});

const addDialogComponent = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  addDialogComponent: (...args) => addDialogComponent(...args),
}));

const mockPreview = jest.fn<Promise<null | string>, [SVGElement]>();

jest.mock('@core/app/svgedit/operations/booleanOperation', () => ({
  previewSubtraction: (group: SVGElement) => mockPreview(group),
}));

const mockConvertAndBooleanOperate = jest.fn();

jest.mock('./utils/convertAndBooleanOperate', () => ({
  convertAndBooleanOperate: ({ operation }) => mockConvertAndBooleanOperate(operation),
}));

const mockCloneSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/operations/clipboard', () => ({
  cloneSelectedElements: (...args) => mockCloneSelectedElements(...args),
}));

import ObjectPanel from './ObjectPanel';

describe('should render correctly', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useStlStore.setState({ objects: {} });
  });

  test('no elements', () => {
    const { container } = render(
      <ObjectPanelContext
        value={{
          activeKey: null,
          dimensionValues: {
            rx: 1,
          },
          dimensionValuesRef: { current: { rx: 1 } },
          getDimensionValues: jest.fn(),
          polygonSides: 5,
          updateActiveKey: jest.fn(),
          updateDimensionValues: jest.fn(),
          updateObjectPanel: jest.fn(),
        }}
      >
        <ObjectPanel />
      </ObjectPanelContext>,
    );

    expect(container).toMatchSnapshot();
  });

  describe('one element', () => {
    beforeEach(() => {
      jest.resetAllMocks();
    });

    test('the desktop palette survives a change of object type and leaves the phone strip alone', () => {
      document.body.innerHTML = '<svg><image id="photo" /><path id="line" /></svg>';

      const select = (id: string) => useSelectedElementStore.getState().setSelectedElement(document.getElementById(id));

      select('photo');

      const { getByRole } = render(<ObjectPanel />);
      const panel = getByRole('complementary');

      expect(panel).toHaveClass('desktop');
      act(() => select('line'));
      expect(panel).toHaveClass('desktop');
      act(() => {
        select('photo');
        useScreenStore.setState({ isMobile: true });
      });
      expect(panel).not.toHaveClass('desktop');
    });

    test('not g element', () => {
      document.body.innerHTML = '<rect id="svg_1" />';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_1'));

      const { container } = render(
        <ObjectPanelContext
          value={{
            activeKey: null,
            dimensionValues: {
              rx: 1,
            },
            dimensionValuesRef: { current: { rx: 1 } },
            getDimensionValues: jest.fn(),
            polygonSides: 5,
            updateActiveKey: jest.fn(),
            updateDimensionValues: jest.fn(),
            updateObjectPanel: jest.fn(),
          }}
        >
          <ObjectPanel />
        </ObjectPanelContext>,
      );

      expect(container).toMatchSnapshot();
      fireEvent.click(container.querySelector('button[aria-label="Top Align"]'));
      expect(alignTop).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Middle Align"]'));
      expect(alignMiddle).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Bottom Align"]'));
      expect(alignBottom).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Left Align"]'));
      expect(alignLeft).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Center Align"]'));
      expect(alignCenter).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Right Align"]'));
      expect(alignRight).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Group"]'));
      expect(groupSelectedElements).toHaveBeenCalledTimes(1);
    });

    test('toolbar buttons are named by aria-label and wrapped in a tooltip, not a native title', () => {
      document.body.innerHTML = '<rect id="svg_1" />';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_1'));

      const { container } = render(<ObjectPanel />);
      const union = container.querySelector('button[aria-label="Union"]')!;

      expect(union).not.toHaveAttribute('title');
      expect(container.querySelectorAll('button[title]')).toHaveLength(0);
      // the non-focusable span wrapper carries hover and focus for the tooltip
      expect(union.parentElement!.tagName).toBe('SPAN');
      expect(union.parentElement!).toHaveClass('tool-btn');
    });

    test('shows retained 2D actions together with 3D placement actions', () => {
      document.body.innerHTML = '<rect id="svg_1" data-stl="1" />';

      const elem = document.getElementById('svg_1')!;

      useStlStore.setState({ objects: { svg_1: { id: 'svg_1' } as StlObject } });

      elem.setAttribute(
        'data-stl-source',
        JSON.stringify({ depth: 1, markup: '<text>Flux</text>', scale: 0.1, type: 'svg' }),
      );
      useSelectedElementStore.getState().setSelectedElement(elem);

      const { getByText } = render(<ObjectPanel />);

      expect(getByText('This is dummy ActionsPanel')).toBeInTheDocument();
      expect(getByText('This is dummy ActionsPanelStl')).toBeInTheDocument();
    });

    test('a photo turned into a point cloud keeps only the 3D actions', () => {
      document.body.innerHTML = '<image id="svg_1" data-stl-photo="1" data-stl-depth="1" />';

      const elem = document.getElementById('svg_1')!;

      useStlStore.setState({ objects: { svg_1: { id: 'svg_1', kind: 'photo' } as StlObject } });
      useSelectedElementStore.getState().setSelectedElement(elem);

      const { getByText, queryByText } = render(<ObjectPanel />);

      expect(getByText('This is dummy ActionsPanel')).toBeInTheDocument();

      act(() => useStlStore.setState({ objects: { svg_1: { id: 'svg_1', kind: 'point-cloud' } as StlObject } }));
      expect(queryByText('This is dummy ActionsPanel')).toBeNull();
      expect(getByText('This is dummy ActionsPanelStl')).toBeInTheDocument();
    });

    test('several 3D objects get the 3D panels and none of the 2D tools', () => {
      document.body.innerHTML = '<rect id="svg_1" data-stl="1" /><rect id="svg_2" data-stl="1" />';
      useStlStore.setState({
        objects: { svg_1: { id: 'svg_1' } as StlObject, svg_2: { id: 'svg_2' } as StlObject },
      });

      const elems = [document.getElementById('svg_1')!, document.getElementById('svg_2')!];

      elems[0].setAttribute(
        'data-stl-source',
        JSON.stringify({ depth: 1, markup: '<text>Flux</text>', scale: 0.1, type: 'svg' }),
      );
      useSelectedElementStore.getState().setSelectedElement(elems[0], elems);
      expect(useSelectedElementStore.getState()).toMatchObject({ canGroup: false, nodeType: 'stl_multi' });

      const { container, getByText, queryByText } = render(<ObjectPanel />);

      expect(getByText('This is dummy DimensionPanelStlMulti svg_1,svg_2')).toBeInTheDocument();
      expect(getByText('This is dummy ActionsPanelStl')).toBeInTheDocument();
      // the first object's source actions and options are not the selection's
      expect(queryByText('This is dummy ActionsPanel')).toBeNull();
      expect(queryByText('This is dummy OptionsPanel')).toBeNull();
      expect(container.querySelector('button[aria-label="Group"]')).toBeNull();
    });

    test('is g element', () => {
      document.body.innerHTML = '<g id="svg_1" />';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_1'));

      const { container } = render(
        <ObjectPanelContext
          value={{
            activeKey: null,
            dimensionValues: {
              rx: 1,
            },
            dimensionValuesRef: { current: { rx: 1 } },
            getDimensionValues: jest.fn(),
            polygonSides: 5,
            updateActiveKey: jest.fn(),
            updateDimensionValues: jest.fn(),
            updateObjectPanel: jest.fn(),
          }}
        >
          <ObjectPanel />
        </ObjectPanelContext>,
      );

      expect(container).toMatchSnapshot();
      fireEvent.click(container.querySelector('button[aria-label="Ungroup"]'));
      expect(ungroupSelectedElement).toHaveBeenCalledTimes(1);
    });
  });

  describe('two elements', () => {
    beforeEach(() => {
      jest.resetAllMocks();
    });

    test('contains rect, polygon or ellipse elements', () => {
      document.body.innerHTML =
        '<g id="svg_3" data-tempgroup="true"><rect id="svg_1"></rect><ellipse id="svg_2"></ellipse></g>';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_3'));

      const { container } = render(
        <ObjectPanelContext
          value={{
            activeKey: null,
            dimensionValues: {
              rx: 1,
            },
            dimensionValuesRef: { current: { rx: 1 } },
            getDimensionValues: jest.fn(),
            polygonSides: 5,
            updateActiveKey: jest.fn(),
            updateDimensionValues: jest.fn(),
            updateObjectPanel: jest.fn(),
          }}
        >
          <ObjectPanel />
        </ObjectPanelContext>,
      );

      expect(container).toMatchSnapshot();

      fireEvent.click(container.querySelector('button[aria-label="Top Align"]'));
      expect(alignTop).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Middle Align"]'));
      expect(alignMiddle).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Bottom Align"]'));
      expect(alignBottom).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Left Align"]'));
      expect(alignLeft).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Center Align"]'));
      expect(alignCenter).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Right Align"]'));
      expect(alignRight).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('#same-width')!);
      fireEvent.click(container.querySelector('#same-height')!);
      expect(makeSameSize.mock.calls).toEqual([['width'], ['height']]);
      fireEvent.click(container.querySelector('button[aria-label="Group"]'));
      expect(groupSelectedElements).toHaveBeenCalledTimes(1);
      fireEvent.click(container.querySelector('button[aria-label="Union"]'));
      expect(mockConvertAndBooleanOperate).toHaveBeenCalledTimes(1);
      expect(mockConvertAndBooleanOperate).toHaveBeenNthCalledWith(1, 'union');
      fireEvent.click(container.querySelector('button[aria-label="Subtract"]'));
      expect(mockConvertAndBooleanOperate).toHaveBeenCalledTimes(2);
      expect(mockConvertAndBooleanOperate).toHaveBeenNthCalledWith(2, 'diff');
      fireEvent.click(container.querySelector('button[aria-label="Intersect"]'));
      expect(mockConvertAndBooleanOperate).toHaveBeenCalledTimes(3);
      expect(mockConvertAndBooleanOperate).toHaveBeenNthCalledWith(3, 'intersect');
      fireEvent.click(container.querySelector('button[aria-label="Difference"]'));
      expect(mockConvertAndBooleanOperate).toHaveBeenCalledTimes(4);
      expect(mockConvertAndBooleanOperate).toHaveBeenNthCalledWith(4, 'xor');
    });

    test('contains other types of elements', () => {
      document.body.innerHTML =
        '<g id="svg_3" data-tempgroup="true"><path id="svg_1"></path><line id="svg_2"></line></g>';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_3'));
      calcPathClosed.mockReturnValue(true);

      const { container } = render(
        <ObjectPanelContext
          value={{
            activeKey: null,
            dimensionValues: {
              rx: 1,
            },
            dimensionValuesRef: { current: { rx: 1 } },
            getDimensionValues: jest.fn(),
            polygonSides: 5,
            updateActiveKey: jest.fn(),
            updateDimensionValues: jest.fn(),
            updateObjectPanel: jest.fn(),
          }}
        >
          <ObjectPanel />
        </ObjectPanelContext>,
      );

      expect(container).toMatchSnapshot();
      expect(calcPathClosed).toHaveBeenCalledTimes(1);
      expect(calcPathClosed).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'));
    });
  });
});

describe('should render correctly in mobile', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useScreenStore.setState({ isMobile: true });
  });

  test('no elements', () => {
    const { container } = render(
      <ObjectPanelContext
        value={{
          activeKey: null,
          dimensionValues: {
            rx: 1,
          },
          dimensionValuesRef: { current: { rx: 1 } },
          getDimensionValues: jest.fn(),
          polygonSides: 5,
          updateActiveKey: jest.fn(),
          updateDimensionValues: jest.fn(),
          updateObjectPanel: jest.fn(),
        }}
      >
        <ObjectPanel />
      </ObjectPanelContext>,
    );

    expect(container).toMatchSnapshot();
  });

  describe('one element', () => {
    beforeEach(() => {
      jest.resetAllMocks();
      useScreenStore.setState({ isMobile: true });
    });

    test('not g element', () => {
      document.body.innerHTML = '<rect id="svg_1" />';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_1'));

      const { container, getByText } = render(
        <ObjectPanelContext
          value={{
            activeKey: null,
            dimensionValues: {
              rx: 1,
            },
            dimensionValuesRef: { current: { rx: 1 } },
            getDimensionValues: jest.fn(),
            polygonSides: 5,
            updateActiveKey: jest.fn(),
            updateDimensionValues: jest.fn(),
            updateObjectPanel: jest.fn(),
          }}
        >
          <ObjectPanel />
        </ObjectPanelContext>,
      );

      expect(container).toMatchSnapshot();

      fireEvent.click(getByText('Top Align'));
      expect(alignTop).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Middle Align'));
      expect(alignMiddle).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Bottom Align'));
      expect(alignBottom).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Left Align'));
      expect(alignLeft).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Center Align'));
      expect(alignCenter).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Right Align'));
      expect(alignRight).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Group'));
      expect(groupSelectedElements).toHaveBeenCalledTimes(1);
    });

    test('is g element', () => {
      document.body.innerHTML = '<g id="svg_1" />';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_1'));

      const { container, getByText } = render(
        <ObjectPanelContext
          value={{
            activeKey: null,
            dimensionValues: {
              rx: 1,
            },
            dimensionValuesRef: { current: { rx: 1 } },
            getDimensionValues: jest.fn(),
            polygonSides: 5,
            updateActiveKey: jest.fn(),
            updateDimensionValues: jest.fn(),
            updateObjectPanel: jest.fn(),
          }}
        >
          <ObjectPanel />
        </ObjectPanelContext>,
      );

      expect(container).toMatchSnapshot();

      fireEvent.click(getByText('Ungroup'));
      expect(ungroupSelectedElement).toHaveBeenCalledTimes(1);
    });
  });

  describe('two elements', () => {
    beforeEach(() => {
      jest.resetAllMocks();
      useScreenStore.setState({ isMobile: true });
    });

    test('contains rect, polygon or ellipse elements', () => {
      document.body.innerHTML =
        '<g id="svg_3" data-tempgroup="true"><rect id="svg_1"></rect><ellipse id="svg_2"></ellipse></g>';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_3'));

      const { container, getByText } = render(
        <ObjectPanelContext
          value={{
            activeKey: null,
            dimensionValues: {
              rx: 1,
            },
            dimensionValuesRef: { current: { rx: 1 } },
            getDimensionValues: jest.fn(),
            polygonSides: 5,
            updateActiveKey: jest.fn(),
            updateDimensionValues: jest.fn(),
            updateObjectPanel: jest.fn(),
          }}
        >
          <ObjectPanel />
        </ObjectPanelContext>,
      );

      expect(container).toMatchSnapshot();

      fireEvent.click(getByText('Top Align'));
      expect(alignTop).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Middle Align'));
      expect(alignMiddle).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Bottom Align'));
      expect(alignBottom).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Left Align'));
      expect(alignLeft).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Center Align'));
      expect(alignCenter).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Right Align'));
      expect(alignRight).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Group'));
      expect(groupSelectedElements).toHaveBeenCalledTimes(1);
      fireEvent.click(getByText('Union'));
      expect(mockConvertAndBooleanOperate).toHaveBeenCalledTimes(1);
      expect(mockConvertAndBooleanOperate).toHaveBeenNthCalledWith(1, 'union');
      fireEvent.click(getByText('Subtract'));
      expect(mockConvertAndBooleanOperate).toHaveBeenCalledTimes(2);
      expect(mockConvertAndBooleanOperate).toHaveBeenNthCalledWith(2, 'diff');
      fireEvent.click(getByText('Intersect'));
      expect(mockConvertAndBooleanOperate).toHaveBeenCalledTimes(3);
      expect(mockConvertAndBooleanOperate).toHaveBeenNthCalledWith(3, 'intersect');
      fireEvent.click(getByText('Difference'));
      expect(mockConvertAndBooleanOperate).toHaveBeenCalledTimes(4);
      expect(mockConvertAndBooleanOperate).toHaveBeenNthCalledWith(4, 'xor');
    });

    test('contains other types of elements', () => {
      document.body.innerHTML =
        '<g id="svg_3" data-tempgroup="true"><path id="svg_1"></path><line id="svg_2"></line></g>';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_3'));
      calcPathClosed.mockReturnValue(true);

      const { container } = render(
        <ObjectPanelContext
          value={{
            activeKey: null,
            dimensionValues: {
              rx: 1,
            },
            dimensionValuesRef: { current: { rx: 1 } },
            getDimensionValues: jest.fn(),
            polygonSides: 5,
            updateActiveKey: jest.fn(),
            updateDimensionValues: jest.fn(),
            updateObjectPanel: jest.fn(),
          }}
        >
          <ObjectPanel />
        </ObjectPanelContext>,
      );

      expect(container).toMatchSnapshot();
      expect(calcPathClosed).toHaveBeenCalledTimes(1);
      expect(calcPathClosed).toHaveBeenNthCalledWith(1, document.getElementById('svg_1'));
    });
  });
});

describe('empty state hint', () => {
  const hint = 'Select an object on the canvas to see its properties and actions.';
  const renderPanel = (isPathEditing = false) =>
    render(
      <CanvasContext value={{ isPathEditing } as any}>
        <ObjectPanelContext
          value={{
            activeKey: null,
            dimensionValues: { rx: 1 },
            dimensionValuesRef: { current: { rx: 1 } },
            getDimensionValues: jest.fn(),
            polygonSides: 5,
            updateActiveKey: jest.fn(),
            updateDimensionValues: jest.fn(),
            updateObjectPanel: jest.fn(),
          }}
        >
          <ObjectPanel />
        </ObjectPanelContext>
      </CanvasContext>,
    );

  beforeEach(() => {
    jest.resetAllMocks();
    useScreenStore.setState({ isMobile: false });
    useSelectedElementStore.getState().setSelectedElement(null);
  });

  test('shows the hint on desktop when nothing is selected', () => {
    const { getByText } = renderPanel();

    expect(getByText(hint)).toBeInTheDocument();
  });

  test('hides the hint when an element is selected', () => {
    document.body.innerHTML = '<rect id="svg_1" />';
    useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_1'));

    const { queryByText } = renderPanel();

    expect(queryByText(hint)).not.toBeInTheDocument();
  });

  test('hides the hint on mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const { queryByText } = renderPanel();

    expect(queryByText(hint)).not.toBeInTheDocument();
  });

  test('hides the hint while path editing', () => {
    const { queryByText } = renderPanel(true);

    expect(queryByText(hint)).not.toBeInTheDocument();
  });
});

describe('desktop subtraction preview', () => {
  const original = Object.getOwnPropertyDescriptor(SVGElement.prototype, 'getBBox');
  const markup = '<g id="pair" data-tempgroup="true"><rect id="a"/><rect id="b"/></g>';
  const notch = 'M50 50H450V100H350V300H450V350H50Z';
  const strip = 'M450 100H550V300H450Z';
  const button = () => screen.getByRole('button', { name: 'Subtract' });
  const preview = () => document.querySelector('[role="tooltip"] svg');
  const select = (group: Element) => useSelectedElementStore.getState().setSelectedElement(group);
  const deferred = () => {
    let complete!: (d: string) => void;
    const promise = new Promise<string>((resolve) => {
      complete = resolve;
    });

    return { complete, promise };
  };
  let group: SVGElement;

  beforeEach(() => {
    jest.resetAllMocks();
    useScreenStore.setState({ isMobile: false });
    useStorageStore.getState().set('default-units', 'mm');
    document.body.innerHTML = `<svg>${markup}</svg>`;
    group = document.querySelector<SVGElement>('#pair')!;
    select(group);
    Object.defineProperty(SVGElement.prototype, 'getBBox', {
      configurable: true,
      value(this: SVGElement) {
        return this.getAttribute('d') === strip
          ? { height: 200, width: 100, x: 450, y: 100 }
          : { height: 300, width: 400, x: 50, y: 50 };
      },
    });
  });

  afterEach(() => {
    if (original) Object.defineProperty(SVGElement.prototype, 'getBBox', original);
    else Reflect.deleteProperty(SVGElement.prototype, 'getBBox');
  });

  test('hover shows a padded result and dimensions, and Escape dismisses it without editing', async () => {
    const before = group.outerHTML;

    mockPreview.mockResolvedValue(notch);
    render(<ObjectPanel />);
    expect(mockPreview).not.toHaveBeenCalled();
    fireEvent.mouseEnter(button().parentElement!);
    expect(await screen.findByText('40 × 30 mm')).toBeInTheDocument();
    expect(screen.getByRole('tooltip')).toHaveTextContent('Subtract');
    expect(mockPreview).toHaveBeenCalledTimes(1);
    expect(mockPreview).toHaveBeenCalledWith(group);
    expect(preview()).toHaveAttribute('viewBox', '10 10 480 380');
    expect(preview()?.querySelector('path')).toHaveAttribute('d', notch);
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(preview()).toBeNull());
    expect(group.outerHTML).toBe(before);
    expect(useSelectedElementStore.getState().selectedElement).toBe(group);
    expect(mockConvertAndBooleanOperate).not.toHaveBeenCalled();
  });

  test('focus and blur recompute after reordering, and click still applies once', async () => {
    mockPreview.mockResolvedValueOnce(notch).mockResolvedValueOnce(strip);
    render(<ObjectPanel />);
    fireEvent.focus(button());
    expect(await screen.findByText('40 × 30 mm')).toBeInTheDocument();
    fireEvent.blur(button());
    await waitFor(() => expect(preview()).toBeNull());
    group.append(group.firstElementChild!);
    fireEvent.focus(button());
    expect(await screen.findByText('10 × 20 mm')).toBeInTheDocument();
    expect(preview()?.querySelector('path')).toHaveAttribute('d', strip);
    fireEvent.click(button());
    expect(mockConvertAndBooleanOperate).toHaveBeenCalledTimes(1);
    expect(mockConvertAndBooleanOperate).toHaveBeenCalledWith('diff');
  });

  test('a late result cannot replace a newer selection even when the group id is reused', async () => {
    const { complete, promise } = deferred();

    mockPreview.mockReturnValueOnce(promise).mockResolvedValueOnce(strip);
    render(<ObjectPanel />);
    fireEvent.focus(button());
    await waitFor(() => expect(mockPreview).toHaveBeenCalledTimes(1));

    const other = group.cloneNode(true) as SVGElement;

    group.replaceWith(other);
    act(() => select(other));
    fireEvent.focus(button());
    expect(await screen.findByText('10 × 20 mm')).toBeInTheDocument();
    await act(async () => complete(notch));
    expect(preview()?.querySelector('path')).toHaveAttribute('d', strip);
  });

  test('in-place edits invalidate the preview and hiding the panel cancels pending work', async () => {
    const { complete, promise } = deferred();

    mockPreview.mockResolvedValueOnce(notch).mockReturnValueOnce(promise);

    const { rerender } = render(<ObjectPanel />);

    fireEvent.focus(button());
    expect(await screen.findByText('40 × 30 mm')).toBeInTheDocument();
    group.firstElementChild!.setAttribute('transform', 'translate(20 0)');
    await waitFor(() => expect(preview()).toBeNull());
    fireEvent.blur(button());
    fireEvent.focus(button());
    await waitFor(() => expect(mockPreview).toHaveBeenCalledTimes(2));
    rerender(<ObjectPanel hide />);
    await act(async () => complete(strip));
    expect(preview()).toBeNull();
  });

  test('a fully removed shape has an empty result while unavailable previews keep just the label', async () => {
    mockPreview.mockResolvedValueOnce('').mockResolvedValueOnce(null);
    render(<ObjectPanel />);
    fireEvent.focus(button());
    expect(await screen.findByText('0 × 0 mm')).toBeInTheDocument();
    expect(preview()).toHaveTextContent('∅');
    fireEvent.blur(button());
    await waitFor(() => expect(preview()).toBeNull());
    fireEvent.focus(button());
    await waitFor(() => expect(mockPreview).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Subtract');
    expect(preview()).toBeNull();
  });

  test('uses display units and falls back to the label if the next hover fails', async () => {
    useStorageStore.getState().set('default-units', 'inches');
    mockPreview.mockResolvedValueOnce(strip).mockRejectedValueOnce(new Error('Preview unavailable'));
    render(<ObjectPanel />);
    fireEvent.mouseEnter(button().parentElement!);
    expect(await screen.findByText('0.3937 × 0.7874 in')).toBeInTheDocument();
    fireEvent.mouseLeave(button().parentElement!);
    await waitFor(() => expect(preview()).toBeNull());
    fireEvent.mouseEnter(button().parentElement!);
    await waitFor(() => expect(mockPreview).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Subtract');
    expect(preview()).toBeNull();
    expect(button()).toBeEnabled();
  });

  test('other operations and disabled subtraction never request previews', async () => {
    render(<ObjectPanel />);

    const union = screen.getByRole('button', { name: 'Union' });

    fireEvent.focus(union);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Union');
    fireEvent.blur(union);
    act(() => select(group.firstElementChild!));
    expect(button()).toBeDisabled();
    fireEvent.mouseEnter(button().parentElement!);
    expect(await screen.findByText('Subtract')).toBeInTheDocument();
    expect(mockPreview).not.toHaveBeenCalled();
  });
});
