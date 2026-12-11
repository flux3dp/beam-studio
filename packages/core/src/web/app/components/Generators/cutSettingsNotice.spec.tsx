import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';
import { notification } from 'antd';

import { useLayerStore } from '@core/app/stores/layer/layerStore';

const mockSetDisplayLayer = jest.fn();
const mockSetPanelType = jest.fn();

jest.mock('@core/app/components/beambox/RightPanel/contexts/RightPanelController', () => ({
  setDisplayLayer: (...args: unknown[]) => mockSetDisplayLayer(...args),
  setPanelType: (...args: unknown[]) => mockSetPanelType(...args),
}));

const mockShowPanel = jest.fn();

jest.mock('@core/app/widgets/dockable/utils', () => ({
  showPanel: (...args: unknown[]) => mockShowPanel(...args),
}));

const mockIsMobile = jest.fn();

jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => mockIsMobile() }));

const mockSetSelectedLayers = jest.fn();
const mockGetLayerByName = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerByName: (...args: unknown[]) => mockGetLayerByName(...args),
  getLayerCanvasId: (group: Element) => group.getAttribute('data-canvas-id') ?? 'c0',
  setSelectedLayers: (...args: unknown[]) => mockSetSelectedLayers(...args),
}));

const mockSwitchCanvas = jest.fn();

jest.mock('@core/app/svgedit/canvases/showCanvasLater', () => ({
  showCanvasLater: async (...args: unknown[]) => mockSwitchCanvas(...args),
}));

const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: (...args: unknown[]) => mockClearSelection(...args),
}));

import { CUT_SETTINGS_NOTICE_KEY, getCutLayers, showCutSettingsNotice } from './cutSettingsNotice';

const NS_SVG = 'http://www.w3.org/2000/svg';

const createLayer = (name: string, connected = true): SVGGElement => {
  const g = document.createElementNS(NS_SVG, 'g');
  const title = document.createElementNS(NS_SVG, 'title');

  title.textContent = name;
  g.appendChild(title);

  if (connected) document.body.appendChild(g);

  return g;
};

