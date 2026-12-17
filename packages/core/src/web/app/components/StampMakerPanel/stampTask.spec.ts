import createStampWorker from './createStampWorker';
import { renderStamp } from './raster';
import { stampCanvas, startStampTask } from './stampTask';
import { useStampMakerPanelStore } from './store';
import { createPreviewBitmap } from './useStampBitmap';

jest.mock('./createStampWorker', () => jest.fn());

const options = useStampMakerPanelStore.getState().initial;
const source = {
  mm: { height: 1, width: 2 },
  pixels: { height: 1, width: 2 },
  rgba: Uint8ClampedArray.from([0, 0, 0, 255, 255, 255, 255, 255]),
};

function task() {
  const worker = { onerror: jest.fn(), onmessage: jest.fn(), postMessage: jest.fn(), terminate: jest.fn() };

  jest.mocked(createStampWorker).mockReturnValue(worker as unknown as Worker);

  const publish = jest.fn();
  const job = startStampTask(source, publish);

  return { ...job, publish, worker };
}

describe('stamp raster worker', () => {
  it('transfers the original once and coalesces intermediate input without publishing stale pixels', () => {
    const { close, publish, request, worker } = task();
    const latest = { ...options, margin: 3 };
    const reply = { raster: renderStamp(source, latest) };

    request(options);
    request({ ...options, threshold: 130 });
    request(latest);
    expect(worker.postMessage.mock.calls).toEqual([
      [{ ...source, url: expect.stringContaining('swiftray-editor.wasm?v=') }, [source.rgba.buffer]],
      [options],
    ]);
    worker.onmessage({ data: { error: 'limit' } });
    expect(worker.postMessage).toHaveBeenLastCalledWith(latest);
    expect(publish).not.toHaveBeenCalled();
    worker.onmessage({ data: reply });
    expect(publish).toHaveBeenCalledWith(latest, reply);
    close();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('reports failed tasks, permits recovery from a size limit and never returns a previous image', () => {
    const { publish, request, worker } = task();

    request(options);
    worker.onmessage({ data: { error: 'limit' } });
    expect(publish).toHaveBeenCalledWith(options, { error: 'limit' });

    const smaller = { ...options, bevelRadius: 0 };

    request(smaller);
    expect(worker.postMessage).toHaveBeenLastCalledWith(smaller);
    worker.onerror();
    expect(publish).toHaveBeenLastCalledWith(smaller, { error: 'failed' });
  });

  it('shares the original proof mask without enumerating pixels in component props', () => {
    const raster = renderStamp(source, options);
    const preview = createPreviewBitmap(raster);

    expect(preview.contact).toBe(raster.contact);
    expect(Object.keys(preview)).not.toContain('contact');
    expect(preview.pixels).toEqual(raster.pixels);
  });

  it('exports the entire padded monochrome surface independently of preview resolution', () => {
    const raster = renderStamp(source, options);
    const canvas = stampCanvas(raster);

    expect(canvas.width).toBe(4);
    expect(canvas.height).toBe(3);

    const call = jest.mocked(canvas.getContext('2d')!.putImageData).mock.calls[0][0];

    for (const [index, gray] of raster.gray.entries()) {
      expect(Array.from(call.data.slice(index * 4, index * 4 + 4))).toEqual([gray, gray, gray, 255]);
    }
  });
});
