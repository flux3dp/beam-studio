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
const mockIsPristineDocument = jest.fn();
const mockIsStarterDocument = jest.fn();
const mockLoadStarter = jest.fn();
const mockGetSelectedDevice = jest.fn();
const mockPopConfetti = jest.fn();
const mockRainConfetti = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));

jest.mock('@core/app/components/dialogs/Flux101', () => ({
  showFlux101: (...args: any[]) => mockShowFlux101(...args),
}));

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: { register: (...args: any[]) => mockRegister(...args) },
}));

jest.mock('@core/helpers/confetti', () => ({
  popConfetti: (...args: any[]) => mockPopConfetti(...args),
  rainConfetti: () => mockRainConfetti(),
}));

jest.mock('@core/implementations/browser', () => ({
  open: (...args: any[]) => mockOpen(...args),
}));

jest.mock('./utils/packs', () => ({
  ...jest.requireActual('./utils/packs'),
  getApprovedPack: (...args: any[]) => mockGetApprovedPack(...args),
}));

jest.mock('./utils/document', () => ({
  getDocumentName: () => 'Fake badge',
  isPristineDocument: () => mockIsPristineDocument(),
  isStarterDocument: (...args: any[]) => mockIsStarterDocument(...args),
}));

jest.mock('./utils/loadStarter', () => ({
  loadStarter: (...args: any[]) => mockLoadStarter(...args),
}));

const mockCompareStarterScene = jest.fn();
const mockVerifyStarterScene = jest.fn();

jest.mock('./utils/scene', () => ({
  compareStarterScene: (...args: any[]) => mockCompareStarterScene(...args),
  readStarterScene: () => ({ position: { x: 0, y: 0 }, signature: 'job' }),
  verifyStarterScene: (...args: any[]) => mockVerifyStarterScene(...args),
}));

import FirstProjectGuide from '.';
import { BM2_SPACE_BADGE } from './manifest';
import { closeFirstProjectGuide, openFirstProjectGuide } from './openFirstProjectGuide';
import { useFirstProjectGuideStore } from './store';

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
  copy: {
    en: {
      focusSteps: ['Fake focus step one', 'Fake focus step two'],
      inspect: 'Fake inspection sentence',
      name: 'Fake badge',
    },
  },
  id: 'fake-badge',
  layers: ['engraving'],
  model: 'fbm2',
  recipe: { airAssist: 100, dpi: 'medium', module: 15, passes: 1, power: 10, shading: true, speed: 300 },
  revision: 1,
};
const machine = { model: 'fbm2' as const, name: 'Lab A', serial: 'FAKE000001', uuid: 'fake-uuid-a' };
const scene = { position: { x: 0, y: 0 }, signature: 'job' };

/** a laid-out control: jsdom gives every element an empty box, the spotlight needs a real one */
const placed = (element: HTMLElement | null) => {
  if (element) {
    element.getBoundingClientRect = () =>
      ({ bottom: 40, height: 32, left: 8, right: 40, top: 8, width: 32 }) as DOMRect;
  }
};

const mockPreviewClick = jest.fn();
const mockGoClick = jest.fn();

const renderGuide = (selectedDevice: null | typeof machine = null) => {
  const view = render(
    <CanvasContext value={{ selectedDevice } as any}>
      <div id="workarea-container" />
      <button id="left-Preview" onClick={mockPreviewClick} type="button">
        Camera Preview
      </button>
      <button id="topbar-go" onClick={mockGoClick} type="button">
        Go
      </button>
      <FirstProjectGuide />
    </CanvasContext>,
  );

  placed(document.getElementById('left-Preview'));
  placed(document.getElementById('topbar-go'));

  return view;
};

const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
const heading = (name: string) => screen.getByRole('heading', { name });
const spotlight = () => document.querySelector<HTMLElement>('[data-testid="control-spotlight"]');
/** a new Camera Preview photo, taken after focusing */
const takePhoto = () =>
  act(() =>
    useCameraPreviewStore.setState({ previewPhotoTime: { first: Date.now() + 1000, last: Date.now() + 1000 } }),
  );
/** let the spotlight find its control (it looks every 300 ms) */
const settle = () => act(() => jest.advanceTimersByTime(400));

