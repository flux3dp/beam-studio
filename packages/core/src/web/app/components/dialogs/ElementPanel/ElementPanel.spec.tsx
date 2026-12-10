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

let mockContentProps: any = null;

jest.mock('./ElementPanelContent', () => (props: any) => {
  mockContentProps = props;

  return null;
});
jest.mock('@core/app/components/ProjectTemplates/EditorTemplates', () => () => 'mock-editor-templates');
jest.mock('./MyAssets/MyAssets', () => () => 'mock-my-assets');

let mockLibraryProps: any = null;

jest.mock('./MyAssets/ElementLibraryProvider', () => (props: any) => {
  mockLibraryProps = props;

  return props.children;
});

jest.mock('@core/app/widgets/dockable/utils', () => ({
  getDrawerContainer: () => document.getElementById('drawer-container'),
}));

const mockSetDrawerMode = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: (selector: (state: any) => any) =>
    selector({ drawerMode: 'element-panel', setDrawerMode: mockSetDrawerMode }),
}));

let mockIsMobile = false;
let mockIsTablet = false;

jest.mock('@core/app/stores/screenStore', () => ({
  isMobile: () => mockIsMobile,
  isTabletOrMobile: () => mockIsMobile || mockIsTablet,
}));

let mockInnerEngraving = false;

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockInnerEngraving,
  useInnerEngravingActive: () => mockInnerEngraving,
}));

import ElementPanel from './ElementPanel';

describe('ElementPanel', () => {
  const elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  beforeEach(() => {
    jest.clearAllMocks();
    mockLibraryProps = null;
    mockIsMobile = false;
    mockIsTablet = false;
    mockInnerEngraving = false;
    document.body.innerHTML = '';
    mockImportElementToCanvas.mockResolvedValue(elem);
    render(<ElementPanel />);
  });

  test('offers Templates and My Assets beside Icons on the canvas drawer, with the library', () => {
    expect(mockContentProps.sections).toEqual([
      expect.objectContaining({ key: 'templates', label: 'Templates' }),
      expect.objectContaining({ key: 'my-assets', label: 'My Assets' }),
    ]);
    expect(mockLibraryProps).not.toBeNull();
  });

  test('keeps the Icons interface alone in an inner engraving document: no sections, no favorites', () => {
    mockInnerEngraving = true;
    mockLibraryProps = null;
    render(<ElementPanel />);

    expect(mockContentProps.sections).toBeUndefined();
    expect(mockLibraryProps).toBeNull();
  });

  describe('a My Assets insert', () => {
    test('places like an icon and reports success', async () => {
      const place = jest.fn().mockResolvedValue(elem);

      await expect(mockLibraryProps.insertAsset(place)).resolves.toBe(true);
      expect(place).toHaveBeenCalledWith({ coveredBy: null });
      expect(mockFrameInsertedElement).not.toHaveBeenCalled();
    });

    test('on a phone, zooms to what was placed', async () => {
      mockIsMobile = true;

      await mockLibraryProps.insertAsset(() => elem);

      expect(mockFrameInsertedElement).toHaveBeenCalledWith(elem);
    });

    test('fails when nothing was placed, without framing', async () => {
      mockIsMobile = true;

      await expect(mockLibraryProps.insertAsset(() => null)).resolves.toBe(false);
      expect(mockFrameInsertedElement).not.toHaveBeenCalled();
    });
  });

  test('on a phone, zooms to the inserted element', async () => {
    mockIsMobile = true;

    await mockProviderProps.onElementSelect('basic/icon-circle');

    expect(mockImportElementToCanvas).toHaveBeenCalledWith('basic/icon-circle', { coveredBy: null });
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

  describe('after an insert', () => {
    const drawerAt = (right: number) => {
      document.body.innerHTML =
        '<div id="workarea"></div><div id="drawer-container"><div class="ant-drawer-content-wrapper"></div></div>';
      document.getElementById('workarea')!.getBoundingClientRect = () =>
        ({ left: 0, right: 1200, width: 1200 }) as DOMRect;
      document.querySelector('.ant-drawer-content-wrapper')!.getBoundingClientRect = () =>
        ({ left: 0, right }) as DOMRect;

      return document.querySelector('.ant-drawer-content-wrapper')!;
    };

    test('on a wide window the library stays open and the element goes beside it', async () => {
      const drawer = drawerAt(400);

      expect(mockProviderProps.closeOnSelect()).toBe(false);

      await mockProviderProps.onElementSelect('basic/icon-circle');

      expect(mockImportElementToCanvas).toHaveBeenCalledWith('basic/icon-circle', { coveredBy: drawer });
    });

    test.each([
      ['a tablet', () => (mockIsTablet = true)],
      ['a phone', () => (mockIsMobile = true)],
      ['the 3D view', () => (mockInnerEngraving = true)],
      ['a drawer covering the canvas', () => drawerAt(1200)],
    ])('on %s the library closes and nothing is left out of the placement', async (_, setUp) => {
      setUp();

      expect(mockProviderProps.closeOnSelect()).toBe(true);

      await mockProviderProps.onElementSelect('basic/icon-circle');

      expect(mockImportElementToCanvas).toHaveBeenCalledWith('basic/icon-circle', { coveredBy: null });
    });

    test('closing returns focus to the toolbar button on desktop', () => {
      document.body.innerHTML = '<button id="left-Element" type="button"></button>';

      mockProviderProps.onClose();

      expect(mockSetDrawerMode).toHaveBeenCalledWith('none');
      expect(document.getElementById('left-Element')).toHaveFocus();
    });
  });
});
