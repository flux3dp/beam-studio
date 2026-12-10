const mockBuildRecipe = jest.fn();

jest.mock('./builders/buildRecipe', () => ({
  buildRecipe: (...args: any[]) => mockBuildRecipe(...args),
}));

import { RECIPES } from './recipes';
import type { RecipeBuild } from './types';
import { selectReadyBuild, useCoasterStore, useNameplateStore } from './useRecipeStore';

const buildOf = (widthMm: number): RecipeBuild => ({
  cut: ['M0,0Z'],
  engrave: [],
  font: null,
  heightMm: widthMm,
  widthMm,
});

/** A build that resolves when the test says so */
const deferred = () => {
  let resolve!: (value: unknown) => void;
  const promise = new Promise((r) => {
    resolve = r;
  });

  return { promise, resolve };
};

const flush = () => jest.advanceTimersByTimeAsync(0);

describe('recipe stores', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockBuildRecipe.mockReset();
    mockBuildRecipe.mockImplementation(async (_recipe, values) => ({ build: buildOf(values.sizeMm ?? 1), ok: true }));
    useCoasterStore.getState().close();
  });

  afterEach(() => jest.useRealTimers());

  test('opening builds at once; the build is ready to import', async () => {
    useCoasterStore.getState().open(RECIPES.coaster.getDefaults());

    expect(useCoasterStore.getState().stage).toBe('preview');
    expect(selectReadyBuild(useCoasterStore.getState())).toBeNull();

    await flush();

    expect(mockBuildRecipe).toHaveBeenCalledWith(
      'coaster',
      { font: null, motif: 'leaf', shape: 'circle', sizeMm: 90, text: '' },
      expect.anything(),
    );
    expect(selectReadyBuild(useCoasterStore.getState())).toEqual(buildOf(90));
  });

  test('typing is coalesced into one build after 150 ms of quiet', async () => {
    useCoasterStore.getState().open(RECIPES.coaster.getDefaults());
    await flush();
    mockBuildRecipe.mockClear();

    useCoasterStore.getState().update({ size: '8' });
    useCoasterStore.getState().update({ size: '80' });
    await jest.advanceTimersByTimeAsync(100);
    useCoasterStore.getState().update({ size: '85' });
    await jest.advanceTimersByTimeAsync(100);

    expect(mockBuildRecipe).not.toHaveBeenCalled();
    // pending: the previous build may not be imported
    expect(selectReadyBuild(useCoasterStore.getState())).toBeNull();

    await jest.advanceTimersByTimeAsync(150);

    expect(mockBuildRecipe).toHaveBeenCalledTimes(1);
    expect(mockBuildRecipe.mock.calls[0][1]).toMatchObject({ sizeMm: 85 });
    expect(selectReadyBuild(useCoasterStore.getState())).toEqual(buildOf(85));
  });

  test('invalid input keeps the typed value, reports it and keeps the last build as a previous preview', async () => {
    useCoasterStore.getState().open(RECIPES.coaster.getDefaults());
    await flush();
    mockBuildRecipe.mockClear();

    useCoasterStore.getState().update({ size: '' });
    await jest.advanceTimersByTimeAsync(500);

    const state = useCoasterStore.getState();

    expect(state.form.size).toBe('');
    expect(state.issues).toEqual({ size: { code: 'range', max: 150, min: 40 } });
    expect(state.stage).toBeNull();
    expect(state.result?.build).toEqual(buildOf(90));
    expect(state.result?.revision).not.toBe(state.revision);
    expect(selectReadyBuild(state)).toBeNull();
    expect(mockBuildRecipe).not.toHaveBeenCalled();
  });

  test('only the newest build can publish', async () => {
    const slow = deferred();

    mockBuildRecipe.mockImplementationOnce(() => slow.promise);
    useCoasterStore.getState().open(RECIPES.coaster.getDefaults());
    useCoasterStore.getState().update({ size: '100' });
    await jest.advanceTimersByTimeAsync(200);

    expect(selectReadyBuild(useCoasterStore.getState())).toEqual(buildOf(100));

    // the first build finishes last
    slow.resolve({ build: buildOf(90), ok: true });
    await flush();

    expect(selectReadyBuild(useCoasterStore.getState())).toEqual(buildOf(100));
  });

  test('a build still running when the dialog closes cannot publish', async () => {
    const slow = deferred();

    mockBuildRecipe.mockImplementationOnce(() => slow.promise);
    useCoasterStore.getState().open(RECIPES.coaster.getDefaults());
    useCoasterStore.getState().close();
    slow.resolve({ build: buildOf(90), ok: true });
    await flush();

    expect(useCoasterStore.getState().result).toBeNull();
  });

  test('build problems land on their fields; an unexpected failure offers Retry', async () => {
    mockBuildRecipe.mockResolvedValueOnce({ issues: { font: { code: 'font_unavailable' } }, ok: false });
    useCoasterStore.getState().open({ ...RECIPES.coaster.getDefaults(), text: 'Tea' });
    await flush();

    expect(useCoasterStore.getState().issues).toEqual({ font: { code: 'font_unavailable' } });

    mockBuildRecipe.mockRejectedValueOnce(new Error('broken'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    useCoasterStore.getState().retry();
    await flush();

    expect(useCoasterStore.getState().buildFailed).toBe(true);

    useCoasterStore.getState().retry();
    await flush();

    expect(useCoasterStore.getState().buildFailed).toBe(false);
    expect(selectReadyBuild(useCoasterStore.getState())).not.toBeNull();
  });

  test('says when it is waiting for a font', async () => {
    const font = deferred();

    mockBuildRecipe.mockImplementationOnce(async (_recipe, _values, { onLoadingFont }) => {
      onLoadingFont();
      await font.promise;

      return { build: buildOf(90), ok: true };
    });
    useCoasterStore.getState().open({ ...RECIPES.coaster.getDefaults(), text: 'Tea' });
    await flush();

    expect(useCoasterStore.getState().stage).toBe('font');

    font.resolve(null);
    await flush();

    expect(useCoasterStore.getState().stage).toBeNull();
  });

  test('reset goes back to the factory defaults and remembers where the session started', async () => {
    const opened = { ...RECIPES.coaster.getDefaults(), size: '120' };

    useCoasterStore.getState().open(opened);
    useCoasterStore.getState().reset();
    await flush();

    expect(useCoasterStore.getState().form).toEqual(RECIPES.coaster.getDefaults());
    expect(useCoasterStore.getState().openedForm).toEqual(opened);
  });

  test('the two recipes keep separate state', async () => {
    useCoasterStore.getState().open({ ...RECIPES.coaster.getDefaults(), size: '70' });
    useNameplateStore.getState().open(RECIPES.nameplate.getDefaults());
    await flush();

    expect(useCoasterStore.getState().form.size).toBe('70');
    expect(useNameplateStore.getState().form.text).toBe('Studio');
  });
});
