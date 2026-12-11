import type { StarterPack } from './types';

const mockGetApprovedPack = jest.fn();
const mockIsPristineDocument = jest.fn();
const mockIsStarterDocument = jest.fn();
const mockLoadStarter = jest.fn();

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

const mockCompareStarterScene = jest.fn();

jest.mock('./utils/scene', () => ({
  compareStarterScene: (...args: any[]) => mockCompareStarterScene(...args),
}));

import { useFirstProjectGuideStore } from './store';
import { StarterTargetChangedError } from './utils/errors';

const copy = {
  acknowledgment: 'ack',
  description: 'desc',
  focusSteps: [],
  material: 'mat',
  name: 'Fake leaf',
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
const machine = { model: 'fbm1' as const, name: 'Lab A', serial: 'FAKE000001', uuid: 'fake-uuid-a' };
const store = () => useFirstProjectGuideStore.getState();

const openPhysical = (options = {}) => {
  mockGetApprovedPack.mockReturnValue(pack);
  store().open(
    { intent: 'make', machine, onComplete: jest.fn(), ...options },
    { isMobile: false, isTargetLive: true, opener: null },
  );
};

/** physical attempt that reached `step` with the starter loaded */
const reachPhysical = async (step: 'attend' | 'example' | 'focus' | 'inspect' | 'place' | 'review', options = {}) => {
  openPhysical(options);
  store().setAcknowledged(true);
  store().next();

  if (step === 'example') return;

  await store().openStarter();
  store().next();

  if (step === 'focus') return;

  store().next();

  if (step === 'place') return;

  store().confirmPlacement();

  if (step === 'review') return;

  store().startRun();

  if (step === 'attend') return;

  store().reportFinished();
};

describe('useFirstProjectGuideStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetApprovedPack.mockReturnValue(null);
    mockIsPristineDocument.mockReturnValue(true);
    mockIsStarterDocument.mockReturnValue(true);
    mockLoadStarter.mockResolvedValue({ name: 'Fake leaf', scene: null });
  });

  afterEach(() => jest.restoreAllMocks());

  describe('opening', () => {
    test('without a machine it reads, and asks for no pack', () => {
      store().open({}, { isMobile: false, isTargetLive: true, opener: null });

      expect(store()).toMatchObject({ isOpen: true, machine: null, mode: 'reading', step: 'project' });
      expect(mockGetApprovedPack).not.toHaveBeenCalled();
    });

    test('a machine without an approved pack reads', () => {
      store().open(
        { intent: 'make', machine: { ...machine, model: 'fbb2' }, onComplete: jest.fn() },
        { isMobile: false, isTargetLive: true, opener: null },
      );

      expect(mockGetApprovedPack).toHaveBeenCalledWith('fbb2');
      expect(store()).toMatchObject({ mode: 'reading', pack: null });
    });

    test('a make request for a machine with an approved pack gets the physical edition, but never on a phone', () => {
      openPhysical({ machineLabel: 'Lab A · beamo · 192.168.1.23' });
      expect(store()).toMatchObject({ machineLabel: 'Lab A · beamo · 192.168.1.23', mode: 'physical', pack });
      expect(store().onComplete).toEqual(expect.any(Function));

      store().open(
        { intent: 'make', machine, onComplete: jest.fn() },
        { isMobile: true, isTargetLive: true, opener: null },
      );
      expect(store()).toMatchObject({ mode: 'reading', onComplete: null, pack: null });
    });

    test('reading the same machine stays reading: no pack and no completion, even when one is passed', () => {
      mockGetApprovedPack.mockReturnValue(pack);
      store().open(
        { intent: 'read', machine, onComplete: jest.fn() },
        { isMobile: false, isTargetLive: true, opener: null },
      );

      expect(store()).toMatchObject({ mode: 'reading', onComplete: null, pack: null });
      expect(mockGetApprovedPack).not.toHaveBeenCalled();
    });

    test('making falls back to reading without a live target or a completion to report to', () => {
      mockGetApprovedPack.mockReturnValue(pack);

      store().open(
        { intent: 'make', machine, onComplete: jest.fn() },
        { isMobile: false, isTargetLive: false, opener: null },
      );
      expect(store()).toMatchObject({ mode: 'reading', onComplete: null, pack: null });

      store().open({ intent: 'make', machine }, { isMobile: false, isTargetLive: true, opener: null });
      expect(store()).toMatchObject({ mode: 'reading', pack: null });
    });

    test('without an intent, a completion asks to make and anything else reads', () => {
      mockGetApprovedPack.mockReturnValue(pack);

      store().open({ machine, onComplete: jest.fn() }, { isMobile: false, isTargetLive: true, opener: null });
      expect(store().mode).toBe('physical');

      store().open({ machine }, { isMobile: false, isTargetLive: true, opener: null });
      expect(store().mode).toBe('reading');
    });

    test('opening again starts a fresh attempt', async () => {
      await reachPhysical('review');

      const { attempt } = store();

      openPhysical();
      expect(store()).toMatchObject({
        attempt: attempt + 1,
        isAcknowledged: false,
        starter: 'idle',
        starterName: null,
        step: 'project',
      });
    });
  });

  describe('reading edition', () => {
    test('goes through the seven pages with Next and Back and stores nothing', () => {
      store().open({}, { isMobile: false, isTargetLive: true, opener: null });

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
      store().open({}, { isMobile: false, isTargetLive: true, opener: null });
      await store().openStarter();
      store().next();
      store().next();
      store().next();
      store().confirmPlacement();
      store().next();

      expect(store().startRun()).toBe(false);
      store().next();
      store().reportFinished();
      store().notStarted();
      expect(store().step).toBe('attend');
      store().next();
      await store().confirmMade();
      expect(store().step).toBe('inspect');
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

    test('Placement checked and the run need the starter document unchanged', async () => {
      await reachPhysical('place');
      mockIsStarterDocument.mockReturnValue(false);

      store().confirmPlacement();
      expect(store()).toMatchObject({ notice: 'changed', starter: 'idle', starterName: null, step: 'example' });

      mockIsStarterDocument.mockReturnValue(true);
      await reachPhysical('review');
      mockIsStarterDocument.mockReturnValue(false);
      expect(store().startRun()).toBe(false);
      expect(store().step).toBe('example');
    });

    test('the hand-off leads to Stay with the machine, which asks what the Dashboard shows', async () => {
      await reachPhysical('review');

      expect(store().startRun()).toBe(true);
      expect(store().step).toBe('attend');
      // after the hand-off, Back is not a way back: the answer is
      store().back();
      expect(store().step).toBe('attend');

      store().notStarted();
      expect(store().step).toBe('review');

      store().startRun();
      store().reportFinished();
      expect(store().step).toBe('inspect');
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

    test('losing the machine pauses every machine step; on return Prepare is checked again', async () => {
      const onComplete = jest.fn();

      await reachPhysical('inspect', { onComplete });
      store().setTargetLive(false);
      expect(store().isPaused).toBe(true);

      await store().confirmMade();
      expect(onComplete).not.toHaveBeenCalled();

      store().setTargetLive(true);
      expect(store()).toMatchObject({
        isAcknowledged: false,
        isPaused: false,
        notice: 'changed',
        starter: 'loaded',
        step: 'example',
      });
    });

    test('a pause before anything was checked resumes quietly', () => {
      openPhysical();
      store().setTargetLive(false);
      store().setTargetLive(true);

      expect(store()).toMatchObject({ isPaused: false, notice: null, step: 'project' });
    });

    test('the target is not watched in the reading edition', () => {
      store().open({ machine }, { isMobile: false, isTargetLive: true, opener: null });
      store().setTargetLive(false);

      expect(store().isPaused).toBe(false);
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

  test('a raster starter stays the reviewed job when it is moved, and not when the job changes', async () => {
    const rasterPack = { ...pack, artwork: {} as StarterPack['artwork'] };
    const scene = { position: { x: 0, y: 0 }, signature: 'job' };

    mockLoadStarter.mockResolvedValue({ name: 'Fake badge', scene });
    mockGetApprovedPack.mockReturnValue(rasterPack);
    store().open(
      { intent: 'make', machine, onComplete: jest.fn() },
      { isMobile: false, isTargetLive: true, opener: null },
    );
    store().setAcknowledged(true);
    store().next();
    await store().openStarter();
    expect(store().starterScene).toBe(scene);
    store().next();
    store().next();

    mockCompareStarterScene.mockReturnValue('position');
    store().confirmPlacement();
    expect(store().step).toBe('review');
    expect(mockCompareStarterScene).toHaveBeenCalledWith(rasterPack, scene);

    mockCompareStarterScene.mockReturnValue('job');
    expect(store().startRun()).toBe(false);
    expect(store()).toMatchObject({ notice: 'changed', starter: 'idle', starterScene: null, step: 'example' });
  });

  test('closing ends the attempt', () => {
    store().open({}, { isMobile: false, isTargetLive: true, opener: null });

    const { attempt } = store();

    store().close();
    expect(store()).toMatchObject({ attempt: attempt + 1, isOpen: false });
  });
});
