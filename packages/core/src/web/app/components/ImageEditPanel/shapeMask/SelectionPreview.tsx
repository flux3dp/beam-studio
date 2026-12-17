import React, { useId } from 'react';

import { captureMask } from './geometry';

// HintTooltip mounts this only for pointer hover or keyboard focus. Keep both
// the clip and its CSS outside svgcontent so saving cannot persist either.
export default function SelectionPreview({ image, shape }: { image: SVGElement; shape: SVGGeometryElement }) {
  const id = 'shape-mask-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const mask = captureMask(image, shape);

  if (!mask || !shape.id || !image.id) return null;

  const { a, b, c, d, e, f } = mask.matrix;
  const scope = '#svgcontent > g[data-tempgroup="true"] > #';

  return (
    <svg aria-hidden="true" height="0" style={{ position: 'absolute' }} width="0">
      <defs>
        <clipPath clipPathUnits="userSpaceOnUse" id={id}>
          <path clipRule={mask.rule} d={mask.data} transform={`matrix(${a} ${b} ${c} ${d} ${e} ${f})`} />
        </clipPath>
      </defs>
      <style>{`
        ${scope}${CSS.escape(image.id)} { clip-path: url(#${id}) !important; }
        ${scope}${CSS.escape(shape.id)} { visibility: hidden !important; }
      `}</style>
    </svg>
  );
}
