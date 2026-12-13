import {
  cancelDiscardIntent,
  getCaptureEpoch,
  getDocumentGeneration,
  isCapturePaused,
  markDiscardIntent,
  notifyDirtyChange,
  notifyDocumentReplaced,
  pauseCapture,
  subscribeDocumentSignals,
} from './signals';

describe('browser copies document signals', () => {
  const listener = jest.fn();
  let unsubscribe: () => void;

  beforeEach(() => {
    listener.mockReset();
    unsubscribe = subscribeDocumentSignals(listener);
  });

  afterEach(() => unsubscribe());

  it('moves the document generation on with every replacement', () => {
    const before = getDocumentGeneration();

    notifyDocumentReplaced();

    expect(getDocumentGeneration()).toBe(before + 1);
    expect(listener).toHaveBeenCalledWith({ discarded: false, type: 'replaced' });
  });

  it('passes dirty changes on, except while a scene reader holds capture paused', () => {
    notifyDirtyChange(true);
    expect(listener).toHaveBeenLastCalledWith({ dirty: true, type: 'dirty' });

    const epoch = getCaptureEpoch();
    const resume = pauseCapture();

    expect(isCapturePaused()).toBe(true);
    expect(getCaptureEpoch()).toBe(epoch + 1);
    listener.mockClear();
    notifyDirtyChange(true);
    expect(listener).not.toHaveBeenCalled();

    resume();
    resume();
    expect(isCapturePaused()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ type: 'resumed' });
  });

  it('nests pauses', () => {
    const outer = pauseCapture();
    const inner = pauseCapture();

    inner();
    expect(isCapturePaused()).toBe(true);
    expect(listener).not.toHaveBeenCalled();
    outer();
    expect(isCapturePaused()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ type: 'resumed' });
  });

  it('reports a Don’t Save once, on the replacement that completes it', () => {
    markDiscardIntent();
    notifyDocumentReplaced();
    notifyDocumentReplaced();

    expect(listener).toHaveBeenNthCalledWith(1, { discarded: true, type: 'replaced' });
    expect(listener).toHaveBeenNthCalledWith(2, { discarded: false, type: 'replaced' });
  });

  it('drops the Don’t Save when the replacement fails or the user keeps editing', () => {
    markDiscardIntent();
    cancelDiscardIntent();
    notifyDocumentReplaced();
    expect(listener).toHaveBeenLastCalledWith({ discarded: false, type: 'replaced' });

    markDiscardIntent();
    notifyDirtyChange(true);
    notifyDocumentReplaced();
    expect(listener).toHaveBeenLastCalledWith({ discarded: false, type: 'replaced' });
  });

  it('keeps other listeners running when one throws', () => {
    const failing = jest.fn(() => {
      throw new Error('boom');
    });
    const off = subscribeDocumentSignals(failing);

    jest.spyOn(console, 'error').mockImplementation(() => {});
    notifyDirtyChange(false);
    off();

    expect(failing).toHaveBeenCalled();
    expect(listener).toHaveBeenCalledWith({ dirty: false, type: 'dirty' });
  });
});
