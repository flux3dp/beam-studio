import React, { act } from 'react';

import { fireEvent, render, screen, within } from '@testing-library/react';

import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useScreenStore } from '@core/app/stores/screenStore';

import type { StarterPack } from './types';

const mockShowFlux101 = jest.fn();
const mockRegister = jest.fn();
const mockOpen = jest.fn();
const mockGetApprovedPack = jest.fn();
const mockGetPilotModels = jest.fn();
const mockIsPristineDocument = jest.fn();
const mockIsStarterDocument = jest.fn();
const mockLoadStarter = jest.fn();
const mockGetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));

jest.mock('@core/app/components/dialogs/Flux101', () => ({
  showFlux101: (...args: any[]) => mockShowFlux101(...args),
}));

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: { register: (...args: any[]) => mockRegister(...args) },
}));

jest.mock('@core/implementations/browser', () => ({
  open: (...args: any[]) => mockOpen(...args),
}));

jest.mock('./utils/packs', () => ({
  ...jest.requireActual('./utils/packs'),
  getApprovedPack: (...args: any[]) => mockGetApprovedPack(...args),
  getPilotModels: () => mockGetPilotModels(),
}));

jest.mock('./utils/document', () => ({
  isPristineDocument: () => mockIsPristineDocument(),
  isStarterDocument: (...args: any[]) => mockIsStarterDocument(...args),
}));

jest.mock('./utils/loadStarter', () => ({
  loadStarter: (...args: any[]) => mockLoadStarter(...args),
}));

import FirstProjectGuide from '.';
import { closeFirstProjectGuide, openFirstProjectGuide } from './openFirstProjectGuide';
import { useFirstProjectGuideStore } from './store';

const copy = {
  acknowledgment: 'Fake acknowledgment',
  description: 'Fake description',
  focusSteps: ['Fake focus step'],
  material: 'Fake stock, 3 mm',
  name: 'Fake leaf',
  safety: ['Fake reviewed safety sentence'],
};
const pack: StarterPack = {
  approvedReview: 'fake-review-1',
  asset: { path: 'starters/fake-leaf.bvg', sha256: 'abc' },
  copy: { en: copy },
  id: 'fake-leaf',
  layers: ['Engraving'],
  model: 'fbm1',
  revision: 1,
};
const machine = { model: 'fbm1' as const, name: 'Lab A', serial: 'FAKE000001', uuid: 'fake-uuid-a' };

const renderGuide = (selectedDevice: null | typeof machine = null) =>
  render(
    <CanvasContext value={{ selectedDevice } as any}>
      <button id="left-Preview" onClick={mockPreviewClick} type="button">
        Camera Preview
      </button>
      <button id="topbar-go" onClick={mockGoClick} type="button">
        Go
      </button>
      <FirstProjectGuide />
    </CanvasContext>,
  );

const mockPreviewClick = jest.fn();
const mockGoClick = jest.fn();
const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));