describe('FirstProjectGuide', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
    mockGetApprovedPack.mockReturnValue(null);
    mockIsPristineDocument.mockReturnValue(true);
    mockIsStarterDocument.mockReturnValue(true);
    mockLoadStarter.mockResolvedValue({ name: 'Fake badge', scene });
    mockCompareStarterScene.mockReturnValue('same');
    mockVerifyStarterScene.mockResolvedValue(null);
    mockRegister.mockReturnValue(jest.fn());
    mockGetSelectedDevice.mockReturnValue(null);
  });

  afterEach(() => jest.restoreAllMocks());

  test('renders nothing until it is opened', () => {
    const { container } = renderGuide();

    expect(container.querySelector('section')).toBeNull();
    expect(screen.queryByText('Guide to your first piece')).toBeNull();
  });

  describe('reading edition', () => {
    test('reads all seven pages without a machine and goes back to the checklist', () => {
      const onBackToChecklist = jest.fn();

      renderGuide();
      act(() => openFirstProjectGuide({ onBackToChecklist }));

      expect(screen.getByRole('region', { name: 'Guide to your first piece' })).toMatchSnapshot();
      expect(screen.getByText('Example machine: beamo II')).toBeInTheDocument();
      expect(heading('Step 1 of 7 · Your first piece')).toHaveFocus();
      // the picture, named by the project only: no description of what it shows
      expect(screen.getByRole('figure', { name: 'beamo II in space' })).toBeInTheDocument();
      expect(screen.getByText('Follow the beamo II example from image to finished piece.')).toBeInTheDocument();
      // the plank from the accessory box, with its Unboxing Guide; the one safety sentence; nothing to tick
      expect(screen.getByText('Wood plank from the accessory box')).toBeInTheDocument();
      click('Unboxing Guide');
      expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/articles/14128368849935');
      expect(screen.getByText('Never leave the machine running unattended.')).toBeInTheDocument();
      expect(screen.queryByText(/basswood|80 × 80/)).toBeNull();
      expect(screen.queryByRole('checkbox')).toBeNull();
      expect(mockRegister).not.toHaveBeenCalled();

      click('Next');
      expect(heading('Step 2 of 7 · Open the example')).toHaveFocus();
      expect(screen.getByRole('figure', { name: '1 engraving layer · About 5 × 5 cm' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Open the example image' })).toBeNull();

      click('Next');
      expect(heading('Step 3 of 7 · Focus')).toHaveFocus();
      expect(document.querySelector('video source[src="video/bm2-focus.webm"]')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Manually move the laser head above the material, then lower the focus probe to trigger autofocus.',
        ),
      ).toBeInTheDocument();

      click('Next');
      expect(heading('Step 4 of 7 · Place the image')).toHaveFocus();
      expect(screen.getByRole('figure', { name: 'Keep the whole image on the wood.' })).toBeInTheDocument();
      expect(screen.getByText(/Choose Camera Preview in the left toolbar/)).toBeInTheDocument();
      // reading points at nothing in the editor
      expect(spotlight()).toBeNull();

      click('Next');
      expect(heading('Step 5 of 7 · Start the job')).toHaveFocus();
      expect(
        screen.getByRole('figure', { name: 'Choose Go in the top bar, then Start Job in the Dashboard.' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Close the lid and stay nearby while it engraves.')).toBeInTheDocument();

      click('Next');
      expect(heading('Step 6 of 7 · While it engraves')).toHaveFocus();
      expect(
        screen.getByRole('figure', { name: /Stay nearby until the Dashboard shows the job has finished/ }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'The job has finished' })).toBeNull();

      click('Next');
      expect(heading('Step 7 of 7 · Check your piece')).toHaveFocus();
      expect(screen.getByText(/Engraving too faint or missing\?/)).toBeInTheDocument();
      expect(
        screen.getByText('You’ve reached the end of the guide. Return to the checklist whenever you’re ready.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'I made this piece' })).toBeNull();

      click('Back');
      expect(heading('Step 6 of 7 · While it engraves')).toHaveFocus();
      click('Next');

      click('Back to checklist');
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
      expect(onBackToChecklist).toHaveBeenCalledTimes(1);
      expect(mockLoadStarter).not.toHaveBeenCalled();
    });

    test('for another model the beamo II picture is an illustration, with that model’s directions', () => {
      renderGuide();
      act(() => openFirstProjectGuide({ machine: { ...machine, model: 'fbb2', name: 'Shop B' } }));

      // the name once, no model or address line
      expect(screen.getByText('Shop B')).toBeInTheDocument();
      expect(
        screen.getByText(/The pictured example is for beamo II\. Follow the focus instructions for Beambox II/),
      ).toBeInTheDocument();
      // beamo II's plank is not this machine's
      expect(screen.queryByText('Wood plank from the accessory box')).toBeNull();

      click('Next');
      click('Next');
      expect(screen.queryByText(/lower the focus probe/)).toBeNull();
      expect(screen.getByText(/Follow the focus instructions for the head fitted to your machine/)).toBeInTheDocument();

      click('Next');
      expect(screen.getByText(/Use your machine’s camera or positioning instructions/)).toBeInTheDocument();
    });

    test('labels an unknown model as reading the beamo II example', () => {
      renderGuide();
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

      fireEvent.keyDown(heading('Step 1 of 7 · Your first piece'), { key: 'Escape' });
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

    test('sits at the right edge of the canvas, below its preview bar and above its zoom controls', () => {
      const { innerWidth } = window;

      window.innerWidth = 1600;

      renderGuide();
      document.getElementById('workarea-container')!.getBoundingClientRect = () =>
        ({ bottom: 900, height: 800, left: 300, right: 1300, top: 100, width: 1000 }) as DOMRect;
      act(() => openFirstProjectGuide());

      const rail = screen.getByRole('region', { name: 'Guide to your first piece' });

      // 300 px of right panel plus 16 px; 88 px under the canvas top; 800 − 88 − 72 tall at most
      expect(rail.style.getPropertyValue('--rail-right')).toBe('316px');
      expect(rail.style.getPropertyValue('--rail-top')).toBe('188px');
      expect(rail.style.getPropertyValue('--rail-max-height')).toBe('640px');
      window.innerWidth = innerWidth;
    });

    test('gives focus back to its opener when it closes', () => {
      renderGuide();

      const opener = screen.getByRole('button', { name: 'Camera Preview' });

      opener.focus();
      act(() => openFirstProjectGuide());
      act(() => opener.blur());

      act(() => closeFirstProjectGuide());
      expect(opener).toHaveFocus();
    });

    test('is a closable reading sheet on phones, even for a supported machine', () => {
      mockGetApprovedPack.mockReturnValue(pack);
      mockGetSelectedDevice.mockReturnValue(machine);
      useScreenStore.setState({ isMobile: true });
      renderGuide(machine);
      act(() => openFirstProjectGuide({ intent: 'make', machine, onComplete: jest.fn() }));

      expect(screen.getByText('Guide to your first piece')).toBeInTheDocument();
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
      jest.useFakeTimers();
      mockGetApprovedPack.mockReturnValue(pack);
      // the machine is the top bar's selected, discovered machine when the guide opens
      mockGetSelectedDevice.mockReturnValue(machine);
    });

    afterEach(() => jest.useRealTimers());

    const openMake = (options = {}) =>
      act(() => openFirstProjectGuide({ intent: 'make', machine, onComplete: jest.fn(), ...options }));

    /** pages 1–4 the ordinary way, ending on Start the job */
    const walkToReview = async () => {
      click('Next');
      await act(async () => click('Open the example image'));
      click('Next');
      click('Focus done');
      takePhoto();
      click('Placement checked');
      settle();
    };

    test('makes the piece through the ordinary controls, then celebrates it', async () => {
      const onComplete = jest.fn().mockResolvedValue(undefined);

      renderGuide(machine);
      openMake({ onBackToChecklist: jest.fn(), onComplete });
      await act(async () => {});

      expect(screen.getByRole('region', { name: 'Engrave the example' })).toBeInTheDocument();
      // the machine's name once
      expect(screen.getByText('Lab A')).toBeInTheDocument();
      expect(mockRegister).toHaveBeenCalledWith('first-project-guide', expect.any(Function));

      // 1: nothing to tick
      expect(screen.getByRole('figure', { name: 'Fake badge' })).toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).toBeNull();
      click('Next');

      // 2: the example on request, its size said plainly
      expect(screen.getByRole('figure', { name: '1 engraving layer · About 5 × 5 cm' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
      await act(async () => click('Open the example image'));
      expect(mockLoadStarter).toHaveBeenCalledWith(pack, expect.anything());
      // one line that it is on the canvas, nothing repeated
      expect(screen.getByRole('status')).toHaveTextContent(/^Placed on the canvas$/);
      click('Next');

      // 3: the film with the pack's own directions; one press says it is focused and moves on
      expect(document.querySelector('video source[src="video/bm2-focus.webm"]')).toBeInTheDocument();
      expect(screen.getByText('Fake focus step one')).toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).toBeNull();
      click('Focus done');

      // 4: Camera Preview is ringed on arrival; using it keeps the rail open on the right
      settle();
      expect(spotlight()).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Camera Preview' }));
      expect(mockPreviewClick).toHaveBeenCalledTimes(1);
      expect(spotlight()).toBeNull();
      expect(screen.getByRole('region', { name: 'Engrave the example' })).toBeInTheDocument();
      // the placement waits for a photo taken since focusing; before it there is nothing to have moved
      expect(screen.queryByRole('button', { name: 'I moved the wood' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Placement checked' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Placement checked' })).toHaveAccessibleDescription(
        'Take a new photo of the wood before checking the placement.',
      );
      takePhoto();
      click('Placement checked');

      // 5: Go is ringed on arrival; using it moves the guide on by itself, and Go still does its own job
      settle();
      expect(spotlight()).toBeInTheDocument();
      expect(screen.getByText('Close the lid and stay nearby while it engraves.')).toBeInTheDocument();
      // a pointer press focuses the button it presses (as Chromium does)
      act(() => screen.getByRole('button', { name: 'Go' }).focus());
      fireEvent.click(screen.getByRole('button', { name: 'Go' }));
      expect(mockGoClick).toHaveBeenCalledTimes(1);
      expect(heading('Step 6 of 7 · While it engraves')).toBeInTheDocument();
      // focus stays with the editor
      expect(screen.getByRole('button', { name: 'Go' })).toHaveFocus();

      // 6: not started after all, then started; "stopped or unsure" shows what to check
      click('Back');
      expect(heading('Step 5 of 7 · Start the job')).toBeInTheDocument();
      click('Next');
      click('Stopped or unsure?');
      expect(screen.getByText(/Once the machine is idle, you can try again/)).toBeInTheDocument();
      expect(onComplete).not.toHaveBeenCalled();
      click('The job has finished');

      // 7: compare, then confirm
      expect(screen.getByText('Fake inspection sentence')).toBeInTheDocument();
      click('The result looks different');
      expect(screen.getByText(/Engraving too faint or missing\?/)).toBeInTheDocument();
      await act(async () => click('I made this piece'));
      expect(onComplete).toHaveBeenCalledTimes(1);

      // the celebration: the picture with the large check, the warm line as its hero, confetti, the way back
      expect(heading('You made your first piece!')).toHaveClass('visually-hidden');
      expect(document.querySelector('.celebration')!.textContent).toContain('You made your first piece!');
      expect(screen.getByTestId('check-medallion')).toHaveClass('land');
      expect(mockPopConfetti).toHaveBeenCalledTimes(1);
      expect(mockRainConfetti).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Saved to the checklist for Lab A.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Back to checklist' })).toHaveClass('ant-btn-primary');

      click('Open FLUX 101');
      expect(mockShowFlux101).toHaveBeenCalledTimes(1);
      expect(useFirstProjectGuideStore.getState().isOpen).toBe(false);
    });

    test('a press on an unavailable Go moves nothing on, and the page says what to check', async () => {
      renderGuide(machine);
      openMake();
      await walkToReview();

      const go = screen.getByRole('button', { name: 'Go' });

      act(() => go.setAttribute('aria-disabled', 'true'));
      settle();
      fireEvent.click(go);
      expect(heading('Step 5 of 7 · Start the job')).toBeInTheDocument();
      expect(spotlight()).toBeInTheDocument();
      expect(
        screen.getByText('Go isn’t available right now. Check the selected machine, or choose Go to see why.'),
      ).toBeInTheDocument();
    });

    test('I moved the wood goes back to focusing on it', async () => {
      renderGuide(machine);
      openMake();
      click('Next');
      await act(async () => click('Open the example image'));
      click('Next');
      click('Focus done');
      takePhoto();

      click('I moved the wood');
      expect(heading('Step 3 of 7 · Focus')).toHaveFocus();
      expect(useFirstProjectGuideStore.getState()).toMatchObject({ isFocused: false, placementSince: null });
    });

    test('a changed example offers to put it back in one tap', async () => {
      renderGuide(machine);
      openMake();
      await walkToReview();

      mockCompareStarterScene.mockReturnValue('job');
      act(() => useFirstProjectGuideStore.getState().checkEdits());
      expect(heading('Step 2 of 7 · Open the example')).toBeInTheDocument();
      expect(screen.getByText('The example on the canvas has changed.')).toBeInTheDocument();

      mockCompareStarterScene.mockReturnValue('same');
      await act(async () => click('Put the example back'));
      expect(mockLoadStarter).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Placed on the canvas')).toBeInTheDocument();
    });

    test('asks for a new project instead of loading over other work', async () => {
      mockIsPristineDocument.mockReturnValue(false);
      renderGuide(machine);
      openMake();
      click('Next');

      await act(async () => click('Open the example image'));
      expect(mockLoadStarter).not.toHaveBeenCalled();
      expect(screen.getByText('The example needs a new project')).toBeInTheDocument();
      expect(screen.getByText('Save your work, then choose File > New and reopen this guide.')).toBeInTheDocument();
    });

    test('takes the example already on the canvas instead of asking for a new project', async () => {
      mockIsPristineDocument.mockReturnValue(false);
      mockVerifyStarterScene.mockResolvedValue(scene);
      renderGuide(machine);
      openMake();
      await act(async () => {});
      click('Next');

      expect(screen.getByText('Placed on the canvas')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
      expect(mockLoadStarter).not.toHaveBeenCalled();
    });

    test('pauses while another machine is the editor target', () => {
      renderGuide({ ...machine, serial: 'FAKE000002', uuid: 'fake-uuid-b' });
      openMake();
      click('Next');

      expect(
        screen.getByText('Reconnect Lab A to continue. The guide is paused. Your project is still open.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Open the example image' })).toBeDisabled();
    });

    test('waits for discovery before it pauses, and pauses once discovery no longer lists the machine', () => {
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
      expect(screen.getByText('Guide to your first piece')).toBeInTheDocument();
    });

    test('with the beamo II pack approved (fixture), it shows that pack’s picture, plank and directions', async () => {
      const approved = { ...BM2_SPACE_BADGE, approvedReview: 'fixture-review-for-tests' };

      mockGetApprovedPack.mockReturnValue(approved);
      mockLoadStarter.mockResolvedValue({ name: 'beamo II in space', scene });
      renderGuide(machine);
      openMake();

      expect(screen.getByRole('figure', { name: 'beamo II in space' })).toBeInTheDocument();
      expect(screen.getByText('Wood plank from the accessory box')).toBeInTheDocument();
      click('Next');
      expect(screen.getByRole('figure', { name: '1 engraving layer · About 5 × 5 cm' })).toBeInTheDocument();
      await act(async () => click('Open the example image'));
      expect(mockLoadStarter).toHaveBeenCalledWith(approved, expect.anything());
      click('Next');
      expect(screen.getByText('With the machine idle, lay the blank flat on the bed.')).toBeInTheDocument();
    });

    test('a failed save keeps the celebration, offers Retry and withholds the saved line', async () => {
      const onComplete = jest.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(undefined);

      jest.spyOn(console, 'error').mockImplementation(() => {});
      renderGuide(machine);
      openMake({ onComplete });
      await walkToReview();
      click('Next');
      click('The job has finished');

      await act(async () => click('I made this piece'));
      expect(heading('You made your first piece!')).toBeInTheDocument();
      expect(screen.getByText('Progress could not be saved on this device.')).toBeInTheDocument();
      expect(screen.queryByText('Saved to the checklist for Lab A.')).toBeNull();

      await act(async () => click('Retry'));
      expect(screen.getByText('Saved to the checklist for Lab A.')).toBeInTheDocument();
    });
  });
});
