// One Swiftray WASM instance per image action. The worker receives RGBA only on the first request.
// See source.tar.gz in this directory for the native bridge, libpotrace and licenses.
let engine;

async function initialize({ width, height, pixels }) {
  const url = new URL('swiftray-trace.wasm' + self.location.search, self.location.href);
  let bytes;
  if (url.protocol === 'file:') {
    // Electron's packaged file URLs do not support fetch().
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url.href, false);
    xhr.responseType = 'arraybuffer';
    xhr.send();
    bytes = xhr.response;
  } else {
    const response = await fetch(url);
    if (!response.ok) throw Error('Missing trace module');
    bytes = await response.arrayBuffer();
  }
  const { instance } = await WebAssembly.instantiate(bytes);
  const m = instance.exports;
  m._initialize();
  if (m.traceVersion() !== 1 || pixels.byteLength !== width * height * 4) throw Error('Unexpected trace input');
  const pointer = m.traceInput(width, height);
  if (!pointer) throw Error('Invalid trace dimensions');
  new Uint8Array(m.memory.buffer, pointer, pixels.byteLength).set(new Uint8Array(pixels));
  return m;
}

self.onmessage = async ({ data: { image, mode, options } }) => {
  try {
    if (!engine) engine = await initialize(image);
    const { cutoff, threshold, speckle, smoothing, optimize } = options;
    let trace = engine.traceImage;
    if (mode === 'outline') trace = engine.traceOutline;
    if (mode === 'vector') trace = engine.traceVector;
    const size = trace(cutoff, threshold, speckle, smoothing, optimize);
    if (size < 0) {
      self.postMessage({ error: size, fatal: size === -2 });
      return;
    }
    // Memory may grow on any call. Only the result string leaves the worker.
    const bytes = new Uint8Array(engine.memory.buffer, engine.traceOutput(), size);
    const d = new TextDecoder().decode(bytes);
    self.postMessage({ d, contours: engine.traceContours(), segments: engine.traceSegments() });
  } catch {
    self.postMessage({ error: -2, fatal: true });
  }
};
