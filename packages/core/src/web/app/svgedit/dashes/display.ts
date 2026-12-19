import {
  cuttingPattern,
  dashArray,
  dashedShapeSelector,
  dashOffset,
  dashShapes,
  readDashOffset,
  readPattern,
} from './pattern';

/** A stylesheet outside the serialized SVG keeps physical dash lengths on a one-pixel
 * non-scaling stroke. One rule per distinct pattern/offset, independent of selection. */
export function observeDashDisplay(canvas: HTMLElement): () => void {
  const style = document.createElement('style');

  document.head.appendChild(style);

  const update = () => {
    const rules = new Set<string>();

    for (const elem of canvas.querySelectorAll(dashedShapeSelector)) {
      if (!elem.closest('#svgcontent,#svg_defs')) continue;

      // Shared rules use presentation attributes as their key. An inline
      // override on one shape must not change the pattern on its siblings.
      const style = (elem as SVGElement).style;

      if (style.strokeDasharray || style.strokeDashoffset) continue;

      const pattern = readPattern(elem);

      if (!pattern.length) continue;

      const raw = CSS.escape(elem.getAttribute(dashArray)!);
      const offset = elem.getAttribute(dashOffset);
      const phase = readDashOffset(elem);
      const suffix = offset === null ? `:not([${dashOffset}])` : `[${dashOffset}="${CSS.escape(offset)}"]`;
      const scaled = (value: number) => `calc(${value}px * var(--beam-dash-zoom, 1))`;

      rules.add(`#svgcanvas :is(#svgcontent,#svg_defs,#warp-overlay) :is(${dashShapes})[${dashArray}="${raw}"]${suffix}:not([style*="stroke-dash" i], [data-fullcolor="1"] *, [data-stl]) {
        vector-effect: non-scaling-stroke !important;
        stroke-dasharray: ${cuttingPattern(pattern).map(scaled).join(' ')} !important;
        stroke-dashoffset: ${scaled(Number.isFinite(phase) ? phase : 0)} !important;
      }`);
    }
    style.textContent = [...rules].join('\n');
  };
  // Ignore edits to path coordinates and UI overlays. Rescan only when artwork with a dash changes.
  const hasDash = (node: Node) =>
    node instanceof Element && (node.matches(dashedShapeSelector) || node.querySelector(dashedShapeSelector));
  const observer = new MutationObserver((records) => {
    if (
      records.some(
        (record) => record.type === 'attributes' || [...record.addedNodes, ...record.removedNodes].some(hasDash),
      )
    ) {
      update();
    }
  });

  observer.observe(canvas, { attributeFilter: [dashArray, dashOffset], childList: true, subtree: true });
  update();

  return () => {
    observer.disconnect();
    style.remove();
  };
}
