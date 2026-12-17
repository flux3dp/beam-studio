import React from 'react';

const blue = '#1476df';
const teal = '#008479';
const warm = '#df792f';
const muted = '#a5b6c9';
const arrow = <path d="M106 44h28m-7-7 7 7-7 7" stroke={blue} strokeWidth={2.5} />;

const drop = 'M0-10C-2-6-7 0-7 4a7 7 0 0 0 14 0C7 0 2-6 0-10Z';

const dots = (columns: number, rows: number, spacing: number, graded = false) => (
  <g fill={blue} stroke="none">
    {Array.from({ length: columns * rows }, (_, i) => {
      const x = i % columns;
      const y = Math.floor(i / columns);

      return (
        <circle
          cx={(x - (columns - 1) / 2) * spacing}
          cy={(y - (rows - 1) / 2) * spacing}
          key={i}
          r={spacing * (graded ? 0.1 + (0.35 * x) / (columns - 1) : 0.33)}
        />
      );
    })}
  </g>
);

const swatches = (colors: string[]) => (
  <g stroke="none">
    {colors.map((fill, i) => (
      <rect fill={fill} height={48} key={i} rx={4} width={22} x={i * 26} y={20} />
    ))}
  </g>
);

const darkSheet = <rect fill="#435974" height={54} rx={6} stroke="none" width={78} x={-39} y={17} />;

