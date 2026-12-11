import React, { act } from 'react';

import { fireEvent, render, screen, within } from '@testing-library/react';

import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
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

const mockCompareStarterScene = jest.fn();

jest.mock('./utils/scene', () => ({
  compareStarterScene: (...args: any[]) => mockCompareStarterScene(...args),
  readStarterScene: () => ({ position: { x: 0, y: 0 }, signature: 'job' }),
}));

import FirstProjectGuide from '.';
import { BM2_SPACE_BADGE } from './manifest';
import { closeFirstProjectGuide, openFirstProjectGuide } from './openFirstProjectGuide';
import { useFirstProjectGuideStore } from './store';

const copy = {
  acknowledgment: 'Fake acknowledgment',
  description: 'Fake description',
  focusSteps: ['Fake focus step one', 'Fake focus step two'],
  inspect: 'Fake inspection sentence',
  material: 'Fake stock, 3 mm',
  name: 'Fake badge',
  readyCheck: 'Fake ready check',
  safety: ['Fake reviewed safety sentence'],
};
// a raster pack like the beamo II one, approved for this test only
const pack: StarterPack = {
  approvedReview: 'fixture-review-1',
  artwork: {
    kind: 'bm2-example-raster',
    picture: { height: 492, path: 'fixtures/fake-badge.png', sha256: 'abc', width: 492 },
    sizeUnits: 492.25606,
    source: { path: 'fixtures/source.bvg', sha256: 'def' },
  },
  asset: { path: 'fixtures/fake-badge.bvg', sha256: 'abc' },
  copy: { en: copy },
  id: 'fake-badge',
  layers: ['engraving'],
  model: 'fbm2',
  recipe: { airAssist: 100, dpi: 'medium', module: 15, passes: 1, power: 10, shading: true, speed: 300 },
  revision: 1,
  stock: { height: 80, thickness: 3, width: 80 },
};
const machine = { model: 'fbm2' as const, name: 'Lab A', serial: 'FAKE000001', uuid: 'fake-uuid-a' };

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
const heading = (name: string) => screen.getByRole('heading', { name });
/** a new Camera Preview photo, taken after focusing */
const takePhoto = () =>
  act(() =>
    useCameraPreviewStore.setState({ previewPhotoTime: { first: Date.now() + 1000, last: Date.now() + 1000 } }),
  );

