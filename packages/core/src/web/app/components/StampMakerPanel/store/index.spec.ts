import { useStampMakerPanelStore } from './index';

const read = useStampMakerPanelStore.getState;

describe('image stamp options', () => {
  beforeEach(() => read().resetState());

  it('starts with raised readable dark-on-light artwork and no undo for opening', () => {
    expect(read().options).toEqual({
      bevelRadius: 0.35,
      binary: true,
      cutLine: false,
      horizontalFlip: true,
      inverted: true,
      margin: 0,
      paddingInk: false,
      paddingWidth: 0,
      profile: 'linear',
      threshold: 128,
      widening: 0,
    });
    read().undo();
    read().update({ profile: 'linear' });
    expect(read().history).toEqual({ index: 0, operations: [] });
  });

  it('undoes changes as complete immutable settings and drops a stale redo branch', () => {
    const baseline = read().options;

    read().update({ bevelRadius: 0, margin: 1 });

    const flat = read().options;

    read().update({ horizontalFlip: false, widening: -0.1 });
    read().undo();
    expect(read().options).toBe(flat);
    read().undo();
    expect(read().options).toBe(baseline);
    read().redo();
    expect(read().options).toBe(flat);
    read().update({ binary: false });
    read().redo();
    expect(read().options).toEqual({ ...flat, binary: false });
    expect(read().history.operations).toHaveLength(2);
  });

  it('restores the source threshold as one undoable change and releases it on close', () => {
    read().resetState(99);
    read().update({ bevelRadius: 0.72, inverted: false, profile: 'steep', threshold: 125 });

    const custom = read().options;

    read().restore();
    expect(read().options).toEqual(read().initial);
    expect(read().options.threshold).toBe(99);
    read().undo();
    expect(read().options).toBe(custom);
    read().resetState();
    expect(read().options.threshold).toBe(128);
    expect(read().history.index).toBe(0);
  });
});
