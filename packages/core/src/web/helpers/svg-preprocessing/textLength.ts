// Swiftray imports physical SVG lengths at 72 dpi.
export const textLength = (raw: null | string, base?: number, em?: number) => {
  if (!raw) return 0;

  const match = raw.trim().match(/^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(pt|px|mm|cm|in|pc|em|%)?$/i);

  if (!match) throw new Error('text-length');

  const factor: Record<string, number> = {
    '%': (base ?? Number.NaN) / 100,
    cm: 72 / 2.54,
    em: em ?? Number.NaN,
    in: 72,
    mm: 72 / 25.4,
    pc: 12,
    pt: 1,
    px: 1,
  };
  const value = Number(match[1]) * factor[match[2]?.toLowerCase() ?? 'px'];

  if (!Number.isFinite(value) || Math.abs(value) > 1e6) throw new Error('text-length');

  return value;
};
