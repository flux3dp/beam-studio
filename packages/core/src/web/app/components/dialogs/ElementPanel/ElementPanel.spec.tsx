import React from 'react';

import { render } from '@testing-library/react';

const mockImportElementToCanvas = jest.fn();
const mockFrameInsertedElement = jest.fn();

jest.mock('./utils/importElement', () => ({
  frameInsertedElement: (...args: unknown[]) => mockFrameInsertedElement(...args),
  importElementToCanvas: (...args: unknown[]) => mockImportElementToCanvas(...args),
}));

let mockProviderProps: any = null;

jest.mock('@core/app/contexts/ElementPanelContext', () => ({
  ElementPanelProvider: (props: any) => {
    mockProviderProps = props;

    return props.children;
  },
}));

jest.mock('./ElementPanelContent', () => () => null);

jest.mock('@core/app/widgets/dockable/utils', () => ({ getDrawerContainer: jest.fn() }));

const mockSetDrawerMode = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: (selector: (state: any) => any) =>
    selector({ drawerMode: 'element-panel', setDrawerMode: mockSetDrawerMode }),
}));

let mockIsMobile = false;

jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => mockIsMobile }));

import ElementPanel from './ElementPanel';

describe('ElementPanel', () => {
  const elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsMobile = false;
    mockImportElementToCanvas.mockResolvedValue(elem);
    render(<ElementPanel />);
  });

  test('on a phone, zooms to the inserted element', async () => {
    mockIsMobile = true;

    await mockProviderProps.onElementSelect('basic/icon-circle');

    expect(mockImportElementToCanvas).toHaveBeenCalledWith('basic/icon-circle');
    expect(mockFrameInsertedElement).toHaveBeenCalledTimes(1);
    expect(mockFrameInsertedElement).toHaveBeenCalledWith(elem);
  });

  test('on wider screens, leaves the view as it is', async () => {
    await mockProviderProps.onElementSelect('basic/icon-circle');

    expect(mockFrameInsertedElement).not.toHaveBeenCalled();
  });

  test('does not zoom when nothing was inserted', async () => {
    mockIsMobile = true;
    mockImportElementToCanvas.mockResolvedValue(null);

    await mockProviderProps.onElementSelect('np/1');

    expect(mockFrameInsertedElement).not.toHaveBeenCalled();
  });
});
