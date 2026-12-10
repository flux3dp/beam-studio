import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockGetSelectedElements = jest.fn();
const mockClearSelection = jest.fn();
const mockMultiSelect = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: (...args: any[]) => mockClearSelection(...args),
  getSelectedElements: (...args: any[]) => mockGetSelectedElements(...args),
  multiSelect: (...args: any[]) => mockMultiSelect(...args),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    subCommands: any[] = [];

    addSubCommand(cmd: any) {
      this.subCommands.push(cmd);
    }

    isEmpty() {
      return this.subCommands.length === 0;
    }
  },
  ChangeElementCommand: class {},
}));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getAllLayers: () => [] }));

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBox: () => ({ height: 10, width: 10, x: 0, y: 0 }),
}));

jest.mock('@core/app/svgedit/workarea', () => ({
  boundary: { maxX: 3000, maxY: 2100, minX: 0, minY: 0 },
}));

jest.mock('@core/app/widgets/Modal', () => ({ children }: any) => <div data-testid="modal">{children}</div>);

jest.mock('@core/helpers/clipper/getClipperLib', () => () => ({ dPathToPointPathsAndScale: () => [] }));

jest.mock('@core/helpers/is-web', () => () => false);

jest.mock('@core/helpers/requirejs-helper', () => jest.fn());

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) => cb({ Edit: { utilities: { getPathDFromElement: () => '', getRotationAngle: () => 0 } } }),
}));

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));

const mockNestElements = jest.fn();
const mockStop = jest.fn();

import SvgNestButtons from './SvgNestButtons';

describe('SvgNestButtons', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (window as any).SvgNest = { config: jest.fn(), nestElements: mockNestElements, stop: mockStop };
    mockGetSelectedElements.mockReturnValue([document.createElementNS('http://www.w3.org/2000/svg', 'rect')]);
  });

  test('leaves Smart Nest with Done', () => {
    const onClose = jest.fn();
    const { getByText } = render(<SvgNestButtons onClose={onClose} />);

    fireEvent.click(getByText('Done'));
    expect(mockStop).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('Done during a run stops once, keeps the arrangement and closes', () => {
    const onClose = jest.fn();
    const { getByText } = render(<SvgNestButtons onClose={onClose} />);

    fireEvent.click(getByText('Start'));
    expect(mockNestElements).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Done'));
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockMultiSelect).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
