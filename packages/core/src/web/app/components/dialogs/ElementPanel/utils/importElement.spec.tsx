import React from 'react';

import NS from '@core/app/constants/namespaces';

const mockImportSVG = jest.fn();
const mockProjectRemove = jest.fn();
const mockImportPathAsStl = jest.fn();
const mockImportSvgElementAsStl = jest.fn();
const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/app/svgedit/operations/import/importStl/importPath', () => ({
  importPathAsStl: (...args: unknown[]) => mockImportPathAsStl(...args),
  importSvgElementAsStl: (...args: unknown[]) => mockImportSvgElementAsStl(...args),
}));

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

class MockPath {}
class MockCompoundPath {}
class MockGroup {
  children: unknown[] = [];
}
class MockLayer {
  children: unknown[] = [];
}

jest.mock('paper', () => {
  const mockProject = { importSVG: (...args: unknown[]) => mockImportSVG(...args), remove: () => mockProjectRemove() };

  return {
    CompoundPath: MockCompoundPath,
    Group: MockGroup,
    Layer: MockLayer,
    Path: MockPath,
    Point: class {
      constructor(
        public x: number,
        public y: number,
      ) {}
    },
    Project: jest.fn().mockImplementation(() => mockProject),
  };
});

jest.mock('@core/app/constants/element-panel-constants', () => ({
  builtInElements: {
    'icon-circle': {
      attr: { cx: 250, cy: 250, rx: 250, ry: 250 },
      element: 'ellipse',
    },
  },
}));

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: mockOpenNonstopProgress,
  popById: mockPopById,
}));

const mockInsertElementCommand = jest.fn();
const mockAddSubCommand = jest.fn();

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    addSubCommand = mockAddSubCommand;

    constructor(public text: string) {}
  },
  InsertElementCommand: class {
    constructor(...args: unknown[]) {
      mockInsertElementCommand(...args);
    }
  },
}));

const mockPlaceNewContent = jest.fn();

jest.mock('@core/app/svgedit/operations/placeNewContent', () => ({
  __esModule: true,
  default: (...args: unknown[]) => mockPlaceNewContent(...args),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: mockAddCommandToHistory,
}));

const mockFixEnd = jest.fn();

jest.mock('@core/app/svgedit/operations/pathActions', () => ({
  fixEnd: mockFixEnd,
}));

const mockSelectOnly = jest.fn();
const mockGetSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: () => mockGetSelectedElements(),
  selectOnly: mockSelectOnly,
}));

const mockZoom = jest.fn();

jest.mock('@core/app/svgedit/workarea', () => ({
  zoom: (...args: unknown[]) => mockZoom(...args),
}));

const mockUpdateElementColor = jest.fn();

jest.mock('@core/helpers/color/updateElementColor', () => mockUpdateElementColor);

const mockGetNPIconByID = jest.fn().mockResolvedValue('data:image/svg+xml;base64,1234');

jest.mock('@core/helpers/api/flux-id', () => ({
  getNPIconByID: mockGetNPIconByID,
}));

const mockPathEl = document.createElementNS(NS.SVG, 'path');
const mockAddSvgElementFromJson = jest.fn().mockReturnValue(mockPathEl);
const mockConvertPath = jest.fn().mockReturnValue('M0,0');
const mockGetNextId = jest.fn().mockReturnValue('svg_1');

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: any) =>
    callback({
      Canvas: {
        addSvgElementFromJson: mockAddSvgElementFromJson,
        getNextId: mockGetNextId,
        pathActions: { convertPath: mockConvertPath },
      },
    }),
}));

const MockIconComponent = () => (
  <svg>
    <path d="M0,0 L10,10" />
  </svg>
);
const mockImportIcon = jest.fn().mockResolvedValue(MockIconComponent);

jest.mock('../Element/importIcon', () => mockImportIcon);

const mockFetch = jest.fn().mockResolvedValue({ text: () => Promise.resolve('<svg><path d="M0,0"/></svg>') });

global.fetch = mockFetch as any;

import { frameInsertedElement, importElementToCanvas } from './importElement';

