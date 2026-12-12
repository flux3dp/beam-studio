// Serialized by Playwright. Keep the browser-side adapter free of Node dependencies.
export function install({ endpoint }) {
  let socket;

  // Implement the two commands on the same socket. Each division can contain repeated
  // complete parts and each part can span several frames. Decode only after reassembly.
  function ghost(text, byLayer) {
    const file = new TextEncoder().encode(text);
    return new Promise((resolve, reject) => {
      const ws = socket?.readyState === WebSocket.OPEN ? socket : new WebSocket(endpoint);
      socket = ws;
      ws.binaryType = 'arraybuffer';
      let dividing = false;
      let bytes = 0;
      let current;
      const parts = Object.create(null);
      const timeout = setTimeout(() => finish(new Error('Ghost timeout')), 30000);
      function finish(error) {
        clearTimeout(timeout);
        ws.onclose = ws.onerror = ws.onopen = ws.onmessage = null;
        if (error) {
          ws.close();
          reject(error);
        } else resolve({ parts, bytes });
      }
      function complete() {
        if (!current) return;
        const { name, frames, remaining, offset } = current;
        if (remaining !== 0) throw new Error('Incomplete part ' + name);
        parts[name] = new Blob(frames, { type: name === 'bitmap' ? 'image/png' : 'image/svg+xml' });
        if (name === 'bitmap' && offset) parts.bitmapOffset = offset;
        current = undefined;
      }
      ws.onerror = ws.onclose = () => finish(new Error('Ghost disconnected'));
      ws.onmessage = ({ data }) => {
        try {
          if (typeof data !== 'string') {
            if (!current || data.byteLength > current.remaining) throw new Error('Unexpected Ghost binary frame');
            current.frames.push(data);
            current.remaining -= data.byteLength;
            bytes += data.byteLength;
            return;
          }
          complete();
          const message = JSON.parse(data);
          if (message.status === 'continue' && !dividing) {
            for (let i = 0; i < file.length; i += 4096) ws.send(file.subarray(i, i + 4096));
          } else if (message.status === 'ok') {
            if (dividing) return finish();
            dividing = true;
            ws.send(byLayer ? 'divide_svg_by_layer' : 'divide_svg');
          } else if (
            dividing &&
            typeof message.name === 'string' &&
            Number.isSafeInteger(message.length) &&
            message.length >= 0
          ) {
            current = { ...message, remaining: message.length, frames: [] };
          } else throw new Error('Ghost: ' + data.slice(0, 300));
        } catch (error) {
          finish(error);
        }
      };
      const upload = () => ws.send('upload_plain_svg plain-svg ' + file.length);
      if (ws.readyState === WebSocket.OPEN) upload();
      else ws.onopen = upload;
    });
  }

  async function run(text, byLayer, which) {
    const start = performance.now();
    try {
      if (which === 'ghost') {
        const { parts, bytes } = await ghost(text, byLayer);
        return { ms: performance.now() - start, engine: 'ghost', parts, bytes };
      }
      const result = await window.preprocessSvg(text, byLayer);
      const ms = performance.now() - start;
      if (result.engine === 'wasm' && result.parts) {
        return { engine: 'wasm', ms, parts: result.parts, empty: result.empty, tracedText: result.tracedText };
      }
      if (result.engine !== 'fallback' || !result.reason) throw new Error('Missing engine, parts or fallback reason');
      const { parts, bytes } = await ghost(text, byLayer);
      return { engine: 'fallback', reason: result.reason, decisionMs: ms, ms: performance.now() - start, parts, bytes };
    } catch (error) {
      return { engine: 'error', ms: performance.now() - start, error: String(error) };
    }
  }

  // Materialize for the report only after the timed calls. Do not send raw binary
  // across the Playwright bridge as an array of numbers.
  async function serialize(parts) {
    const output = [];
    for (const [name, value] of Object.entries(parts)) {
      if (name === 'bitmapOffset' || value == null) continue;
      const file = typeof value === 'string' ? new Blob([value]) : value;
      if (!(file instanceof Blob)) throw new Error('Expected Blob or string for ' + name);
      if (name !== 'bitmap') output.push({ name, xml: await file.text(), bytes: file.size });
      else if (file.size) {
        const uri = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        });
        output.push({ name, png: uri.split(',')[1], bytes: file.size, offset: parts.bitmapOffset ?? null });
      }
    }
    return output;
  }

  window.measureCase = async ({ text, byLayer, baseline, repeats }) => {
    const prepared = await window.prepareSvgForCompare(text, byLayer);
    if (typeof prepared !== 'string') throw new Error('Expected a string after preflight');
    const rows = { ghost: [] };
    const parts = {};
    if (!baseline) rows.candidate = [];
    // First calls supply correctness artifacts. For repeated timing cases
    // the first call is warm-up, and alternation reduces order bias.
    for (let i = 0; i <= repeats; i++) {
      const order = Object.keys(rows);
      if (i % 2) order.reverse();
      for (const name of order) {
        const { parts: result, ...info } = await run(prepared, byLayer, name);
        rows[name].push(info);
        if (i === 0 && result) parts[name] = result;
      }
    }
    for (const name of Object.keys(parts)) parts[name] = await serialize(parts[name]);
    return { prepared, rows, parts };
  };
}
