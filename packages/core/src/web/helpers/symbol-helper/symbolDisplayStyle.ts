import { hasDashedShapes } from '@core/app/svgedit/dashes/pattern';

export function symbolDisplayStyle(symbol: Element): string {
  // laser-only overrides; makeImageSymbol mirrors the layer's fullcolor flag onto the symbol so
  // printing / uv-export layers keep the original stroke widths (symbol, image symbol and export)
  const laserOnly = `#${symbol.id}:not([data-fullcolor="1"])`;

  const wireframeDash = hasDashedShapes(symbol) ? '' : 'stroke-dasharray: 0 !important;';

  return `
        ${laserOnly} ellipse[fill=none],
        ${laserOnly} circle[fill=none],
        ${laserOnly} rect[fill=none],
        ${laserOnly} path[fill=none],
        ${laserOnly} polygon[fill=none] {
            fill-opacity: 0 !important;
            stroke-width: 1px !important;
            stroke-opacity: 1 !important;
            vector-effect: non-scaling-stroke !important;
        }

        ${laserOnly} ellipse[stroke=none],
        ${laserOnly} circle[stroke=none],
        ${laserOnly} rect[stroke=none],
        ${laserOnly} path[stroke=none],
        ${laserOnly} polygon[stroke=none],
        ${laserOnly} ellipse:not([stroke]),
        ${laserOnly} circle:not([stroke]),
        ${laserOnly} rect:not([stroke]),
        ${laserOnly} path:not([stroke]),
        ${laserOnly} polygon:not([stroke]) {
            fill-opacity: 1 !important;
            stroke-width: 0 !important;
        }

        ${laserOnly} *[data-wireframe] {
            stroke-width: 1px !important;
            stroke-opacity: 1.0 !important;
            ${wireframeDash}
            opacity: 1 !important;
            vector-effect: non-scaling-stroke !important;
            filter: none !important;
        }

        #${symbol.id} {
            overflow: visible;
        }
    `;
}
