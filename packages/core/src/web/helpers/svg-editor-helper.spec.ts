import type * as SvgEditorHelper from './svg-editor-helper';

const makeCanvas = (isConnected: boolean) => ({ getContentElem: () => ({ isConnected }) });

describe('svg-editor-helper readiness', () => {
  let helper: typeof SvgEditorHelper;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.resetModules();
    helper = require('./svg-editor-helper');
    window.svgCanvas = undefined as any;
    window.svgEditor = undefined as any;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('waitForSVGEditor resolves only after the editor init, with every module already holding the canvas', async () => {
    const received: unknown[] = [];

    helper.getSVGAsync(({ Canvas }) => received.push(Canvas));

    const ready = jest.fn();
    const waiting = helper.waitForSVGEditor().then(({ Canvas }) => {
      ready(Canvas);
      // a module's canvas is set before anything waiting for the editor runs
      expect(received).toContain(Canvas);
    });
    const canvas = makeCanvas(true);

    // the canvas exists but the init has not finished: a file must not load yet
    window.svgCanvas = canvas as any;
    window.svgEditor = { handleFile: jest.fn() } as any;
    await Promise.resolve();
    expect(ready).not.toHaveBeenCalled();

    helper.notifySVGEditorInited();
    await waiting;
    expect(ready).toHaveBeenCalledWith(canvas);
    expect(received).toEqual([canvas]);

    // the fallback poll does not deliver it a second time
    jest.advanceTimersByTime(1000);
    expect(received).toEqual([canvas]);
  });

  test('a later init (the editor page mounted again) hands every module the new canvas', async () => {
    const received: unknown[] = [];

    helper.getSVGAsync(({ Canvas }) => received.push(Canvas));

    const first = makeCanvas(true);

    window.svgCanvas = first as any;
    window.svgEditor = {} as any;
    helper.notifySVGEditorInited();
    await expect(helper.waitForSVGEditor()).resolves.toMatchObject({ Canvas: first });

    // the editor page unmounted: its canvas left the document, so the next open waits for the new one
    window.svgCanvas = makeCanvas(false) as any;

    const ready = jest.fn();
    const waiting = helper.waitForSVGEditor().then(ready);

    await Promise.resolve();
    expect(ready).not.toHaveBeenCalled();

    const second = makeCanvas(true);

    window.svgCanvas = second as any;
    helper.notifySVGEditorInited();
    await waiting;
    expect(ready).toHaveBeenCalledWith(expect.objectContaining({ Canvas: second }));
    expect(received).toEqual([first, second]);
  });

  test('a replacement canvas does not inherit readiness from the old editor', async () => {
    window.svgCanvas = makeCanvas(true) as typeof window.svgCanvas;
    window.svgEditor = {} as typeof window.svgEditor;
    helper.notifySVGEditorInited();

    const replacement = makeCanvas(true);

    window.svgCanvas = replacement as typeof window.svgCanvas;

    const ready = jest.fn();

    void helper.waitForSVGEditor().then(ready);
    await Promise.resolve();
    expect(ready).not.toHaveBeenCalled();

    helper.notifySVGEditorInited();
    await Promise.resolve();
    expect(ready).toHaveBeenCalledWith(expect.objectContaining({ Canvas: replacement }));
  });

  test('getSVGAsync still delivers through its poll when no init is signalled', () => {
    const callback = jest.fn();

    helper.getSVGAsync(callback);
    window.svgCanvas = makeCanvas(true) as any;
    window.svgEditor = {} as any;
    jest.advanceTimersByTime(200);
    expect(callback).toHaveBeenCalledTimes(1);
  });
});
