// The palette editor accepts integer channels. SVG import colors use percentages instead.
const normalizeLayerColor = (input: unknown): null | string => {
  if (typeof input !== 'string') return null;

  const value = input.trim().toUpperCase();

  if (/^#[0-9A-F]{6}$/.test(value)) return value;

  if (/^#[0-9A-F]{3}$/.test(value)) return value.replace(/[0-9A-F]/g, '$&$&');

  const match = value.match(/^(?:RGB\s*)?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/);

  if (!match) return null;

  const channels = match.slice(1).map(Number);

  if (channels.some((channel) => channel > 255)) return null;

  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
};

export default normalizeLayerColor;
