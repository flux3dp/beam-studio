import layoutConstants from '@core/app/constants/layout-constants';

jest.mock('@core/app/actions/beambox/beambox-global-interaction', () => ({ onCanvasModeChange: jest.fn() }));
jest.mock('@core/app/actions/tabController', () => ({ isFocused: true }));
jest.mock('@core/app/svgedit/workarea', () => ({ resetView: jest.fn() }));
jest.mock('@core/helpers/menubar/view', () => ({ updateZoomWithWindow: jest.fn() }));

// the real module imports every dock panel component
jest.mock('./constants', () => ({
  borderSize: 2,
  defaultLayout: {},
  drawerContainerId: 'drawer-container',
  fixedGroupIds: ['groupTools', 'groupCanvas'],
  fixedPanelIds: ['panelTools', 'panelCanvas'],
  minFloatingHeight: 200,
  panelConfigs: { panelCanvases: { component: 'rightPanelCanvases', id: 'panelCanvases' } },
  rightPanelWidth: 260,
}));

import storage from '@core/implementations/storage';

import { addFloatingGroup, disableDockview, loadLayout, onReady, saveLayout, setMovedPanel } from './utils';

const { topBarHeight } = layoutConstants;
const dockAreaHeight = 860;
// floatingFitMargin in utils.ts
const bottomMargin = 8;

const mockAddFloatingGroup = jest.fn();
const mockGetGroup = jest.fn();

const createGroup = (dockedHeight: number, location = 'grid') => {
  const group = {
    api: { location: { type: location } },
    element: { getBoundingClientRect: () => ({ height: dockedHeight, left: 1180, top: 0, width: 260 }) },
    id: 'groupControls',
    panels: [] as Array<{ group: unknown }>,
  };

  group.panels.push({ group });

  return group;
};

const mockLayout = jest.fn();
const mockToJSON = jest.fn();

const mockAddPanel = jest.fn();

const mockApi = {
  addFloatingGroup: (...args: unknown[]) => mockAddFloatingGroup(...args),
  addPanel: (...args: unknown[]) => mockAddPanel(...args),
  fromJSON: jest.fn(),
  getGroup: (...args: unknown[]) => mockGetGroup(...args),
  getPanel: jest.fn(),
  groups: [] as unknown[],
  height: dockAreaHeight,
  layout: (...args: unknown[]) => mockLayout(...args),
  onDidLayoutChange: jest.fn(),
  onWillDrop: jest.fn(),
  onWillShowOverlay: jest.fn(),
  panels: [] as unknown[],
  toJSON: () => mockToJSON(),
};

beforeEach(() => {
  jest.clearAllMocks();
  mockApi.groups = [];
  mockApi.panels = [];
  mockToJSON.mockReturnValue({ floatingGroups: [] });
  onReady({ api: mockApi } as any);
});

afterEach(() => {
  disableDockview();
});

describe('dockable utils addFloatingGroup', () => {
  const floatFrom = (dockedHeight: number, clientY: number) => {
    const group = createGroup(dockedHeight);

    mockGetGroup.mockReturnValue(group);
    addFloatingGroup('groupControls', { width: 300, x: 900, y: clientY });

    expect(mockAddFloatingGroup).toHaveBeenCalledTimes(1);
    expect(mockAddFloatingGroup.mock.calls[0][0]).toBe(group);

    return mockAddFloatingGroup.mock.calls[0][1];
  };

  test('a full-height docked group floats as tall as fits under its new top edge', () => {
    const clientY = topBarHeight + 20;
    const option = floatFrom(dockAreaHeight, clientY);

    // the top bar is not part of the dock area; width and position are passed on as given
    expect(option).toEqual({ height: dockAreaHeight - 20 - bottomMargin, width: 300, x: 900, y: 20 });
    expect(option.y + option.height).toBeLessThan(dockAreaHeight);
  });

  test('a shorter docked group keeps its height, plus the floating border', () => {
    const option = floatFrom(400, topBarHeight + 20);

    expect(option.height).toBe(402);
  });

  test('a group lower in the window is cut to the room left below it', () => {
    // lower half of a column split in two: 430 px tall, its header 450 px down the dock area
    const option = floatFrom(430, topBarHeight + 450);

    expect(option.height).toBe(dockAreaHeight - 450 - bottomMargin);
  });

  test('never floats lower than the minimum floating height', () => {
    expect(floatFrom(120, topBarHeight + 20).height).toBe(200);

    mockAddFloatingGroup.mockClear();
    // no room left below the click: still the minimum, dockview then moves the box up into view
    expect(floatFrom(430, topBarHeight + 760).height).toBe(200);
  });

  test('a click above the dock area counts as its top edge', () => {
    const option = floatFrom(dockAreaHeight, topBarHeight - 10);

    expect(option.height).toBe(dockAreaHeight - bottomMargin);
  });

  test('a height given by the caller is passed on unchanged', () => {
    mockGetGroup.mockReturnValue(createGroup(dockAreaHeight));
    addFloatingGroup('groupControls', { height: 320, width: 300, x: 900, y: topBarHeight + 20 });

    expect(mockAddFloatingGroup.mock.calls[0][1]).toEqual({ height: 320, width: 300, x: 900, y: 20 });
  });

  test('a group that cannot be measured falls back to the dockview default', () => {
    const option = floatFrom(0, topBarHeight + 20);

    expect(option).toEqual({ width: 300, x: 900, y: 20 });
  });

  test('does nothing for an unknown group', () => {
    mockGetGroup.mockReturnValue(undefined);
    addFloatingGroup('missing', { width: 300, x: 900, y: 100 });

    expect(mockAddFloatingGroup).not.toHaveBeenCalled();
  });
});

