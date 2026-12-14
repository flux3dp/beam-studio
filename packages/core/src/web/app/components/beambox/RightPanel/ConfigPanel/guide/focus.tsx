import React from 'react';

const surface = <path d="M18 46h204v29H18z" fill="#e1ebf4" stroke="#a5b6c9" />;
const spot = (x: number, y: number) => (
  <g transform={`translate(${x} ${y})`}>
    <path d={`M-16 ${12 - y}L0 0 16 ${12 - y}`} fill="#1476df" fillOpacity=".09" stroke="#1476df" />
    <circle fill="#1476df" r="3.5" stroke="white" />
  </g>
);

export default {
  autoFocus: {
    diagram: (
      <>
        <path d="M12 75H228M24 74V53H98V74M142 74V35H216V74" fill="#e1ebf4" />
        {spot(61, 53)}
        {spot(179, 35)}
        <path d="M102 53h15m9-18h12" strokeDasharray="3 4" />
        <path d="M121 53V35m-5 5 5-5 5 5" stroke="#008479" />
      </>
    ),
    icon: <path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M5 15h14M8 7l4 8 4-8" />,
  },
  focusStep: {
    diagram: (
      <>
        {surface}
        {spot(45, 46)}
        {spot(120, 56)}
        {spot(195, 66)}
        <path d="M55 46h25v10h30m20 0h25v10h30" stroke="#008479" strokeDasharray="3 4" />
        <path d="m75 51 5 5 5-5m65 10 5 5 5-5" stroke="#008479" />
      </>
    ),
    icon: <path d="M3 7h6v5h6v5h6M16 3v9m-3-3 3 3 3-3M3 21h18" />,
  },
  height: {
    diagram: (
      <>
        <rect fill="#e1ebf4" height="39" rx="2" width="135" x="40" y="33" />
        <path d="M22 73h196m-39-40h33" stroke="#a5b6c9" />
        {spot(107, 33)}
        <path d="M197 34v38m-5-33 5-5 5 5m-10 28 5 5 5-5" stroke="#008479" />
      </>
    ),
    icon: <path d="M3 8h10v12H3zM18 4v16m-3-13 3-3 3 3m-6 10 3 3 3-3" />,
  },
  lowerFocus: {
    diagram: (
      <>
        {surface}
        {spot(60, 46)}
        {spot(180, 64)}
        <path d="M72 46h94m-34 18h34" strokeDasharray="3 4" />
        <path d="M120 46v18m-5-5 5 5 5-5" stroke="#008479" />
      </>
    ),
    icon: <path d="M3 12h18M5 4l7 16 7-16M9 20h6" />,
  },
  reverse: {
    diagram: (
      <>
        <path d="M40 24h160m-9-8 9 8-9 8" stroke="#a5b6c9" strokeDasharray="5 5" />
        <path d="M200 64H40m9-8-9 8 9 8" stroke="#1476df" strokeWidth="3" />
      </>
    ),
    icon: <path d="M3 8h18l-4-4M21 16H3l4 4" />,
  },
};