const printing = {
  amDensity: {
    diagram: (
      <>
        <g transform="translate(56 44)">{dots(5, 3, 17)}</g>
        {arrow}
        <g transform="translate(184 44)">{dots(9, 6, 9)}</g>
      </>
    ),
    icon: (
      <g fill="currentColor" stroke="none">
        {[5, 12, 19].map((x) => (
          <g key={x}>
            <circle cx={x} cy={5} r={2.1} />
            <circle cx={x} cy={12} r={2.1} />
            <circle cx={x} cy={19} r={2.1} />
          </g>
        ))}
      </g>
    ),
  },
  colorStrength: {
    diagram: (
      <>
        {['#079fc4', '#cd437b', '#e5ad19', '#435974'].map((fill, i) => (
          <g key={fill} transform={`translate(${45 + 50 * i})`}>
            <path d="M0 14v40" stroke={muted} strokeWidth={3} />
            <circle cy={[24, 42, 18, 33][i]} fill={fill} r={7} stroke="#fff" />
            <rect fill={fill} height={11} rx={3} stroke="none" width={34} x={-17} y={64} />
          </g>
        ))}
      </>
    ),
    icon: <path d="M5 3v4m0 4v10m7-18v10m0 4v4m7-18v6m0 4v8M3 7h4v4H3zm7 6h4v4h-4zm7-4h4v4h-4z" />,
  },
  halftone: {
    diagram: (
      <>
        <g fill={teal} stroke="none">
          {Array.from({ length: 84 }, (_, i) => (
            <circle cx={18 + Math.sqrt(((i * 37) % 89) / 89) * 82} cy={18 + ((i * 13) % 53)} key={i} r={1.9} />
          ))}
        </g>
        <path d="M120 14v60" stroke={muted} />
        <g transform="translate(181 44)">{dots(7, 5, 12, true)}</g>
      </>
    ),
    icon: (
      <g fill="currentColor" stroke="none">
        {[5, 12, 19].map((y) => (
          <g key={y}>
            <circle cx={4} cy={y} r={1.2} />
            <circle cx={11} cy={y} r={2.1} />
            <circle cx={19} cy={y} r={3} />
          </g>
        ))}
      </g>
    ),
  },
  ink: {
    diagram: (
      <>
        {[0.27, 0.62, 1].map((opacity, i) => (
          <g fill={blue} fillOpacity={opacity} key={opacity} stroke="none" transform={`translate(${50 + 70 * i} 30)`}>
            <path d={drop} transform={`scale(${1 + i * 0.28})`} />
            <rect height={15} rx={3} width={54} x={-27} y={26} />
          </g>
        ))}
      </>
    ),
    icon: (
      <>
        <path d="M8 3q-5 7-5 11a5 5 0 0 0 10 0q0-4-5-11Zm8 4h5m-4 5h4m-5 5h5" />
        <path d="M4 14h8" />
      </>
    ),
  },
  multipass: {
    diagram: (
      <>
        <path d="M17 20h77l-6-6m6 6-6 6" />
        <path d="M146 14h77l-5-5m5 5-5 5m5 6h-77l5-5m-5 5 5 5" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i} stroke={blue} strokeWidth={7}>
            <path d={`M21 ${39 + i * 10}h69`} opacity={i % 2 ? 0.42 : 1} />
            <path d={`M150 ${39 + i * 10}h69`} opacity={0.75} />
          </g>
        ))}
        {arrow}
      </>
    ),
    icon: <path d="M3 5h18l-3-3m3 3-3 3m3 4H3l3-3m-3 3 3 3m-3 4h18l-3-3m3 3-3 3" />,
  },
  refresh: {
    diagram: (
      <>
        <path d="M28 19h184M28 25h184" stroke={muted} />
        <rect fill="#fff" height={24} rx={4} width={36} x={54} y={11} />
        <path d="M59 35l4 6h18l4-6" fill={muted} />
        <path d="M63 49v7m9-7v12m9-12v7" stroke={blue} strokeWidth={3} />
        <path d="M47 65l4 9h42l4-9Z" fill="#dceafa" />
        <path d="M108 41h71l-7-7m7 7-7 7" stroke={blue} />
        <rect fill="#fff" height={14} rx={3} width={78} x={134} y={60} />
        <path d="M141 67h42" stroke={teal} strokeWidth={6} />
      </>
    ),
    icon: (
      <>
        <path d="M21 10a9 9 0 1 0-2 8M21 4v6h-6" />
        <path d={drop} strokeWidth={3.6} transform="translate(11 12) scale(.47)" />
      </>
    ),
  },
  refreshInterval: {
    diagram: (
      <>
        <circle cx={42} cy={44} fill="#fff" r={24} />
        <path d="M42 27v17l12 7" stroke={blue} strokeWidth={3} />
        <path d="M83 56h137m-132-6v12m41-12v12m41-12v12m41-12v12" />
        {[88, 129, 170, 211].map((x) => (
          <path d={drop} fill={blue} key={x} stroke="none" transform={`translate(${x} 30)`} />
        ))}
      </>
    ),
    icon: <path d="M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM9 2h6m-3 0v4m6 2 2-2m-8 4v4l3 2" />,
  },
  singleColor: {
    diagram: (
      <>
        <g transform="translate(19)">{swatches([blue, warm, teal])}</g>
        {arrow}
        <g transform="translate(147)">{swatches(['#5e9fe8', '#9fc7f5', blue])}</g>
      </>
    ),
    icon: (
      <>
        <path d={drop} transform="translate(12 11)" />
        <path d="M9 15q0 3 3 3" />
      </>
    ),
  },
  whiteInk: {
    diagram: (
      <>
        <g transform="translate(56)">
          {darkSheet}
          <circle cx={-8} cy={40} fill="#26649b" r={16} stroke="none" />
          <path d="M-8 57l16-26 16 26Z" fill="#925b3c" stroke="none" />
        </g>
        {arrow}
        <g transform="translate(184)">
          {darkSheet}
          <circle cx={-8} cy={40} fill={blue} r={16} stroke="#fff" strokeWidth={3} />
          <path d="M-8 57l16-26 16 26Z" fill={warm} stroke="#fff" strokeWidth={3} />
        </g>
      </>
    ),
    icon: (
      <>
        <path d={drop} strokeWidth={2.5} transform="translate(12 9) scale(.7)" />
        <path d="M3 15v6h18v-6M7 19h10" />
      </>
    ),
  },
  whiteMultipass: {
    diagram: (
      <>
        {[56, 184].map((x, i) => (
          <g key={x} transform={`translate(${x})`}>
            {darkSheet}
            <path d="M-28 32h55l-5-5m5 5-5 5" stroke="#fff" />
            {i === 1 && <path d="M27 46h-55l5-5m-5 5 5 5" stroke="#fff" />}
            <path d="M-28 61h56" opacity={i ? 1 : 0.55} stroke="#fff" strokeWidth={7} />
          </g>
        ))}
        {arrow}
      </>
    ),
    icon: <path d="M3 4h18v16H3ZM6 9h12l-2-2m2 2-2 2m2 4H6l2-2m-2 2 2 2" />,
  },
  whiteRepeat: {
    diagram: (
      <>
        {[56, 184].map((x, i) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <path d="M-42 55 0 39l42 16L0 71Z" fill="#435974" />
            {Array.from({ length: i ? 3 : 1 }, (_, index) => (
              <path d="M-42 46 0 30l42 16L0 62Z" fill="#fff" key={index} transform={`translate(0 ${-index * 9})`} />
            ))}
          </g>
        ))}
        {arrow}
      </>
    ),
    icon: <path d="M3 11V9q0-4 4-4h13l-3-3m3 3-3 3m4 5v2q0 4-4 4H4l3-3m-3 3 3 3m1-10h8" />,
  },
  whiteSaturation: {
    diagram: (
      <>
        {[56, 184].map((x, i) => (
          <g key={x} transform={`translate(${x})`}>
            {darkSheet}
            <path d={drop} fill="#fff" fillOpacity={i ? 1 : 0.4} stroke="none" transform="translate(0 43) scale(1.8)" />
          </g>
        ))}
        {arrow}
      </>
    ),
    icon: <path d="M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0ZM12 4v16m0-12h6m-6 4h8m-8 4h6" />,
  },
  whiteSpeed: {
    diagram: (
      <>
        <rect fill="#435974" height={24} rx={4} width={188} x={26} y={50} />
        <path d="M34 62h109" stroke="#fff" strokeWidth={8} />
        <path d="M45 15h161l-6-6m6 6-6 6M91 28h25m-14 9h14" stroke={blue} />
        <path d="M125 25h36v14l-6 6h-24l-6-6Z" fill="#fff" />
      </>
    ),
    icon: <path d="M3 18a10 10 0 1 1 18 0ZM12 15l5-6M5 11l2 1m5-6v2m7 5h2" />,
  },
};

export default printing;
