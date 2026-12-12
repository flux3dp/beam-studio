// localhost is not an allowed canvas origin on the FLUX artwork bucket.
// A fixed, unsigned, public output key is the only input. Never forward browser headers.
const output = /^\/flux-id\/ai-image\/[\w-]+\/[\w-]+\/output\/[\w.-]+\.(?:jpe?g|png|webp)$/i;
const types = new Set(['image/jpeg', 'image/png', 'image/webp']);

module.exports = async (req, res) => {
  if (req.method !== 'GET' || !output.test(req.url) || req.headers['sec-fetch-site'] !== 'same-origin') {
    return res.sendStatus(404);
  }

  try {
    const response = await fetch('https://s3.ap-northeast-1.amazonaws.com' + req.url, {
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    const type = response.headers.get('content-type');
    const size = Number(response.headers.get('content-length'));

    if (!response.ok || !types.has(type) || !(size > 0 && size <= 12 * 1024 * 1024)) {
      await response.body?.cancel();

      return res.sendStatus(422);
    }
    const data = Buffer.from(await response.arrayBuffer());

    return res
      .set({ 'Cache-Control': 'no-store', 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' })
      .send(data);
  } catch {
    return res.sendStatus(502);
  }
};