describe('importElementToCanvas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPathEl.removeAttribute('data-np');
    mockIsInnerEngravingActive.mockReturnValue(false);
  });

  describe('JSON element import (builtInElements)', () => {
    it('should import a predefined JSON element directly', async () => {
      await importElementToCanvas('basic/icon-circle');

      expect(mockAddSvgElementFromJson).toHaveBeenCalledTimes(1);
      expect(mockAddSvgElementFromJson).toHaveBeenCalledWith({
        attr: { cx: 250, cy: 250, id: 'svg_1', rx: 250, ry: 250 },
        element: 'ellipse',
      });
      expect(mockUpdateElementColor).toHaveBeenCalledTimes(1);
      expect(mockSelectOnly).toHaveBeenCalledTimes(1);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });

    it('places the new shape in view within the same undo step as the insert', async () => {
      await expect(importElementToCanvas('basic/icon-circle')).resolves.toBe(mockPathEl);

      const batch = mockAddCommandToHistory.mock.calls[0][0];

      expect(mockInsertElementCommand).toHaveBeenCalledWith(mockPathEl);
      expect(mockPlaceNewContent).toHaveBeenCalledTimes(1);
      expect(mockPlaceNewContent).toHaveBeenCalledWith([mockPathEl], batch, undefined);
      expect(mockAddSubCommand).toHaveBeenCalledTimes(1);
      expect(mockPlaceNewContent.mock.invocationCallOrder[0]).toBeLessThan(
        mockAddCommandToHistory.mock.invocationCallOrder[0],
      );
      expect(mockPlaceNewContent.mock.invocationCallOrder[0]).toBeLessThan(mockSelectOnly.mock.invocationCallOrder[0]);
    });

    it('places the new shape beside a panel that stays open', async () => {
      const drawer = document.createElement('div');

      await importElementToCanvas('basic/icon-circle', { coveredBy: drawer });

      expect(mockPlaceNewContent).toHaveBeenCalledWith([mockPathEl], expect.anything(), { coveredBy: drawer });
    });

    it('keeps the editable source when importing a predefined element in 3D', async () => {
      mockIsInnerEngravingActive.mockReturnValue(true);

      await expect(importElementToCanvas('basic/icon-circle')).resolves.toBeNull();

      expect(mockImportSvgElementAsStl).toHaveBeenCalledTimes(1);
      expect(mockImportSvgElementAsStl).toHaveBeenCalledWith(expect.objectContaining({ tagName: 'ellipse' }), {
        preserveSource: true,
        unit: 'scene',
      });
      expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
      expect(mockPlaceNewContent).not.toHaveBeenCalled();
    });
  });

  describe('builtin SVG icon import', () => {
    const createMockPathItem = () => {
      const item = Object.create(MockPath.prototype);

      Object.assign(item, {
        bounds: { height: 100, left: 0, top: 0, width: 200, x: 0, y: 0 },
        pathData: 'M0,0 L10,10',
        remove: jest.fn(),
        scale: jest.fn(),
        unite: jest.fn(),
      });

      return item;
    };

    it('should load icon, render to SVG string, and import united path', async () => {
      const mockPathItem = createMockPathItem();
      const mockGroup = Object.create(MockGroup.prototype);

      mockGroup.children = [mockPathItem];
      mockImportSVG.mockReturnValue(mockGroup);

      await expect(importElementToCanvas('basic/mock-svg-icon')).resolves.toBe(mockPathEl);

      expect(mockImportIcon).toHaveBeenCalledWith('basic/mock-svg-icon');
      expect(mockImportSVG).toHaveBeenCalled();
      expect(mockPathItem.scale).toHaveBeenCalled();
      expect(mockAddSvgElementFromJson).toHaveBeenCalledTimes(1);
      expect(mockAddSvgElementFromJson).toHaveBeenCalledWith(expect.objectContaining({ element: 'path' }));
      expect(mockPathEl).not.toHaveAttribute('data-np');
      expect(mockConvertPath).toHaveBeenCalledTimes(1);
      expect(mockFixEnd).toHaveBeenCalledTimes(1);
      expect(mockUpdateElementColor).toHaveBeenCalledTimes(1);
      expect(mockSelectOnly).toHaveBeenCalledTimes(1);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(mockPlaceNewContent).toHaveBeenCalledWith(
        [mockPathEl],
        mockAddCommandToHistory.mock.calls[0][0],
        undefined,
      );
      expect(mockProjectRemove).toHaveBeenCalled();
    });

    it('keeps the editable path source when importing an SVG icon in 3D', async () => {
      const mockPathItem = createMockPathItem();
      const mockGroup = Object.create(MockGroup.prototype);

      mockGroup.children = [mockPathItem];
      mockImportSVG.mockReturnValue(mockGroup);
      mockIsInnerEngravingActive.mockReturnValue(true);

      await expect(importElementToCanvas('basic/mock-svg-icon')).resolves.toBeNull();

      expect(mockImportPathAsStl).toHaveBeenCalledWith('M0,0 L10,10', { preserveSource: true, unit: 'scene' });
      expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
    });

    it('should unite multiple paths into one', async () => {
      const path1 = createMockPathItem();
      const path2 = createMockPathItem();
      const unitedPath = createMockPathItem();

      path1.unite.mockReturnValue(unitedPath);

      const mockGroup = Object.create(MockGroup.prototype);

      mockGroup.children = [path1, path2];
      mockImportSVG.mockReturnValue(mockGroup);

      await importElementToCanvas('basic/multi-path-icon');

      expect(path1.unite).toHaveBeenCalledWith(path2);
      expect(path1.remove).toHaveBeenCalled();
      expect(path2.remove).toHaveBeenCalled();
      expect(mockAddSvgElementFromJson).toHaveBeenCalledTimes(1);
    });

    it('should skip import when no paths found', async () => {
      const mockGroup = Object.create(MockGroup.prototype);

      mockGroup.children = [];
      mockImportSVG.mockReturnValue(mockGroup);

      await expect(importElementToCanvas('basic/empty-icon')).resolves.toBeNull();

      expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockProjectRemove).toHaveBeenCalled();
    });
  });

  describe('NP icon import', () => {
    const createMockPathItem = () => {
      const item = Object.create(MockPath.prototype);

      Object.assign(item, {
        bounds: { height: 100, left: 0, top: 0, width: 200, x: 0, y: 0 },
        pathData: 'M0,0 L10,10',
        remove: jest.fn(),
        scale: jest.fn(),
        unite: jest.fn(),
      });

      return item;
    };

    it('should fetch NP icon and import via importSvgPaths', async () => {
      const mockPathItem = createMockPathItem();
      const mockGroup = Object.create(MockGroup.prototype);

      mockGroup.children = [mockPathItem];
      mockImportSVG.mockReturnValue(mockGroup);

      await expect(importElementToCanvas('np/5678')).resolves.toBe(mockPathEl);

      expect(mockOpenNonstopProgress).toHaveBeenCalledWith({
        id: 'import-noun-project-svg',
        message: 'Loading image, please wait...',
      });
      expect(mockGetNPIconByID).toHaveBeenCalledWith('5678');
      expect(mockFetch).toHaveBeenCalledWith('data:image/svg+xml;base64,1234');
      expect(mockImportSVG).toHaveBeenCalled();
      expect(mockAddSvgElementFromJson).toHaveBeenCalledTimes(1);
      expect(mockPathEl).toHaveAttribute('data-np', '1');
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenCalledWith('import-noun-project-svg');
    });

    it('should handle null base64 response', async () => {
      mockGetNPIconByID.mockResolvedValueOnce(null);

      await expect(importElementToCanvas('np/9999')).resolves.toBeNull();

      expect(mockGetNPIconByID).toHaveBeenCalledWith('9999');
      expect(mockFetch).not.toHaveBeenCalled();
      expect(mockImportSVG).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledWith('import-noun-project-svg');
    });

    it('places the icon when the account check still holds once it has arrived', async () => {
      const mockGroup = Object.create(MockGroup.prototype);

      mockGroup.children = [createMockPathItem()];
      mockImportSVG.mockReturnValue(mockGroup);

      const authorize = jest.fn(() => true);

      await expect(importElementToCanvas('np/5678', undefined, { authorize })).resolves.toBe(mockPathEl);
      expect(authorize).toHaveBeenCalledTimes(1);
      expect(mockPathEl).toHaveAttribute('data-np', '1');
    });

    it('drops an icon that arrives after the account changed, placing nothing', async () => {
      const authorize = jest.fn(() => false);

      await expect(importElementToCanvas('np/5678', undefined, { authorize })).resolves.toBeNull();
      expect(mockGetNPIconByID).toHaveBeenCalledWith('5678');
      expect(mockImportSVG).not.toHaveBeenCalled();
      expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledWith('import-noun-project-svg');
    });

    it('should close progress even on error', async () => {
      mockGetNPIconByID.mockRejectedValueOnce(new Error('Network error'));

      await expect(importElementToCanvas('np/error')).rejects.toThrow('Network error');
      expect(mockPopById).toHaveBeenCalledWith('import-noun-project-svg');
    });
  });

  describe('frameInsertedElement', () => {
    let elem: SVGGraphicsElement;

    beforeEach(() => {
      jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
        callback(0);

        return 0;
      });
      document.body.innerHTML = '<div id="workarea"></div>';

      const workarea = document.getElementById('workarea')!;

      Object.defineProperty(workarea, 'clientWidth', { value: 375 });
      Object.defineProperty(workarea, 'clientHeight', { value: 600 });
      elem = document.createElementNS(NS.SVG, 'rect') as SVGGraphicsElement;
      elem.getBBox = () => ({ height: 500, width: 500, x: 0, y: 0 }) as DOMRect;
      elem.scrollIntoView = jest.fn();
      mockGetSelectedElements.mockReturnValue([elem]);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('zooms so the element fills half of the visible canvas and centres it', async () => {
      await frameInsertedElement(elem);

      expect(mockZoom).toHaveBeenCalledTimes(1);
      expect(mockZoom).toHaveBeenCalledWith(Math.min((0.5 * 375) / 500, (0.5 * 600) / 500));
      expect(elem.scrollIntoView).toHaveBeenCalledTimes(1);
      expect(elem.scrollIntoView).toHaveBeenCalledWith({ behavior: 'instant', block: 'center', inline: 'center' });
    });

    it('uses the length of a line', async () => {
      elem.getBBox = () => ({ height: 0, width: 1000, x: 0, y: 0 }) as DOMRect;

      await frameInsertedElement(elem);

      expect(mockZoom).toHaveBeenCalledWith((0.5 * 375) / 1000);
    });

    it('does nothing when the element is no longer selected', async () => {
      mockGetSelectedElements.mockReturnValue([]);

      await frameInsertedElement(elem);

      expect(mockZoom).not.toHaveBeenCalled();
      expect(elem.scrollIntoView).not.toHaveBeenCalled();
    });

    it('does nothing for an element without size', async () => {
      elem.getBBox = () => ({ height: 0, width: 0, x: 0, y: 0 }) as DOMRect;

      await frameInsertedElement(elem);

      expect(mockZoom).not.toHaveBeenCalled();
    });
  });
});