describe('docking a floated group back', () => {
  test('its floating height is applied only while the other panels are put back, then released', () => {
    const floatingHeight = dockAreaHeight - 20 - bottomMargin;
    const mockSetConstraints = jest.fn();
    const mockSetSize = jest.fn();
    const location = { type: 'floating' };
    const group = {
      api: { location, setConstraints: mockSetConstraints, setSize: mockSetSize },
      element: { getBoundingClientRect: () => ({ height: floatingHeight, left: 880, top: 20, width: 300 }) },
      id: 'groupControls',
      panels: [] as unknown[],
    };
    const panel = { api: { group, id: 'panelLayerControls', location }, group, id: 'panelLayerControls' };

    group.panels.push(panel);
    mockApi.groups = [group];
    mockApi.panels = [panel];
    mockToJSON.mockReturnValue({
      floatingGroups: [
        { data: { id: 'groupControls' }, position: { height: floatingHeight, left: 880, top: 20, width: 300 } },
      ],
    });

    // what the dock button does: remember the sizes, then move the group into the grid
    setMovedPanel(panel.api as any);
    location.type = 'grid';
    mockToJSON.mockReturnValue({ floatingGroups: [] });
    saveLayout();

    expect(mockSetConstraints).toHaveBeenCalledTimes(2);
    expect(mockSetConstraints).toHaveBeenNthCalledWith(1, {
      maximumHeight: floatingHeight,
      maximumWidth: 300,
      minimumHeight: floatingHeight,
      minimumWidth: 300,
    });
    expect(mockSetConstraints).toHaveBeenNthCalledWith(2, {
      maximumHeight: Number.MAX_SAFE_INTEGER,
      maximumWidth: 520,
      minimumHeight: 100,
      minimumWidth: 260,
    });
    expect(mockLayout).toHaveBeenLastCalledWith(window.innerWidth, window.innerHeight - topBarHeight, true);
  });
});

describe('the Canvases tab for a layout saved before the pane', () => {
  const layersGroup = { id: 'groupControls' };

  beforeEach(() => {
    storage.removeAt('canvases-pane-introduced');
    storage.set('dockviewLayout', '{}');
    mockApi.getPanel.mockReset();
  });

  test('is added once beside Layers, behind the tab that shows, and the layout is saved with it', () => {
    mockApi.getPanel.mockImplementation((id: string) =>
      id === 'panelLayerControls' ? { group: layersGroup } : undefined,
    );
    loadLayout('storage');

    expect(mockAddPanel).toHaveBeenCalledTimes(1);
    expect(mockAddPanel).toHaveBeenCalledWith(
      expect.objectContaining({ inactive: true, position: { referenceGroup: 'groupControls' } }),
    );
    expect(storage.get('canvases-pane-introduced')).toBe(true);
    expect(storage.get('dockviewLayout')).toBe(JSON.stringify({ floatingGroups: [] }));

    // closed by the user, or simply the next start: never again
    mockAddPanel.mockClear();
    loadLayout('storage');
    expect(mockAddPanel).not.toHaveBeenCalled();
  });

  test('a layout that already has it (a new user, a reset layout) only records that', () => {
    mockApi.getPanel.mockImplementation((id: string) => (id === 'panelCanvases' ? { group: layersGroup } : undefined));
    loadLayout('storage');

    expect(mockAddPanel).not.toHaveBeenCalled();
    expect(storage.get('canvases-pane-introduced')).toBe(true);
  });

  test('the tutorial and default layouts are left as they are', () => {
    mockApi.getPanel.mockImplementation((id: string) =>
      id === 'panelLayerControls' ? { group: layersGroup } : undefined,
    );
    loadLayout('tutorial');
    loadLayout('default');

    expect(mockAddPanel).not.toHaveBeenCalled();
    expect(storage.get('canvases-pane-introduced')).toBeUndefined();
  });
});
