import React from 'react';

import { act, render, within } from '@testing-library/react';

import CanvasTabBar from '@core/app/components/mobile/CanvasTabBar';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useScreenStore } from '@core/app/stores/screenStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';

const mockRegister = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: { register: (...args: unknown[]) => mockRegister(...args) },
}));
jest.mock('@core/helpers/check-software', () => jest.fn());
jest.mock('@core/helpers/getOS', () => ({ getOS: () => 'MacOS' }));
jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/implementations/communicator', () => ({ off: jest.fn(), on: jest.fn() }));
jest.mock('@core/implementations/storage', () => ({ get: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('@core/app/svgedit/history/utils', () => ({ redo: jest.fn(), undo: jest.fn() }));

// the other top bar controls are not under test here
jest.mock('@core/app/stores/globalPreferenceStore');
jest.mock('./StandardToolbar', () => () => <div aria-label="Standard Toolbar" role="toolbar" />);
jest.mock('./SymbolEditControls', () => () => <div>SymbolEditControls</div>);
jest.mock('./AutoFocusButton', () => () => null);
jest.mock('./DrawerMenu', () => () => <button type="button">Main menu</button>);
jest.mock('./FileName', () => () => null);
jest.mock('./FrameButton', () => () => <button type="button">Framing</button>);
jest.mock('./GoButton', () => () => <button type="button">Start</button>);
jest.mock('./Menu', () => () => null);
jest.mock('./PathPreviewButton', () => () => null);
jest.mock('./SelectMachineButton', () => () => <button type="button">Select Machine</button>);
jest.mock('./tabs/Tabs', () => () => null);
jest.mock('./TopBarHints', () => () => null);
jest.mock('./WelcomePageButton', () => () => <button type="button">Home</button>);

// bottom tab bar dependencies
jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({ importImage: jest.fn() }));
jest.mock('@core/app/actions/dialog-caller', () => ({ showDocumentSettings: jest.fn() }));
jest.mock('@core/app/components/pass-through', () => ({ showPassThrough: jest.fn() }));
jest.mock('@core/app/components/beambox/RightPanel/contexts/ObjectPanelController', () => ({
  updateActiveKey: jest.fn(),
}));
jest.mock('@core/app/components/beambox/RightPanel/contexts/RightPanelController', () => ({
  setDisplayLayer: jest.fn(),
}));
jest.mock('@core/app/stores/cameraPreview', () => ({
  useCameraPreviewStore: () => ({ isDrawing: false, isStarting: false }),
}));
jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ setMouseMode: jest.fn() }));
jest.mock('@core/app/svgedit/text/createNewText', () => jest.fn());
jest.mock('@core/app/svgedit/workarea', () => ({ zoom: jest.fn() }));
jest.mock('@core/helpers/device/camera/previewMode', () => ({ handlePreviewClick: jest.fn() }));
jest.mock('@core/app/components/settings/modal/SettingsModal', () => ({ showSettingsModal: jest.fn() }));

import { usePreviewMachine } from '../PathPreview/previewMachine';

import TopBar from './TopBar';

const renderEditorBars = () =>
  render(
    <CanvasContext value={{ hasPassthroughExtension: false, setSelectedDevice: jest.fn() } as any}>
      <TopBar />
      <CanvasTabBar />
    </CanvasContext>,
  );

describe('TopBar on phones', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRegister.mockReturnValue(jest.fn());
    useHistoryStore.setState({ canRedo: true, canUndo: true });
    useScreenStore.setState({ isMobile: false });
  });

  test('shares real discovery results with the active preview and ignores callbacks after unmount', () => {
    const { unmount } = renderEditorBars();
    const onDevices = mockRegister.mock.calls.find(([id]) => id === 'top-bar')![1];

    act(() => onDevices([{ serial: 'XXXXXXXXXX' }]));
    expect(usePreviewMachine.getState()).toBe(false);
    act(() => onDevices([{ serial: '1234567890' }]));
    expect(usePreviewMachine.getState()).toBe(true);
    act(() => onDevices([]));
    expect(usePreviewMachine.getState()).toBe(false);
    act(() => onDevices([{ ipaddr: '127.0.0.1', serial: 'XXXXXXXXXX' }]));
    expect(usePreviewMachine.getState()).toBe(true);
    act(() => onDevices([{ ipaddr: '192.0.2.10', serial: 'XXXXXXXXXX' }]));
    expect(usePreviewMachine.getState()).toBe(false);
    unmount();
    act(() => onDevices([{ serial: '1234567890' }]));
    expect(usePreviewMachine.getState()).toBe(false);
  });

  test('Undo, Redo and Document Settings move from the top bar to the bottom tab bar', () => {
    useScreenStore.setState({ isMobile: true });

    const { container } = renderEditorBars();
    const topBar = container.querySelector('.top-bar') as HTMLElement;
    const tabBar = container.querySelector('#mobile-tab-bar') as HTMLElement;

    expect(within(topBar).queryByTitle(/^Undo/)).not.toBeInTheDocument();
    expect(within(topBar).queryByTitle(/^Redo/)).not.toBeInTheDocument();
    expect(within(topBar).queryByRole('button', { name: 'Document Settings' })).not.toBeInTheDocument();
    expect(within(tabBar).getByRole('button', { name: 'Undo' })).toBeEnabled();
    expect(within(tabBar).getByRole('button', { name: 'Redo' })).toBeEnabled();
    expect(within(tabBar).getByText('Document')).toBeInTheDocument();
    expect(
      within(topBar)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Home', 'Select Machine', 'Framing', 'Start']);
  });

  test('desktop web keeps Undo, Redo and Document Settings in the top bar', () => {
    const { container } = renderEditorBars();
    const topBar = container.querySelector('.top-bar') as HTMLElement;

    expect(within(topBar).getByTitle(/^Undo/)).toBeInTheDocument();
    expect(within(topBar).getByTitle(/^Redo/)).toBeInTheDocument();
    expect(within(topBar).getByRole('button', { name: 'Document Settings' })).toBeInTheDocument();
    expect(container.querySelector('#mobile-tab-bar')).not.toBeInTheDocument();
  });
});
