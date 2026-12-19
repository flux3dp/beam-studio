import { EXPLODED_GAP_PX } from './constants';
import type { KeyChainShape } from './types';

// The last group of the exploded preview contains all standalone parts.
// Measure the existing geometry together, once at build time, before its translation.
export function measureEmboss(svg: SVGSVGElement) {
  const group = svg.lastElementChild as SVGGElement;

  svg.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none';
  document.body.appendChild(svg);
  try {
    return group.getBBox();
  } finally {
    svg.remove();
    svg.removeAttribute('style');
  }
}

export function exportSize({ bounds, embossBounds }: KeyChainShape, ratio: number) {
  const width = bounds.width * ratio;
  const height = bounds.height * ratio;

  if (!embossBounds || !embossBounds.height) return { height, width };

  const x = (embossBounds.x - bounds.x) * ratio;
  const y = (embossBounds.y - bounds.y) * ratio;

  // The guide is at the original position and the standalone piece is one fixed gap below the base.
  return {
    height: Math.max(height, height + EXPLODED_GAP_PX + y + embossBounds.height * ratio) - Math.min(0, y),
    width: Math.max(width, x + embossBounds.width * ratio) - Math.min(0, x),
  };
}
