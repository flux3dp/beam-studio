import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import { ObjectPanelContext } from '../contexts/ObjectPanelContext';

const changeSelectedAttribute = jest.fn();
const mockChangeElementsAttribute = jest.fn();

jest.mock('@core/app/svgedit/history/changeAttribute', () => ({
  changeElementsAttribute: (...args: unknown[]) => mockChangeElementsAttribute(...args),
}));

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) => {
    callback({
      Canvas: {
        changeSelectedAttribute: (...args) => changeSelectedAttribute(...args),
      },
    });
  },
}));

jest.mock('../ObjectPanelItem');

import RectOptions from './RectOptions';

describe('should render correctly', () => {
  afterEach(() => {
    jest.resetAllMocks();
  });

  test('on change should work', () => {
    const elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const updateDimensionValues = jest.fn();
    const { container } = render(
      <ObjectPanelContext.Provider value={{ dimensionValuesRef: { current: { rx: 0 } }, updateDimensionValues } as any}>
        <RectOptions elem={elem} />
      </ObjectPanelContext.Provider>,
    );

    expect(container).toMatchSnapshot();
    fireEvent.change(container.querySelector('input')!, { target: { value: 10 } });
    fireEvent.blur(container.querySelector('input')!);

    expect(changeSelectedAttribute).toHaveBeenCalledTimes(1);
    expect(changeSelectedAttribute).toHaveBeenNthCalledWith(1, 'rx', 100, [elem]);
    expect(updateDimensionValues).toHaveBeenCalledTimes(1);
    expect(updateDimensionValues).toHaveBeenNthCalledWith(1, { rx: 100 });
  });

  test('uses a circular radius that fits the shorter side', () => {
    const elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    elem.setAttribute('width', '300');
    elem.setAttribute('height', '120');

    const { container } = render(
      <ObjectPanelContext.Provider
        value={{ dimensionValuesRef: { current: { rx: 0 } }, updateDimensionValues: jest.fn() } as any}
      >
        <RectOptions elem={elem} />
      </ObjectPanelContext.Provider>,
    );

    fireEvent.change(container.querySelector('input')!, { target: { value: 9 } });
    fireEvent.blur(container.querySelector('input')!);
    expect(changeSelectedAttribute).toHaveBeenCalledWith('rx', 60, [elem]);
  });

  test('uses the live size and edits both explicit radii together', () => {
    const elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    elem.setAttribute('width', '600');
    elem.setAttribute('height', '400');
    elem.setAttribute('rx', '40');
    elem.setAttribute('ry', '80');

    const { container } = render(
      <ObjectPanelContext
        value={{ dimensionValuesRef: { current: { rx: 40 } }, updateDimensionValues: jest.fn() } as any}
      >
        <RectOptions elem={elem} />
      </ObjectPanelContext>,
    );

    elem.setAttribute('width', '60');
    fireEvent.change(container.querySelector('input')!, { target: { value: '9' } });
    expect(mockChangeElementsAttribute).toHaveBeenCalledWith([elem], { rx: '30', ry: '30' }, { addToHistory: true });
  });

  test('delegates rounded corner changes for an editable 3D source', () => {
    const onChange = jest.fn();
    const { container } = render(
      <ObjectPanelContext.Provider value={{ dimensionValuesRef: { current: { rx: 0 } } } as any}>
        <RectOptions elem={document.createElement('rect')} roundedCorner={{ onChange, valueMm: 2 }} />
      </ObjectPanelContext.Provider>,
    );

    fireEvent.change(container.querySelector('input')!, { target: { value: 3 } });
    fireEvent.blur(container.querySelector('input')!);

    expect(onChange).toHaveBeenCalledWith(3);
    expect(changeSelectedAttribute).not.toHaveBeenCalled();
  });
});

describe('should render correctly in mobile', () => {
  afterEach(() => {
    jest.resetAllMocks();
  });

  test('unit is not inches', () => {
    useScreenStore.setState({ isMobile: true });

    const elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const updateDimensionValues = jest.fn();
    const { container } = render(
      <ObjectPanelContext.Provider
        value={{ dimensionValuesRef: { current: { rx: 10 } }, updateDimensionValues } as any}
      >
        <RectOptions elem={elem} />
      </ObjectPanelContext.Provider>,
    );

    expect(container).toMatchSnapshot();
    fireEvent.change(container.querySelector('input')!, { target: { value: 2 } });
    expect(changeSelectedAttribute).toHaveBeenCalledTimes(1);
    expect(changeSelectedAttribute).toHaveBeenNthCalledWith(1, 'rx', 20, [elem]);
    expect(updateDimensionValues).toHaveBeenCalledTimes(1);
    expect(updateDimensionValues).toHaveBeenNthCalledWith(1, { rx: 20 });
  });
});

test('stores inverse scaled radii for a circular corner on a stretched rectangle', () => {
  useScreenStore.setState({ isMobile: false });

  const elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  const matrix = { a: 2, b: 0, c: 0, d: 1 };

  Object.assign(elem, { transform: { baseVal: { getItem: () => ({ matrix }), numberOfItems: 1 } } });
  elem.setAttribute('width', '600');
  elem.setAttribute('height', '400');

  const { container } = render(
    <ObjectPanelContext value={{ dimensionValuesRef: { current: { rx: 0 } }, updateDimensionValues: jest.fn() } as any}>
      <RectOptions elem={elem} />
    </ObjectPanelContext>,
  );

  fireEvent.change(container.querySelector('input')!, { target: { value: '10' } });
  expect(mockChangeElementsAttribute).toHaveBeenCalledWith([elem], { rx: '50', ry: '100' }, { addToHistory: true });
});

test('clamps an absolute length radius without recentering the existing pivot', () => {
  useScreenStore.setState({ isMobile: false });

  const elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  elem.setAttribute('transform', 'rotate(30 600 700)');
  elem.setAttribute('width', '360pt');
  elem.setAttribute('height', '300pt');
  Object.assign(elem, { height: { baseVal: { value: 400 } }, width: { baseVal: { value: 480 } } });

  const { container } = render(
    <ObjectPanelContext value={{ dimensionValuesRef: { current: { rx: 0 } }, updateDimensionValues: jest.fn() } as any}>
      <RectOptions elem={elem} />
    </ObjectPanelContext>,
  );

  fireEvent.change(container.querySelector('input')!, { target: { value: '40' } });
  expect(mockChangeElementsAttribute).toHaveBeenCalledWith([elem], { rx: '200', ry: '200' }, { addToHistory: true });
});
