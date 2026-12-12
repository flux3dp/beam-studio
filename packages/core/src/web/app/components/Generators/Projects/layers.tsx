import React from 'react';

import type { LayerTool } from './layerTools';

export function LayerIcon({ id }: Pick<LayerTool, 'id'>) {
  return (
    <svg aria-hidden="true" height="44" viewBox="0 0 52 48" width="48">
      {id === 'layered-cutting' ? (
        <>
          <rect fill="#76423f" height="34" rx="3" width="44" x="2" y="10" />
          <rect fill="#d17c50" height="34" rx="3" width="44" x="4" y="7" />
          <rect fill="#ffe7ac" height="34" rx="3" width="44" x="6" y="4" />
          <circle cx="34" cy="16" fill="#f5ad56" r="7" />
          <path d="M8 24L19 13L34 28L48 16V36H8Z" fill="#c46646" />
          <path d="M8 20Q24 35 48 22V36H8Z" fill="#7c4250" />
          <rect fill="none" height="31" rx="2" stroke="#403349" strokeWidth="3" width="41" x="7.5" y="5.5" />
        </>
      ) : (
        ['#604432', '#916044', '#b1764c', '#cb8f54', '#e4ae6e', '#fdd9a0'].map((color, i) => (
          <ellipse
            cx="26"
            cy={37 - i * 5}
            fill={color}
            key={color}
            rx={21 - i * i * 0.42}
            ry={8 - i * 0.6}
            stroke="#754b33"
          />
        ))
      )}
    </svg>
  );
}
