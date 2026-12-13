import { createPendingFileOpens } from './pendingFileOpens';

describe('native document opens', () => {
  it('preserves every launch request in order and ignores an absent launch argument', () => {
    const send = jest.fn();
    const queue = createPendingFileOpens(send);

    queue.enqueue('甲%20乙 #1?.beam');
    queue.enqueue(null);
    queue.enqueue('B.beam');
    expect(send).not.toHaveBeenCalled();

    queue.onWelcomeReady();
    queue.onWelcomeReady();
    expect(send.mock.calls).toEqual([['甲%20乙 #1?.beam'], ['B.beam']]);
  });

  it('opens warm requests immediately and never replays one when Welcome reloads', () => {
    const send = jest.fn();
    const queue = createPendingFileOpens(send);

    queue.onWelcomeReady();
    expect(send).not.toHaveBeenCalled();
    queue.enqueue('again.beam');
    expect(send).toHaveBeenCalledWith('again.beam');
    queue.onWelcomeReady();
    expect(send).toHaveBeenCalledTimes(1);
    queue.enqueue('again.beam');
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('waits for the next window after closing the first one', () => {
    const send = jest.fn();
    const queue = createPendingFileOpens(send);

    queue.onWelcomeReady();
    queue.onWindowClosed();
    queue.enqueue('next.beam');
    expect(send).not.toHaveBeenCalled();
    queue.onWelcomeReady();
    expect(send).toHaveBeenCalledWith('next.beam');
  });
});