/** Review settings shows the layers' canvas first, which finishes after a tick */
const clickReviewSettings = async (): Promise<void> => {
  await act(async () => {
    fireEvent.click(screen.getByText('Review settings'));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

describe('test cutSettingsNotice', () => {
  let infoSpy: jest.SpyInstance;
  let destroySpy: jest.SpyInstance;

  const renderNotice = () => {
    const [[config]] = infoSpy.mock.calls;

    return render(
      <div className="ant-notification">
        <div>{config.message}</div>
        <div>{config.description}</div>
        <div>{config.btn}</div>
      </div>,
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';
    mockIsMobile.mockReturnValue(false);
    mockSwitchCanvas.mockReturnValue(true);
    infoSpy = jest.spyOn(notification, 'info').mockImplementation(() => {});
    destroySpy = jest.spyOn(notification, 'destroy').mockImplementation(() => {});
    window.requestAnimationFrame = (cb: (time: number) => void) => {
      cb(0);

      return 0;
    };
  });

  afterEach(() => {
    infoSpy.mockRestore();
    destroySpy.mockRestore();
  });

  it('lists the cut layers in a persistent notice with a fixed key, without touching the document', () => {
    showCutSettingsNotice([
      { element: createLayer('Puzzle Pieces 2'), name: 'Puzzle Pieces 2' },
      { element: createLayer('Board Base 2'), name: 'Board Base 2' },
    ]);

    expect(infoSpy).toHaveBeenCalledTimes(1);
    expect(infoSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        duration: 0,
        key: CUT_SETTINGS_NOTICE_KEY,
        message: 'Review cut settings',
        placement: 'topRight',
        role: 'status',
      }),
    );
    renderNotice();
    expect(screen.getByText(/The cut layers use default settings/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Puzzle Pieces 2',
      'Board Base 2',
    ]);
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
    expect(mockClearSelection).not.toHaveBeenCalled();
    expect(mockShowPanel).not.toHaveBeenCalled();
  });

  it('shows nothing without cut layers', () => {
    showCutSettingsNotice([]);

    expect(infoSpy).not.toHaveBeenCalled();
  });

  it('opens the Layers panel on the first layer still in the document', async () => {
    showCutSettingsNotice([
      { element: createLayer('Box 1-1', false), name: 'Box 1-1' },
      { element: createLayer('Renamed'), name: 'Box 1-2' },
    ]);
    renderNotice();
    await clickReviewSettings();

    expect(mockSetPanelType).toHaveBeenCalledTimes(1);
    expect(mockShowPanel).toHaveBeenCalledWith('panelLayerControls');
    expect(mockClearSelection).toHaveBeenCalledTimes(1);
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Renamed']);
    expect(destroySpy).toHaveBeenCalledWith(CUT_SETTINGS_NOTICE_KEY);
  });

  it('shows the canvas of the layers before selecting one', async () => {
    const element = createLayer('Box 1-1@@c-back');

    element.setAttribute('data-canvas-id', 'c-back');
    showCutSettingsNotice([{ element, name: 'Box 1-1' }]);
    renderNotice();
    await clickReviewSettings();

    expect(mockSwitchCanvas).toHaveBeenCalledWith('c-back');
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Box 1-1@@c-back']);
  });

  it('selects nothing while the canvas cannot be switched', async () => {
    mockSwitchCanvas.mockReturnValue(false);
    showCutSettingsNotice([{ element: createLayer('Box 1-1'), name: 'Box 1-1' }]);
    renderNotice();
    await clickReviewSettings();

    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
    expect(mockShowPanel).not.toHaveBeenCalled();
  });

  it('opens the Layer tab on mobile', async () => {
    mockIsMobile.mockReturnValue(true);
    showCutSettingsNotice([{ element: createLayer('Stamp - Outline'), name: 'Stamp - Outline' }]);

    expect(infoSpy).toHaveBeenCalledWith(expect.objectContaining({ placement: 'top' }));
    renderNotice();
    await clickReviewSettings();

    expect(mockSetDisplayLayer).toHaveBeenCalledWith(true);
    expect(mockShowPanel).not.toHaveBeenCalled();
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Stamp - Outline']);
  });

  it('closes on Close without selecting anything', () => {
    showCutSettingsNotice([{ element: createLayer('Keychain - Outline'), name: 'Keychain - Outline' }]);
    renderNotice();
    fireEvent.click(screen.getByText('Close'));

    expect(destroySpy).toHaveBeenCalledWith(CUT_SETTINGS_NOTICE_KEY);
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
  });

  it('closes once none of its layers is in the document', () => {
    const subscribe = useLayerStore.subscribe as jest.Mock;
    const unsubscribe = jest.fn();

    subscribe.mockReturnValue(unsubscribe);

    const first = createLayer('Puzzle Pieces');
    const second = createLayer('Raised Edges');

    showCutSettingsNotice([
      { element: first, name: 'Puzzle Pieces' },
      { element: second, name: 'Raised Edges' },
    ]);

    const listener = subscribe.mock.calls.at(-1)[0];

    first.remove();
    listener();
    expect(destroySpy).not.toHaveBeenCalled();
    second.remove();
    listener();
    expect(destroySpy).toHaveBeenCalledWith(CUT_SETTINGS_NOTICE_KEY);
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('looks up the layers an import created by name', () => {
    const group = createLayer('Puzzle Pieces');

    mockGetLayerByName.mockImplementation((name: string) =>
      name === 'Puzzle Pieces' ? { getGroup: () => group } : null,
    );

    expect(getCutLayers(['Puzzle Pieces', 'Board Base'])).toEqual([{ element: group, name: 'Puzzle Pieces' }]);
  });
});
