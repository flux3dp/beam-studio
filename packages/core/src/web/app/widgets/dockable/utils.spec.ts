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
  maximumWidth: 520,
  minFloatingHeight: 200,
  panelConfigs: { panelCanvases: { component: 'rightPanelCanvases', id: 'panelCanvases' } },
  rightPanelWidth: 260,
}));

import storage from '@core/implementations/storage';

import {
  addFloatingGroup,
  disableDockview,
  getPanelVisibility,
  loadLayout,
  onReady,
  saveLayout,
  setMovedPanel,
} from './utils';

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
const mockRemovePanel = jest.fn();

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
  removePanel: (...args: unknown[]) => mockRemovePanel(...args),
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

test('visibility reflects the active tab within its own group, including an unfocused floating group', () => {
  mockApi.getPanel.mockReturnValueOnce({ api: { isActive: false, isVisible: true } });
  expect(getPanelVisibility('panelObjectProperties')).toBe('visible');
  mockApi.getPanel.mockReturnValueOnce({ api: { isActive: false, isVisible: false } });
  expect(getPanelVisibility('panelObjectProperties')).toBe('hidden');
  mockApi.getPanel.mockReturnValueOnce(undefined);
  expect(getPanelVisibility('panelObjectProperties')).toBe('missing');
  disableDockview();
  expect(getPanelVisibility('panelObjectProperties')).toBeUndefined();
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

describe('a Canvases tab added to the saved layout automatically', () => {
  const canvasesPanel = { group: { id: 'groupControls' } };

  beforeEach(() => {
    storage.set('dockviewLayout', '{}');
    mockApi.getPanel.mockReset();
    mockApi.getPanel.mockImplementation((id: string) => (id === 'panelCanvases' ? canvasesPanel : undefined));
  });

  test('is taken out once, and the layout is saved without it', () => {
    storage.set('canvases-pane-introduced', true);
    loadLayout('storage');

    expect(mockRemovePanel).toHaveBeenCalledTimes(1);
    expect(mockRemovePanel).toHaveBeenCalledWith(canvasesPanel);
    expect(storage.get('canvases-pane-introduced')).toBeUndefined();
    expect(storage.get('dockviewLayout')).toBe(JSON.stringify({ floatingGroups: [] }));

    // opened again from Window › Canvases: it stays
    mockRemovePanel.mockClear();
    loadLayout('storage');
    expect(mockRemovePanel).not.toHaveBeenCalled();
  });

  test('a layout never given the tab is left alone, and no tab is added', () => {
    storage.removeAt('canvases-pane-introduced');
    loadLayout('storage');

    expect(mockRemovePanel).not.toHaveBeenCalled();
    expect(mockAddPanel).not.toHaveBeenCalled();
    expect(storage.get('dockviewLayout')).toBe('{}');
  });

  test('the tutorial and default layouts are left as they are', () => {
    storage.set('canvases-pane-introduced', true);
    loadLayout('tutorial');
    loadLayout('default');

    expect(mockRemovePanel).not.toHaveBeenCalled();
    expect(storage.get('canvases-pane-introduced')).toBe(true);
    storage.removeAt('canvases-pane-introduced');
  });
});

describe('the right-hand group on a layout new to the user', () => {
  const mockSetSize = jest.fn();

  /** A docked group 260 px wide whose tabs are `tabWidths` px wide, beside a 28 px float button */
  const createControlsGroup = (tabWidths: number[], location = 'grid') => {
    const element = document.createElement('div');
    const header = document.createElement('div');
    const actions = document.createElement('div');

    header.className = 'dv-tabs-and-actions-container';
    tabWidths.forEach((width) => {
      const tab = document.createElement('div');

      tab.className = 'dv-tab';
      tab.textContent = 'Tab';
      Object.defineProperty(tab, 'scrollWidth', { value: width });
      header.appendChild(tab);
    });
    actions.className = 'dv-right-actions-container';
    Object.defineProperty(actions, 'offsetWidth', { value: 28 });
    header.appendChild(actions);
    element.appendChild(header);

    return { api: { location: { type: location }, setSize: mockSetSize }, element, id: 'groupControls', width: 260 };
  };

  const useGroup = (group: ReturnType<typeof createControlsGroup>) =>
    mockApi.getPanel.mockImplementation((id: string) => (id === 'panelLayerControls' ? { group } : undefined));

  beforeEach(() => {
    mockSetSize.mockClear();
    mockApi.getPanel.mockReset();
    storage.removeAt('canvases-pane-introduced');
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);

      return 0;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('a reset layout widens the group so its tabs show whole (long labels, a Path Edit tab)', () => {
    useGroup(createControlsGroup([84, 91, 100]));
    loadLayout('default');

    expect(mockSetSize).toHaveBeenCalledWith({ width: 303 });
  });

  test('a new user (nothing saved) gets the same fit', () => {
    storage.removeAt('dockviewLayout');
    useGroup(createControlsGroup([84, 91, 100]));
    loadLayout('storage');

    expect(mockSetSize).toHaveBeenCalledWith({ width: 303 });
  });

  test('tabs that already fit leave the width alone, and the width stops at the panels maximum', () => {
    useGroup(createControlsGroup([70, 70, 70]));
    loadLayout('default');
    expect(mockSetSize).not.toHaveBeenCalled();

    useGroup(createControlsGroup([200, 200, 200]));
    loadLayout('default');
    expect(mockSetSize).toHaveBeenCalledWith({ width: 520 });
  });

  test('waits for the tab components to render before measuring', () => {
    const group = createControlsGroup([84, 91, 100]);
    const tabs = [...group.element.querySelectorAll('.dv-tab')];
    let frames = 0;

    tabs.forEach((tab) => {
      tab.textContent = '';
    });
    (window.requestAnimationFrame as jest.Mock).mockImplementation((callback) => {
      frames += 1;

      // the labels arrive on the third frame
      if (frames === 3) {
        tabs.forEach((tab) => {
          tab.textContent = 'Tab';
        });
      }

      callback(0);

      return 0;
    });
    useGroup(group);
    loadLayout('default');

    expect(frames).toBe(3);
    expect(mockSetSize).toHaveBeenCalledWith({ width: 303 });
  });

  test('a saved layout, the tutorial layout and a floating group keep their width', () => {
    storage.set('dockviewLayout', '{}');
    useGroup(createControlsGroup([84, 91, 100]));
    loadLayout('storage');
    loadLayout('tutorial');

    useGroup(createControlsGroup([84, 91, 100], 'floating'));
    loadLayout('default');

    expect(mockSetSize).not.toHaveBeenCalled();
  });
});
