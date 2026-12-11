import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';

import type { StarterPack } from './types';

const mockGetApprovedPack = jest.fn();
const mockIsPristineDocument = jest.fn();
const mockIsStarterDocument = jest.fn();
const mockLoadStarter = jest.fn();
const mockCompareStarterScene = jest.fn();
const mockReadStarterScene = jest.fn();

jest.mock('./utils/packs', () => ({
  getApprovedPack: (...args: any[]) => mockGetApprovedPack(...args),
}));

jest.mock('./utils/document', () => ({
  isPristineDocument: () => mockIsPristineDocument(),
  isStarterDocument: (...args: any[]) => mockIsStarterDocument(...args),
}));

jest.mock('./utils/loadStarter', () => ({
  loadStarter: (...args: any[]) => mockLoadStarter(...args),
}));

jest.mock('./utils/scene', () => ({
  compareStarterScene: (...args: any[]) => mockCompareStarterScene(...args),
  readStarterScene: (...args: any[]) => mockReadStarterScene(...args),
}));

import { useFirstProjectGuideStore } from './store';
import { StarterTargetChangedError } from './utils/errors';

const copy = {
  acknowledgment: 'ack',
  description: 'desc',
  focusSteps: [],
  material: 'mat',
  name: 'Fake leaf',
  readyCheck: 'ready',
  safety: [],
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
// a raster pack (only its artwork's presence matters to the store)
const rasterPack: StarterPack = { ...pack, artwork: {} as StarterPack['artwork'] };
const scene = { position: { x: 0, y: 0 }, signature: 'job' };
const machine = { model: 'fbm1' as const, name: 'Lab A', serial: 'FAKE000001', uuid: 'fake-uuid-a' };
const store = () => useFirstProjectGuideStore.getState();
const env = { isMobile: false, isTargetLive: true, opener: null };

/** a Camera Preview photo taken now, after the focus confirmation of the attempt */
const takePhoto = (at = Date.now() + 1000) =>
  useCameraPreviewStore.setState({ previewPhotoTime: { first: at, last: at } });

const openPhysical = (options = {}, starterPack = pack) => {
  mockGetApprovedPack.mockReturnValue(starterPack);
  store().open({ intent: 'make', machine, onComplete: jest.fn(), ...options }, env);
};

type PhysicalStep = 'attend' | 'example' | 'focus' | 'inspect' | 'place' | 'review';

/** a physical attempt that reached `step` the ordinary way, with the starter loaded */
const reachPhysical = async (step: PhysicalStep, options = {}, starterPack = pack) => {
  openPhysical(options, starterPack);
  store().setAcknowledged(true);
  store().next();

  if (step === 'example') return;

  await store().openStarter();
  store().next();

  if (step === 'focus') return;

  store().setFocused(true);
  store().next();

  if (step === 'place') return;

  takePhoto();
  store().confirmPlacement();

  if (step === 'review') return;

  store().setReady(true);
  store().startRun(() => true);

  if (step === 'attend') return;

  store().report('finished');
};

describe('useFirstProjectGuideStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetApprovedPack.mockReturnValue(null);
    mockIsPristineDocument.mockReturnValue(true);
    mockIsStarterDocument.mockReturnValue(true);
    mockLoadStarter.mockResolvedValue({ name: 'Fake leaf', scene: null });
    mockCompareStarterScene.mockReturnValue('same');
    mockReadStarterScene.mockReturnValue(scene);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('opening', () => {
    test('without a machine it reads, and asks for no pack', () => {
      store().open({}, env);

      expect(store()).toMatchObject({ isOpen: true, machine: null, mode: 'reading', step: 'project' });
      expect(mockGetApprovedPack).not.toHaveBeenCalled();
    });

    test('a machine without an approved pack reads', () => {
      store().open({ intent: 'make', machine: { ...machine, model: 'fbb2' }, onComplete: jest.fn() }, env);

      expect(mockGetApprovedPack).toHaveBeenCalledWith('fbb2');
      expect(store()).toMatchObject({ mode: 'reading', pack: null });
    });

    test('a make request for a machine with an approved pack gets the physical edition, but never on a phone', () => {
      openPhysical({ machineLabel: 'Lab A · beamo · 192.168.1.23' });
      expect(store()).toMatchObject({ machineLabel: 'Lab A · beamo · 192.168.1.23', mode: 'physical', pack });
      expect(store().onComplete).toEqual(expect.any(Function));

      store().open({ intent: 'make', machine, onComplete: jest.fn() }, { ...env, isMobile: true });
      expect(store()).toMatchObject({ mode: 'reading', onComplete: null, pack: null });
    });

    test('reading the same machine stays reading: no pack and no completion, even when one is passed', () => {
      mockGetApprovedPack.mockReturnValue(pack);
      store().open({ intent: 'read', machine, onComplete: jest.fn() }, env);

      expect(store()).toMatchObject({ mode: 'reading', onComplete: null, pack: null });
      expect(mockGetApprovedPack).not.toHaveBeenCalled();
    });

    test('making falls back to reading without a live target or a completion to report to', () => {
      mockGetApprovedPack.mockReturnValue(pack);

      store().open({ intent: 'make', machine, onComplete: jest.fn() }, { ...env, isTargetLive: false });
      expect(store()).toMatchObject({ mode: 'reading', onComplete: null, pack: null });

      store().open({ intent: 'make', machine }, env);
      expect(store()).toMatchObject({ mode: 'reading', pack: null });
    });

    test('without an intent, a completion asks to make and anything else reads', () => {
      mockGetApprovedPack.mockReturnValue(pack);

      store().open({ machine, onComplete: jest.fn() }, env);
      expect(store().mode).toBe('physical');

      store().open({ machine }, env);
      expect(store().mode).toBe('reading');
    });

    test('opening again starts a fresh attempt', async () => {
      await reachPhysical('review');

      const { attempt } = store();

      openPhysical();
      expect(store()).toMatchObject({
        attempt: attempt + 1,
        isAcknowledged: false,
        isFocused: false,
        isPlaced: false,
        isReady: false,
        placementSince: null,
        starter: 'idle',
        starterName: null,
        step: 'project',
      });
    });
  });

  describe('reading edition', () => {
    test('goes through the seven pages with Next and Back and stores nothing', () => {
      store().open({}, env);

      const visited = [store().step];

      for (let i = 0; i < 7; i += 1) {
        store().next();
        visited.push(store().step);
      }

      // Check your piece is the last page; its button goes back to the checklist
      expect(visited).toEqual(['project', 'example', 'focus', 'place', 'review', 'attend', 'inspect', 'inspect']);
      store().back();
      expect(store().step).toBe('attend');
      store().back();
      expect(store().step).toBe('review');
      expect(mockLoadStarter).not.toHaveBeenCalled();
    });

    test('machine actions do nothing', async () => {
      store().open({}, env);
      await store().openStarter();
      store().next();
      store().next();
      store().setFocused(true);
      store().next();
      takePhoto();
      store().confirmPlacement();
      store().next();
      store().setReady(true);

      const handOff = jest.fn(() => true);

      expect(store().startRun(handOff)).toBe(false);
      expect(handOff).not.toHaveBeenCalled();
      store().next();
      store().report('finished');
      store().report('unstarted');
      expect(store().step).toBe('attend');
      store().next();
      store().markDifferent();
      await store().confirmMade();
      expect(store()).toMatchObject({ isDifferent: false, isFocused: false, isReady: false, step: 'inspect' });
      expect(mockLoadStarter).not.toHaveBeenCalled();
    });
  });

  describe('physical edition', () => {
    test('the first page needs the acknowledgment', () => {
      openPhysical();
      store().next();
      expect(store().step).toBe('project');
      store().setAcknowledged(true);
      store().next();
      expect(store().step).toBe('example');
    });

    test('Open the example moves on only after the starter loaded', async () => {
      await reachPhysical('example');
      store().next();
      expect(store().step).toBe('example');

      await store().openStarter();
      expect(mockLoadStarter).toHaveBeenCalledWith(pack, expect.objectContaining({ signal: expect.any(AbortSignal) }));
      expect(store()).toMatchObject({ starter: 'loaded', starterName: 'Fake leaf' });
      store().next();
      expect(store().step).toBe('focus');
    });

    test('work in the editor is never replaced: a new project is asked for instead', async () => {
      await reachPhysical('example');
      mockIsPristineDocument.mockReturnValue(false);

      await store().openStarter();
      expect(store().starter).toBe('needs-new-project');
      expect(mockLoadStarter).not.toHaveBeenCalled();
    });

    test('the import is allowed only while the attempt, machine and new project still hold', async () => {
      await reachPhysical('example');

      const answers: boolean[] = [];

      mockLoadStarter.mockImplementation(async (_, { canImport }: { canImport: () => boolean }) => {
        answers.push(canImport());
        // a drawing started while loading
        mockIsPristineDocument.mockReturnValue(false);
        answers.push(canImport());
        mockIsPristineDocument.mockReturnValue(true);
        // another machine selected while loading
        store().setTargetLive(false);
        answers.push(canImport());

        return { name: 'Fake leaf', scene: null };
      });
      await store().openStarter();

      expect(answers).toEqual([true, false, false]);
    });

    test('loading can be canceled, fails visibly and can be retried', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      await reachPhysical('example');

      let rejectLoad: (error: unknown) => void = () => {};

      mockLoadStarter.mockImplementation(
        (_, { signal }: { signal: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            rejectLoad = reject;
            signal.addEventListener('abort', () => reject(new DOMException('canceled', 'AbortError')));
          }),
      );

      const loading = store().openStarter();

      expect(store().starter).toBe('loading');
      // a second press while loading does nothing
      await store().openStarter();
      expect(mockLoadStarter).toHaveBeenCalledTimes(1);

      store().cancelStarter();
      await loading;
      expect(store().starter).toBe('idle');

      const failing = store().openStarter();

      rejectLoad(new Error('checksum'));
      await failing;
      expect(store().starter).toBe('failed');

      mockLoadStarter.mockResolvedValue({ name: 'Fake leaf', scene: null });
      await store().openStarter();
      expect(store().starter).toBe('loaded');
    });

    test('a change during loading invalidates the request', async () => {
      await reachPhysical('example');
      mockLoadStarter.mockRejectedValue(new StarterTargetChangedError());

      await store().openStarter();
      expect(store()).toMatchObject({ notice: 'changed', starter: 'idle' });
    });

    test('a load that finishes after the guide closed is dropped', async () => {
      await reachPhysical('example');

      let resolveLoad: (loaded: { name: string; scene: null }) => void = () => {};

      mockLoadStarter.mockImplementation(() => new Promise((resolve) => (resolveLoad = resolve)));

      const loading = store().openStarter();

      store().close();
      resolveLoad({ name: 'Fake leaf', scene: null });
      await loading;
      expect(store()).toMatchObject({ isOpen: false, starterName: null });
      expect(store().starter).not.toBe('loaded');
    });

    test('focusing is confirmed by the operator, and confirming starts a new placement session', async () => {
      await reachPhysical('focus');
      store().next();
      expect(store().step).toBe('focus');

      const before = Date.now();

      store().setFocused(true);
      expect(store().placementSince).toBeGreaterThanOrEqual(before);
      store().setFocused(false);
      expect(store()).toMatchObject({ isFocused: false, placementSince: null });
      store().setFocused(true);
      store().next();
      expect(store().step).toBe('place');
    });

    test('Placement checked needs a photo taken after focusing', async () => {
      await reachPhysical('place');

      // no photo, then a photo of unknown age, then one from before the focus confirmation
      store().confirmPlacement();
      expect(store()).toMatchObject({ notice: 'photo', step: 'place' });
      useCameraPreviewStore.setState({ previewPhotoTime: 'unknown' });
      store().confirmPlacement();
      takePhoto(store().placementSince! - 1);
      store().confirmPlacement();
      expect(store()).toMatchObject({ isPlaced: false, step: 'place' });

      takePhoto();
      store().confirmPlacement();
      expect(store()).toMatchObject({ isPlaced: true, notice: null, step: 'review' });
    });

    test('I moved the wood starts focusing and placement again', async () => {
      await reachPhysical('review');
      store().setReady(true);

      store().moved();
      expect(store()).toMatchObject({
        isFocused: false,
        isPlaced: false,
        isReady: false,
        placementSince: null,
        starter: 'loaded',
        step: 'focus',
      });
    });

    test('Placement checked and the run need the starter document unchanged', async () => {
      await reachPhysical('place');
      takePhoto();
      mockIsStarterDocument.mockReturnValue(false);

      store().confirmPlacement();
      expect(store()).toMatchObject({
        isAcknowledged: true,
        isFocused: false,
        notice: 'changed',
        starter: 'idle',
        starterName: null,
        step: 'example',
      });

      mockIsStarterDocument.mockReturnValue(true);
      await reachPhysical('review');
      store().setReady(true);
      mockIsStarterDocument.mockReturnValue(false);
      expect(store().startRun(() => true)).toBe(false);
      expect(store().step).toBe('example');
    });

    test('the final check gates the hand-off, which only moves on when Go takes focus', async () => {
      await reachPhysical('review');

      const handOff = jest.fn(() => false);

      expect(store().startRun(handOff)).toBe(false);
      expect(handOff).not.toHaveBeenCalled();

      store().setReady(true);
      expect(store().startRun(handOff)).toBe(false);
      expect(store()).toMatchObject({ isReady: true, notice: 'handoff', step: 'review' });

      handOff.mockReturnValue(true);
      expect(store().startRun(handOff)).toBe(true);
      expect(store()).toMatchObject({ notice: null, step: 'attend' });
    });

    test('Stay with the machine asks; only "finished" leads to the inspection', async () => {
      await reachPhysical('attend');
      // after the hand-off, Back is not a way back: the answer is
      store().back();
      store().next();
      expect(store().step).toBe('attend');

      store().report('running');
      expect(store()).toMatchObject({ runReport: 'running', step: 'attend' });

      store().report('unstarted');
      expect(store()).toMatchObject({ isReady: false, runReport: null, step: 'review' });

      store().setReady(true);
      store().startRun(() => true);
      store().report('stopped');
      expect(store()).toMatchObject({ runReport: 'stopped', step: 'attend' });

      store().report('finished');
      expect(store()).toMatchObject({ runReport: null, step: 'inspect' });
    });

    test('Review a new attempt goes back to the first page with every confirmation cleared', async () => {
      await reachPhysical('attend');
      store().report('stopped');

      store().newAttempt();
      expect(store()).toMatchObject({
        isAcknowledged: false,
        isFocused: false,
        isPlaced: false,
        isReady: false,
        runReport: null,
        // the unmodified example stays loaded for the new attempt
        starter: 'loaded',
        step: 'project',
      });
    });

    test('a result that looks different shows the recovery and never records the piece', async () => {
      const onComplete = jest.fn();

      await reachPhysical('inspect', { onComplete });
      store().markDifferent();
      expect(store().isDifferent).toBe(true);

      store().newAttempt();
      expect(store()).toMatchObject({ isDifferent: false, step: 'project' });
      expect(onComplete).not.toHaveBeenCalled();
    });

    test('I made this piece records the test engraving once confirmed', async () => {
      const onComplete = jest.fn().mockResolvedValue(undefined);

      await reachPhysical('inspect', { onComplete });
      expect(onComplete).not.toHaveBeenCalled();

      await store().confirmMade();
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(store()).toMatchObject({ completion: 'saved', step: 'success' });
    });

    test('a failed save shows the success page without "marked done", and Retry saves again', async () => {
      const onComplete = jest.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(undefined);

      jest.spyOn(console, 'error').mockImplementation(() => {});
      await reachPhysical('inspect', { onComplete });

      await store().confirmMade();
      expect(store()).toMatchObject({ completion: 'failed', step: 'success' });

      await store().retryCompletion();
      expect(onComplete).toHaveBeenCalledTimes(2);
      expect(store().completion).toBe('saved');
    });

    test('a changed document removes the completion action', async () => {
      const onComplete = jest.fn();

      await reachPhysical('inspect', { onComplete });
      mockIsStarterDocument.mockReturnValue(false);

      await store().confirmMade();
      expect(onComplete).not.toHaveBeenCalled();
      expect(store()).toMatchObject({ notice: 'changed', step: 'example' });
    });

    test('losing the machine before the run pauses; on return every check is done again', async () => {
      await reachPhysical('review');
      store().setTargetLive(false);
      expect(store().isPaused).toBe(true);
      store().setReady(true);
      expect(store().startRun(() => true)).toBe(false);

      store().setTargetLive(true);
      expect(store()).toMatchObject({
        isAcknowledged: false,
        isFocused: false,
        isPaused: false,
        isPlaced: false,
        isReady: false,
        notice: 'changed',
        starter: 'loaded',
        step: 'project',
      });
    });

    test('losing the machine after the hand-off pauses the answers; its return confirms nothing', async () => {
      const onComplete = jest.fn();

      await reachPhysical('attend', { onComplete });
      store().setTargetLive(false);
      store().report('finished');
      expect(store().step).toBe('attend');

      store().setTargetLive(true);
      expect(store()).toMatchObject({ isPaused: false, notice: null, step: 'attend' });
      store().report('finished');
      store().setTargetLive(false);
      await store().confirmMade();
      expect(onComplete).not.toHaveBeenCalled();
    });

    test('a pause before anything was checked resumes quietly', () => {
      openPhysical();
      store().setTargetLive(false);
      store().setTargetLive(true);

      expect(store()).toMatchObject({ isPaused: false, notice: null, step: 'project' });
    });

    test('the target is not watched in the reading edition', () => {
      store().open({ machine }, env);
      store().setTargetLive(false);

      expect(store().isPaused).toBe(false);
    });
  });

  describe('a raster starter', () => {
    beforeEach(() => mockLoadStarter.mockResolvedValue({ name: 'Fake badge', scene }));

    test('keeps the imported scene and the confirmed position as the attempt’s baselines', async () => {
      mockReadStarterScene.mockReturnValue({ ...scene, position: { x: 40, y: 50 } });
      await reachPhysical('review', {}, rasterPack);

      expect(store()).toMatchObject({ placedAt: { x: 40, y: 50 }, starterScene: scene });
      // compared with the import for the job, and with the confirmed placement for the position
      store().setReady(true);
      store().startRun(() => true);
      expect(mockCompareStarterScene).toHaveBeenCalledWith(rasterPack, scene);
      expect(mockCompareStarterScene).toHaveBeenCalledWith(rasterPack, { ...scene, position: { x: 40, y: 50 } });
    });

    test('moving the picture before the placement check is expected', async () => {
      await reachPhysical('place', {}, rasterPack);
      mockCompareStarterScene.mockReturnValue('position');

      store().checkEdits();
      expect(store().step).toBe('place');
      takePhoto();
      store().confirmPlacement();
      expect(store().step).toBe('review');
    });

    test('moving it after the placement check sends the attempt back to placing it', async () => {
      await reachPhysical('review', {}, rasterPack);
      store().setReady(true);
      // the history's next version: the picture was dragged
      mockCompareStarterScene.mockReturnValue('position');

      store().checkEdits();
      expect(store()).toMatchObject({ isPlaced: false, isReady: false, notice: 'changed', step: 'place' });
      // the starter, focus and first acknowledgment stay
      expect(store()).toMatchObject({ isAcknowledged: true, isFocused: true, starter: 'loaded' });
    });

    test('a hand-off after the picture moved is refused and goes back to placing it', async () => {
      await reachPhysical('review', {}, rasterPack);
      store().setReady(true);
      mockCompareStarterScene.mockImplementation((_pack, baseline) => (baseline === scene ? 'same' : 'position'));

      const handOff = jest.fn(() => true);

      expect(store().startRun(handOff)).toBe(false);
      expect(handOff).not.toHaveBeenCalled();
      expect(store().step).toBe('place');
    });

    test('any other edit to the job sends it back to Open the example', async () => {
      await reachPhysical('attend', {}, rasterPack);
      mockCompareStarterScene.mockReturnValue('job');

      store().checkEdits();
      expect(store()).toMatchObject({
        isAcknowledged: true,
        notice: 'changed',
        starter: 'idle',
        starterScene: null,
        step: 'example',
      });
    });

    test('edits are not checked once the piece is being inspected', async () => {
      await reachPhysical('inspect', {}, rasterPack);
      mockCompareStarterScene.mockReturnValue('position');

      store().checkEdits();
      expect(store().step).toBe('inspect');
    });
  });

  test('narrowing to a phone turns the physical attempt into reading and drops a load in progress', async () => {
    await reachPhysical('example');

    let signal: AbortSignal | undefined;

    mockLoadStarter.mockImplementation(
      (_, options: { signal: AbortSignal }) =>
        new Promise(() => {
          ({ signal } = options);
        }),
    );
    store().openStarter();

    const { attempt } = store();

    store().toReading();
    expect(signal?.aborted).toBe(true);
    expect(store()).toMatchObject({
      attempt: attempt + 1,
      isAcknowledged: false,
      mode: 'reading',
      onComplete: null,
      pack: null,
      starter: 'idle',
      step: 'example',
    });
  });

  test('closing ends the attempt', () => {
    store().open({}, env);

    const { attempt } = store();

    store().close();
    expect(store()).toMatchObject({ attempt: attempt + 1, isOpen: false });
  });
});
