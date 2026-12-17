// Single-use module worker. Keep the bridge and binary on the worker's revision.
const asset = (name) => new URL(name + self.location.search, self.location.href).href;

async function loadBinary() {
  const url = asset('swiftray-nesting.wasm');
  if (self.location.protocol === 'file:') {
    // Electron's packaged file URLs do not support fetch().
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, false);
    xhr.responseType = 'arraybuffer';
    xhr.send();
    return xhr.response;
  }
  const response = await fetch(url);
  if (!response.ok) throw Error('Missing nesting module');
  return response.arrayBuffer();
}

self.onmessage = async ({ data: job }) => {
  try {
    const [{ createNest }, bytes] = await Promise.all([import(asset('nest.mjs')), loadBinary()]);
    const solve = createNest(bytes);
    const request = { ...job, seed: 42, iterations: 1 };
    self.postMessage(solve(request));
    // Refinement includes the same first candidate. Stop can keep that preview.
    if (job.parts.length > 1) self.postMessage(solve({ ...request, iterations: 8 }));
  } catch {
    // The session retains any verified result and otherwise tries SvgNest.
  }
  self.postMessage(null);
};
