import type { ReactNode } from 'react';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import type { Issue } from '@core/helpers/error/supportMessages';

export type Scenes = Partial<Record<number, (issue: Issue, model?: WorkAreaModel) => ReactNode>>;

// Fixed illustration pigments. Ink and yellow match the on-brand and brand roles in both themes.
export const ink = '#161A1E';
export const face = '#303840';
export const yellow = '#F8D464';
export const gold = '#F6C026';
export const pale = '#EFF1F3';
export const gray = '#D5DADE';
export const red = '#F0443D';

interface FaultProps {
  r?: number;
  unknown?: boolean;
  x: number;
  y: number;
}

export const Fault = ({ r = 12, unknown = false, x, y }: FaultProps) => (
  <g transform={`translate(${x} ${y}) scale(${r / 12})`}>
    <g data-motion="pop">
      <circle fill={red} r="12" stroke="white" strokeWidth="2" />
      <path
        d={unknown ? 'M-4-4C-4-10 7-8 4-3Q3-1 0 0V1M0 6h.1' : 'M-4-4 4 4M4-4-4 4'}
        fill="none"
        stroke="white"
        strokeLinecap="round"
        strokeWidth="3"
      />
    </g>
  </g>
);