describe('FirstProjectGuide', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
    mockGetApprovedPack.mockReturnValue(null);
    mockGetPilotModels.mockReturnValue([]);
    mockIsPristineDocument.mockReturnValue(true);
    mockIsStarterDocument.mockReturnValue(true);
    mockLoadStarter.mockResolvedValue('Fake leaf');
    mockRegister.mockReturnValue(jest.fn());
    mockGetSelectedDevice.mockReturnValue(null);
  });

  afterEach(() => jest.restoreAllMocks());

  test('renders nothing until it is opened', () => {
    const { container } = renderGuide();

    expect(container.querySelector('section')).toBeNull();
    expect(screen.queryByText('Read the first project guide')).toBeNull();
  });

  describe('reading edition', () => {
    test('reads all four steps without a machine and goes back to the checklist', () => {
      const onBackToChecklist = jest.fn();

      renderGuide();
      act(() => openFirstProjectGuide({ onBackToChecklist }));

      expect(screen.getByRole('region', { name: 'Read the first project guide' })).toMatchSnapshot();
      expect(screen.getByText('Example machine: beamo II')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Step 1 of 4 · Safety' })).toHaveFocus();
      // the sentence the app already ships; no checkbox when reading
      expect(screen.getByText('Never leave the machine running unattended.')).toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).toBeNull();
      expect(mockRegister).not.toHaveBeenCalled();

      click('Safety Consideration');
      // beamo II's own article
      expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/articles/13258320038415');

      click('Next');
      expect(screen.getByRole('heading', { name: 'Step 2 of 4 · Prepare' })).toHaveFocus();
      expect(
        screen.getByText('Place the material and focus the machine following the beamo II guide.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Open starter project' })).toBeNull();

      click('Next');
      expect(
        screen.getByText('In Camera Preview, position the entire artwork inside the material.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Show the Camera Preview button' })).toBeNull();

      click('Next');
      expect(screen.getByRole('heading', { name: 'Step 4 of 4 · Review' })).toBeInTheDocument();
      expect(
        screen.getByText('Choose Go in the top bar. In the Dashboard, check the job and choose Start Job when ready.'),
      ).toBeInTheDocument();

      click('Back');
      expect(screen.getByRole('heading', { name: 'Step 3 of 4 · Place' })).toHaveFocus();
      click('Next');

      click('Back to checklist');
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
      expect(onBackToChecklist).toHaveBeenCalledTimes(1);
      expect(mockLoadStarter).not.toHaveBeenCalled();
    });

    test('names the machine it was opened for and the models the project exists for', () => {
      mockGetPilotModels.mockReturnValue(['fbm1']);
      renderGuide();
      act(() => openFirstProjectGuide({ machine: { ...machine, model: 'fbb2', name: 'Shop B' } }));

      expect(screen.getByText('Shop B · Beambox II')).toBeInTheDocument();
      expect(screen.getByText('This project is available for beamo.')).toBeInTheDocument();
    });

    test('uses the checklist line for the machine, and labels an unknown model as reading the beamo II example', () => {
      renderGuide();
      act(() => openFirstProjectGuide({ machine, machineLabel: 'Lab A · beamo · 192.168.1.23' }));
      expect(screen.getByText('Lab A · beamo · 192.168.1.23')).toBeInTheDocument();

      act(() => openFirstProjectGuide({ machine: { ...machine, model: 'fzz9' as any, name: 'Mystery' } }));
      expect(screen.getByText('Mystery')).toBeInTheDocument();
      expect(screen.getByText('Example machine: beamo II')).toBeInTheDocument();
    });

    test('reading a machine that could make the example says how to unlock it', () => {
      mockGetApprovedPack.mockImplementation((model) => (model === 'fbm1' ? pack : null));
      renderGuide();
      act(() => openFirstProjectGuide({ intent: 'read', machine }));

      expect(
        screen.getByText('Select and connect Lab A in the editor to engrave the example. You can read the guide now.'),
      ).toBeInTheDocument();
      expect(mockRegister).not.toHaveBeenCalled();
    });

    test('without a checklist to return to, the last button closes', () => {
      const { container } = renderGuide();

      act(() => openFirstProjectGuide());
      ['Next', 'Next', 'Next'].forEach((name) => click(name));

      fireEvent.click(within(container.querySelector<HTMLElement>('.footer')!).getByRole('button', { name: 'Close' }));
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
    });

    test('Escape inside the rail ends the guide and reaches no editor shortcut', () => {
      const onWindowKeyDown = jest.fn();

      window.addEventListener('keydown', onWindowKeyDown);
      renderGuide();
      act(() => openFirstProjectGuide());

      fireEvent.keyDown(screen.getByRole('heading', { name: 'Step 1 of 4 · Safety' }), { key: 'Escape' });
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
      expect(onWindowKeyDown).not.toHaveBeenCalled();
      window.removeEventListener('keydown', onWindowKeyDown);
    });

    test('collapses to a resume button that brings back the same step', () => {
      renderGuide();
      act(() => openFirstProjectGuide());
      click('Next');

      click('Collapse guide');
      expect(screen.queryByRole('region')).toBeNull();

      click('Resume guide · Step 2 of 4 · Prepare');
      expect(screen.getByRole('heading', { name: 'Step 2 of 4 · Prepare' })).toHaveFocus();
    });

    test('gives focus back to its opener when it closes', () => {
      renderGuide();

      const opener = screen.getByRole('button', { name: 'Camera Preview' });

      opener.focus();
      act(() => openFirstProjectGuide());
      expect(opener).not.toHaveFocus();

      act(() => closeFirstProjectGuide());
      expect(opener).toHaveFocus();
    });

    test('is a closable reading sheet on phones, even for a supported machine', () => {
      mockGetApprovedPack.mockReturnValue(pack);
      useScreenStore.setState({ isMobile: true });
      renderGuide(machine);
      act(() => openFirstProjectGuide({ machine }));

      expect(screen.getByText('Read the first project guide')).toBeInTheDocument();
      expect(screen.queryByRole('region')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Collapse guide' })).toBeNull();

      click('Close');
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
    });
  });

  describe('physical edition', () => {
    beforeEach(() => {
      mockGetApprovedPack.mockReturnValue(pack);
      mockGetPilotModels.mockReturnValue(['fbm1']);
      // the machine is the top bar's selected, discovered machine when the guide opens
      mockGetSelectedDevice.mockReturnValue(machine);
    });

    test('makes the piece through the ordinary controls and records it once confirmed', async () => {
      const onComplete = jest.fn().mockResolvedValue(undefined);

      renderGuide(machine);
      act(() => openFirstProjectGuide({ machine, onBackToChecklist: jest.fn(), onComplete }));

      expect(screen.getByRole('region', { name: 'Engrave the example' })).toBeInTheDocument();
      expect(screen.getByText('Lab A · beamo')).toBeInTheDocument();
      expect(screen.getByText('Material: Fake stock, 3 mm')).toBeInTheDocument();
      expect(screen.getByText('Fake reviewed safety sentence')).toBeInTheDocument();
      expect(mockRegister).toHaveBeenCalledWith('first-project-guide', expect.any(Function));

      // Safety: Next waits for the acknowledgment, which it names as the reason
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Next' })).toHaveAccessibleDescription('Fake acknowledgment');
      fireEvent.click(screen.getByRole('checkbox', { name: 'Fake acknowledgment' }));
      click('Next');

      // Prepare: bundled focus directions, then the starter on request
      click('Focus instructions');
      expect(screen.getByText('Fake focus step')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
      await act(async () => click('Open starter project'));
      expect(mockLoadStarter).toHaveBeenCalledWith(pack, expect.anything());
      expect(screen.getByText('Fake leaf · 1 engraving layer')).toBeInTheDocument();
      click('Next');

      // Place: focus goes to the ordinary Camera Preview button, which is not pressed
      click('Show the Camera Preview button');
      expect(screen.getByRole('button', { name: 'Camera Preview' })).toHaveFocus();
      expect(mockPreviewClick).not.toHaveBeenCalled();
      click('Resume guide · Step 3 of 4 · Place');
      click('Placement checked');

      // Review: what will run, then focus on Go, which is not pressed either
      expect(screen.getByText('Engraving only')).toBeInTheDocument();
      click('Show the Go button');
      expect(screen.getByRole('button', { name: 'Go' })).toHaveFocus();
      expect(mockGoClick).not.toHaveBeenCalled();
      expect(screen.getByRole('heading', { name: 'After the run' })).toBeInTheDocument();
      expect(onComplete).not.toHaveBeenCalled();

      click('Not yet');
      expect(screen.getByRole('heading', { name: 'Step 4 of 4 · Review' })).toBeInTheDocument();
      click('Show the Go button');

      await act(async () => click('I made this piece'));
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('heading', { name: 'Your piece is ready' })).toBeInTheDocument();
      expect(screen.getByText('Test engraving marked done for Lab A.')).toBeInTheDocument();

      click('Open FLUX 101');
      expect(mockShowFlux101).toHaveBeenCalledTimes(1);
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
    });

    test('asks for a new project instead of loading over existing work', async () => {
      mockIsPristineDocument.mockReturnValue(false);
      renderGuide(machine);
      act(() => openFirstProjectGuide({ intent: 'make', machine, onComplete: jest.fn() }));
      fireEvent.click(screen.getByRole('checkbox'));
      click('Next');

      await act(async () => click('Open starter project'));
      expect(mockLoadStarter).not.toHaveBeenCalled();
      expect(screen.getByText('Open a new project to load the starter')).toBeInTheDocument();
      expect(screen.getByText('Save your work, then choose File > New and reopen this guide.')).toBeInTheDocument();
    });

    test('pauses while another machine is the editor target', () => {
      renderGuide({ ...machine, serial: 'FAKE000002', uuid: 'fake-uuid-b' });
      act(() => openFirstProjectGuide({ intent: 'make', machine, onComplete: jest.fn() }));
      fireEvent.click(screen.getByRole('checkbox'));
      click('Next');

      expect(
        screen.getByText('Reconnect Lab A to continue. The guide is paused. Your project is still open.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Open starter project' })).toBeDisabled();
    });

    test('waits for discovery before it pauses, and pauses once discovery no longer lists the machine', async () => {
      renderGuide(machine);
      act(() => openFirstProjectGuide({ intent: 'make', machine, onComplete: jest.fn() }));
      expect(useFirstProjectGuideStore.getState().isPaused).toBe(false);

      const onDevices = mockRegister.mock.lastCall![1];

      act(() => onDevices([{ ...machine, serial: 'FAKE000002', uuid: 'fake-uuid-b' }]));
      expect(useFirstProjectGuideStore.getState().isPaused).toBe(true);
      act(() => onDevices([machine]));
      expect(useFirstProjectGuideStore.getState().isPaused).toBe(false);
    });

    test('narrowing to a phone turns it into the reading sheet', () => {
      renderGuide(machine);
      act(() => openFirstProjectGuide({ intent: 'make', machine, onComplete: jest.fn() }));
      act(() => useScreenStore.setState({ isMobile: true }));

      expect(useFirstProjectGuideStore.getState()).toMatchObject({ mode: 'reading', onComplete: null });
      expect(screen.getByText('Read the first project guide')).toBeInTheDocument();
    });

    test('shows a failed save with Retry and withholds "marked done"', async () => {
      const onComplete = jest.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(undefined);

      jest.spyOn(console, 'error').mockImplementation(() => {});
      renderGuide(machine);
      act(() => openFirstProjectGuide({ machine, onComplete }));
      fireEvent.click(screen.getByRole('checkbox'));
      click('Next');
      await act(async () => click('Open starter project'));
      click('Next');
      click('Placement checked');
      click('Show the Go button');

      await act(async () => click('I made this piece'));
      expect(screen.getByRole('heading', { name: 'Your piece is ready' })).toBeInTheDocument();
      expect(screen.getByText('Progress could not be saved on this device.')).toBeInTheDocument();
      expect(screen.queryByText('Test engraving marked done for Lab A.')).toBeNull();

      await act(async () => click('Retry'));
      expect(screen.getByText('Test engraving marked done for Lab A.')).toBeInTheDocument();
    });
  });
});
