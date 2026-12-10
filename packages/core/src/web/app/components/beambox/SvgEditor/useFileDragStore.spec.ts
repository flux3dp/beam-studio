import {
  clearFileDrag,
  handleFileDragEnter,
  handleFileDragLeave,
  handleFileDragOver,
  useFileDragStore,
} from './useFileDragStore';

const dragEvent = (types: string[], itemCount = 1) =>
  ({ dataTransfer: { items: { length: itemCount }, types } }) as unknown as DragEvent;

describe('useFileDragStore', () => {
  beforeEach(() => {
    clearFileDrag();
  });

  it('shows one file for a single-file drag and many for several', () => {
    handleFileDragEnter(dragEvent(['Files']));
    expect(useFileDragStore.getState().state).toBe('one');

    clearFileDrag();
    handleFileDragEnter(dragEvent(['Files'], 2));
    expect(useFileDragStore.getState().state).toBe('many');
  });

  it('ignores text, URL and canvas-object drags', () => {
    handleFileDragEnter(dragEvent(['text/plain']));
    handleFileDragOver(dragEvent(['text/uri-list']));
    expect(useFileDragStore.getState().state).toBe('none');
  });

  it('stays on while the pointer crosses child elements and clears on the real leave', () => {
    handleFileDragEnter(dragEvent(['Files']));
    // entering a child fires before leaving the parent
    handleFileDragEnter(dragEvent(['Files']));
    handleFileDragLeave(dragEvent(['Files']));
    expect(useFileDragStore.getState().state).toBe('one');

    handleFileDragLeave(dragEvent(['Files']));
    expect(useFileDragStore.getState().state).toBe('none');
  });

  it('does not re-render on repeated dragover with the same state', () => {
    const listener = jest.fn();

    handleFileDragEnter(dragEvent(['Files']));

    const unsubscribe = useFileDragStore.subscribe(listener);

    handleFileDragOver(dragEvent(['Files']));
    handleFileDragOver(dragEvent(['Files']));
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('clears on drop, blur or dragend, and a later leave does not go negative', () => {
    handleFileDragEnter(dragEvent(['Files'], 3));
    clearFileDrag();
    expect(useFileDragStore.getState().state).toBe('none');

    handleFileDragLeave(dragEvent(['Files']));
    handleFileDragEnter(dragEvent(['Files']));
    expect(useFileDragStore.getState().state).toBe('one');
  });
});