describe('FirstProjectGuide', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
    mockGetApprovedPack.mockReturnValue(null);
    mockGetPilotModels.mockReturnValue([]);
    mockIsPristineDocument.mockReturnValue(true);
    mockIsStarterDocument.mockReturnValue(true);
    mockLoadStarter.mockResolvedValue({ name: 'Fake leaf', scene: null });
    mockCompareStarterScene.mockReturnValue('same');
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
    test('reads all seven pages without a machine and goes back to the checklist', () => {
      const onBackToChecklist = jest.fn();

      renderGuide();
      act(() => openFirstProjectGuide({ onBackToChecklist }));

      expect(screen.getByRole('region', { name: 'Read the first project guide' })).toMatchSnapshot();
      expect(screen.getByText('Example machine: beamo II')).toBeInTheDocument();
      expect(heading('Step 1 of 7 · Meet your first engraving')).toHaveFocus();
      // the actual example picture, named by its caption, at its printed size
      expect(screen.getByRole('figure', { name: /beamo II in space/ })).toBeInTheDocument();
      expect(screen.getByText('49.2 mm square')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Follow this beamo II example from artwork to finished piece. You can read every step without a machine.',
        ),
      ).toBeInTheDocument();
      // the sentence the app already ships; no reviewed stock, no checkbox when reading
      expect(screen.getByText('Never leave the machine running unattended.')).toBeInTheDocument();
      expect(screen.queryByText(/basswood/)).toBeNull();
      expect(screen.queryByRole('checkbox')).toBeNull();
      expect(mockRegister).not.toHaveBeenCalled();

      click('Safety Consideration');
      // beamo II's own article
      expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/articles/13258320038415');

      click('Next');
      expect(heading('Step 2 of 7 · Open the example')).toHaveFocus();
      expect(screen.getByRole('figure', { name: '1 engraving layer · 49.2 mm square' })).toBeInTheDocument();
      // no load and no tested settings before approval
      expect(screen.queryByRole('button', { name: 'Open the example image' })).toBeNull();
      expect(screen.queryByText(/% power/)).toBeNull();

      click('Next');
      expect(heading('Step 3 of 7 · Focus on the material')).toHaveFocus();
      // the restored beamo II film and its directions (FocusDemo)
      expect(document.querySelector('video source[src="video/bm2-focus.webm"]')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Manually move the laser head above the material, then lower the focus probe to trigger autofocus.',
        ),
      ).toBeInTheDocument();
      click('Focusing the Laser');
      expect(mockOpen).toHaveBeenLastCalledWith('https://support.flux3dp.com/hc/en-us/articles/13276952000783');

      click('Next');
      expect(heading('Step 4 of 7 · Place the image')).toHaveFocus();
      expect(
        screen.getByRole('figure', {
          name: 'The centered design fits on the blank. A design crossing an edge will be clipped.',
        }),
      ).toBeInTheDocument();
      expect(screen.getByText(/Choose Camera Preview in the left toolbar/)).toBeInTheDocument();
      expect(screen.getByText(/Choose End Preview\. Drag the picture/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Show the Camera Preview button' })).toBeNull();

      click('Next');
      expect(heading('Step 5 of 7 · Check before starting')).toHaveFocus();
      // where the job is prepared, and where the laser is started
      expect(screen.getByRole('figure', { name: /In the top bar, Go prepares the job/ })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Show the Go button/ })).toBeNull();

      click('Next');
      expect(heading('Step 6 of 7 · Stay with the machine')).toHaveFocus();
      expect(screen.getByRole('figure', { name: /Use Pause to pause or Stop job to end the job/ })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'This example finished in the Dashboard' })).toBeNull();

      click('Next');
      expect(heading('Step 7 of 7 · Check your piece')).toHaveFocus();
      expect(screen.getByText(/Blank or faint\?/)).toBeInTheDocument();
      expect(
        screen.getByText('You’ve reached the end of the guide. Return to the checklist whenever you’re ready.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'I made this piece' })).toBeNull();

      click('Back');
      expect(heading('Step 6 of 7 · Stay with the machine')).toHaveFocus();
      click('Next');

      click('Back to checklist');
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
      expect(onBackToChecklist).toHaveBeenCalledTimes(1);
      expect(mockLoadStarter).not.toHaveBeenCalled();
    });

    test('for another model the beamo II picture is an illustration, with that model’s directions', () => {
      renderGuide();
      act(() => openFirstProjectGuide({ machine: { ...machine, model: 'fbb2', name: 'Shop B' } }));

      expect(screen.getByText('Shop B · Beambox II')).toBeInTheDocument();
      expect(
        screen.getByText(/The pictured example is for beamo II\. Follow the focus instructions for Beambox II/),
      ).toBeInTheDocument();

      click('Next');
      click('Next');
      expect(screen.queryByText(/lower the focus probe/)).toBeNull();
      expect(screen.getByText(/Follow the focus instructions for the head fitted to your machine/)).toBeInTheDocument();

      click('Next');
      expect(screen.getByText(/Use your machine’s camera or positioning instructions/)).toBeInTheDocument();
    });

    test('uses the checklist line for the machine, and labels an unknown model as reading the beamo II example', () => {
      renderGuide();
      act(() => openFirstProjectGuide({ machine, machineLabel: 'Lab A · beamo II · 192.168.1.23' }));
      expect(screen.getByText('Lab A · beamo II · 192.168.1.23')).toBeInTheDocument();

      act(() => openFirstProjectGuide({ machine: { ...machine, model: 'fzz9' as any, name: 'Mystery' } }));
      expect(screen.getByText('Mystery')).toBeInTheDocument();
      expect(screen.getByText('Example machine: beamo II')).toBeInTheDocument();
      expect(screen.queryByText(/The pictured example is for beamo II/)).toBeNull();
    });

    test('reading a machine that could make the example says how to unlock it', () => {
      mockGetApprovedPack.mockImplementation((model) => (model === 'fbm2' ? pack : null));
      renderGuide();
      act(() => openFirstProjectGuide({ intent: 'read', machine }));

      expect(
        screen.getByText('Select and connect Lab A in the editor to engrave the example. You can read the guide now.'),
      ).toBeInTheDocument();
      expect(mockRegister).not.toHaveBeenCalled();
    });

    test('without a checklist to return to, the last button closes, and FLUX 101 is a separate choice', () => {
      const { container } = renderGuide();

      act(() => openFirstProjectGuide());
      Array.from({ length: 6 }).forEach(() => click('Next'));

      click('Open FLUX 101');
      expect(mockShowFlux101).toHaveBeenCalledTimes(1);
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);

      act(() => openFirstProjectGuide());
      Array.from({ length: 6 }).forEach(() => click('Next'));
      fireEvent.click(within(container.querySelector<HTMLElement>('.footer')!).getByRole('button', { name: 'Close' }));
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
    });

    test('Escape inside the rail ends the guide and reaches no editor shortcut', () => {
      const onWindowKeyDown = jest.fn();

      window.addEventListener('keydown', onWindowKeyDown);
      renderGuide();
      act(() => openFirstProjectGuide());

      fireEvent.keyDown(heading('Step 1 of 7 · Meet your first engraving'), { key: 'Escape' });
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

      click('Resume guide · Step 2 of 7 · Open the example');
      expect(heading('Step 2 of 7 · Open the example')).toHaveFocus();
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
      mockGetSelectedDevice.mockReturnValue(machine);
      useScreenStore.setState({ isMobile: true });
      renderGuide(machine);
      act(() => openFirstProjectGuide({ intent: 'make', machine, onComplete: jest.fn() }));

      expect(screen.getByText('Read the first project guide')).toBeInTheDocument();
      expect(
        screen.getByText('You can read here. To engrave the example, open the checklist on a computer or tablet.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('region')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Collapse guide' })).toBeNull();

      click('Close');
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
    });
  });

  describe('physical edition', () => {
    beforeEach(() => {
      mockGetApprovedPack.mockReturnValue(pack);
      mockGetPilotModels.mockReturnValue(['fbm2']);
      mockLoadStarter.mockResolvedValue({ name: 'Fake badge', scene: { position: { x: 0, y: 0 }, signature: 'job' } });
      // the machine is the top bar's selected, discovered machine when the guide opens
      mockGetSelectedDevice.mockReturnValue(machine);
    });

    const openMake = (options = {}) =>
      act(() => openFirstProjectGuide({ intent: 'make', machine, onComplete: jest.fn(), ...options }));

    /** pages 1–4 the ordinary way, ending on Check before starting */
    const walkToReview = async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: 'Fake acknowledgment' }));
      click('Next');
      await act(async () => click('Open the example image'));
      click('Next');
      fireEvent.click(screen.getByRole('checkbox', { name: 'I’ve focused on the wood' }));
      click('Next');
      takePhoto();
      click('Placement checked');
    };

    test('makes the piece through the ordinary controls and records it once confirmed', async () => {
      const onComplete = jest.fn().mockResolvedValue(undefined);

      renderGuide(machine);
      openMake({ machineLabel: 'Lab A · beamo II · 192.168.1.23', onBackToChecklist: jest.fn(), onComplete });

      expect(screen.getByRole('region', { name: 'Engrave the example' })).toBeInTheDocument();
      expect(screen.getByText('Lab A · beamo II · 192.168.1.23')).toBeInTheDocument();
      expect(screen.getByRole('figure', { name: /Fake badge/ })).toBeInTheDocument();
      expect(screen.getByText('Material: Fake stock, 3 mm')).toBeInTheDocument();
      expect(screen.getByText('Fake reviewed safety sentence')).toBeInTheDocument();
      expect(mockRegister).toHaveBeenCalledWith('first-project-guide', expect.any(Function));

      // 1: Next waits for the acknowledgment, which it names as the reason
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Next' })).toHaveAccessibleDescription('Fake acknowledgment');
      fireEvent.click(screen.getByRole('checkbox', { name: 'Fake acknowledgment' }));
      click('Next');

      // 2: the reviewed settings, then the example on request
      expect(screen.getByText('49.2 mm square · 10% power · 300 mm/s · 1 pass')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
      await act(async () => click('Open the example image'));
      expect(mockLoadStarter).toHaveBeenCalledWith(pack, expect.anything());
      expect(screen.getByText('Fake badge · 1 engraving layer')).toBeInTheDocument();
      click('Next');

      // 3: the film with the pack's own directions; the operator confirms focusing
      expect(document.querySelector('video source[src="video/bm2-focus.webm"]')).toBeInTheDocument();
      expect(screen.getByText('Fake focus step one')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Next' })).toHaveAccessibleDescription('I’ve focused on the wood');
      fireEvent.click(screen.getByRole('checkbox', { name: 'I’ve focused on the wood' }));
      click('Next');

      // 4: focus goes to the ordinary Camera Preview button, which is not pressed
      click('Show the Camera Preview button');
      expect(screen.getByRole('button', { name: 'Camera Preview' })).toHaveFocus();
      expect(mockPreviewClick).not.toHaveBeenCalled();
      click('Resume guide · Step 4 of 7 · Place the image');
      // the placement waits for a photo taken since focusing
      expect(screen.getByRole('button', { name: 'Placement checked' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Placement checked' })).toHaveAccessibleDescription(
        'Take a new photo of this blank before confirming its position.',
      );
      takePhoto();
      click('Placement checked');

      // 5: what will run, the final check, then focus on Go, which is not pressed either
      expect(screen.getByText('Engraving only')).toBeInTheDocument();
      // the machine line in the summary as well as under the title
      expect(screen.getAllByText('Lab A · beamo II · 192.168.1.23')).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Show the Go button' })).toBeDisabled();
      fireEvent.click(screen.getByRole('checkbox', { name: 'Fake ready check' }));
      click('Show the Go button');
      expect(screen.getByRole('button', { name: 'Go' })).toHaveFocus();
      expect(mockGoClick).not.toHaveBeenCalled();

      // 6: the guide asks; it never assumes the job ran
      expect(heading('Step 6 of 7 · Stay with the machine')).toBeInTheDocument();
      expect(
        screen.getByRole('group', { name: 'What does the Dashboard show for this example on Lab A?' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
      expect(onComplete).not.toHaveBeenCalled();
      click('Stopped or unsure');
      expect(screen.getByText(/Review a new attempt only after the machine is safely idle/)).toBeInTheDocument();
      click('I haven’t started');
      expect(heading('Step 5 of 7 · Check before starting')).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Fake ready check' })).not.toBeChecked();
      fireEvent.click(screen.getByRole('checkbox', { name: 'Fake ready check' }));
      click('Show the Go button');
      click('This example finished in the Dashboard');

      // 7: compare, then confirm
      expect(screen.getByText('Fake inspection sentence')).toBeInTheDocument();
      click('The result looks different');
      expect(screen.getByText(/Blank or faint\?/)).toBeInTheDocument();
      await act(async () => click('I made this piece'));
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(heading('Your piece is ready')).toBeInTheDocument();
      expect(screen.getByText('Test engraving marked done for Lab A.')).toBeInTheDocument();
      // back to the checklist is the main way on; the course is a choice
      expect(screen.getByRole('button', { name: 'Back to checklist' })).toHaveClass('ant-btn-primary');

      click('Open FLUX 101');
      expect(mockShowFlux101).toHaveBeenCalledTimes(1);
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
    });

    test('with the beamo II pack approved (fixture), it shows that pack’s reviewed stock, recipe and checks', async () => {
      const approved = { ...BM2_SPACE_BADGE, approvedReview: 'fixture-review-for-tests' };

      mockGetApprovedPack.mockReturnValue(approved);
      mockLoadStarter.mockResolvedValue({
        name: 'beamo II in space',
        scene: { position: { x: 0, y: 0 }, signature: 'j' },
      });
      renderGuide(machine);
      openMake();

      expect(screen.getByRole('figure', { name: /beamo II in space/ })).toBeInTheDocument();
      expect(screen.getByText('Material: Uncoated, laser-suitable solid basswood, 80 × 80 × 3 mm')).toBeInTheDocument();
      fireEvent.click(
        screen.getByRole('checkbox', {
          name: 'I have the specified wood and laser head, and I can stay with this job.',
        }),
      );
      click('Next');
      expect(screen.getByText('49.2 mm square · 10% power · 300 mm/s · 1 pass')).toBeInTheDocument();
      await act(async () => click('Open the example image'));
      expect(mockLoadStarter).toHaveBeenCalledWith(approved, expect.anything());
      expect(screen.getByText('beamo II in space · 1 engraving layer')).toBeInTheDocument();
      click('Next');
      expect(screen.getByText('With the machine idle, lay the blank flat on the bed.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('checkbox', { name: 'I’ve focused on the wood' }));
      click('Next');
      takePhoto();
      click('Placement checked');
      expect(
        screen.getByRole('checkbox', {
          name: 'The image fits on the wood, the bed is clear, the exhaust is working and the lid is closed. I’ll stay with the machine.',
        }),
      ).toBeInTheDocument();
    });

    test('a Go button that cannot take the hand-off keeps the page and says why', async () => {
      renderGuide(machine);
      openMake();
      await walkToReview();
      fireEvent.click(screen.getByRole('checkbox', { name: 'Fake ready check' }));

      // a job is being prepared
      screen.getByRole('button', { name: 'Go' }).setAttribute('aria-busy', 'true');
      click('Show the Go button');
      expect(heading('Step 5 of 7 · Check before starting')).toBeInTheDocument();
      expect(
        screen.getByText('Return to the editor and check the machine selection and the message on the control.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Go' })).not.toHaveFocus();
    });

    test('I moved the wood goes back to focusing on it', async () => {
      renderGuide(machine);
      openMake();
      await walkToReview();

      click('I moved the wood');
      expect(heading('Step 3 of 7 · Focus on the material')).toHaveFocus();
      expect(screen.getByRole('checkbox', { name: 'I’ve focused on the wood' })).not.toBeChecked();
    });

    test('asks for a new project instead of loading over existing work', async () => {
      mockIsPristineDocument.mockReturnValue(false);
      renderGuide(machine);
      openMake();
      fireEvent.click(screen.getByRole('checkbox'));
      click('Next');

      await act(async () => click('Open the example image'));
      expect(mockLoadStarter).not.toHaveBeenCalled();
      expect(screen.getByText('Open a new project to load the starter')).toBeInTheDocument();
      expect(screen.getByText('Save your work, then choose File > New and reopen this guide.')).toBeInTheDocument();
    });

    test('pauses while another machine is the editor target', () => {
      renderGuide({ ...machine, serial: 'FAKE000002', uuid: 'fake-uuid-b' });
      openMake();
      fireEvent.click(screen.getByRole('checkbox'));
      click('Next');

      expect(
        screen.getByText('Reconnect Lab A to continue. The guide is paused. Your project is still open.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Open the example image' })).toBeDisabled();
    });

    test('waits for discovery before it pauses, and pauses once discovery no longer lists the machine', async () => {
      renderGuide(machine);
      openMake();
      expect(useFirstProjectGuideStore.getState().isPaused).toBe(false);

      const onDevices = mockRegister.mock.lastCall![1];

      act(() => onDevices([{ ...machine, serial: 'FAKE000002', uuid: 'fake-uuid-b' }]));
      expect(useFirstProjectGuideStore.getState().isPaused).toBe(true);
      act(() => onDevices([machine]));
      expect(useFirstProjectGuideStore.getState().isPaused).toBe(false);
    });

    test('narrowing to a phone turns it into the reading sheet', () => {
      renderGuide(machine);
      openMake();
      act(() => useScreenStore.setState({ isMobile: true }));

      expect(useFirstProjectGuideStore.getState()).toMatchObject({ mode: 'reading', onComplete: null });
      expect(screen.getByText('Read the first project guide')).toBeInTheDocument();
    });

    test('shows a failed save with Retry and withholds "marked done"', async () => {
      const onComplete = jest.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(undefined);

      jest.spyOn(console, 'error').mockImplementation(() => {});
      renderGuide(machine);
      openMake({ onComplete });
      await walkToReview();
      fireEvent.click(screen.getByRole('checkbox', { name: 'Fake ready check' }));
      click('Show the Go button');
      click('This example finished in the Dashboard');

      await act(async () => click('I made this piece'));
      expect(heading('Your piece is ready')).toBeInTheDocument();
      expect(screen.getByText('Progress could not be saved on this device.')).toBeInTheDocument();
      expect(screen.queryByText('Test engraving marked done for Lab A.')).toBeNull();

      await act(async () => click('Retry'));
      expect(screen.getByText('Test engraving marked done for Lab A.')).toBeInTheDocument();
    });
  });
});
