import { choice, count, mm, when } from '../../fields';
import type { Project, Values } from '../../types';

export const footDrop = 4;

export const grid = ({ columns, depth, height, layout, lid, rows, stock, width }: Values) => {
  const wide = layout === 1;
  const deep = layout === 2;
  const x = (width - (columns + 1) * stock) / (columns + Number(wide));
  const y = (depth - (rows + 1) * stock) / (rows + Number(deep));

  return { deep, rise: height - (lid ? footDrop + 0.75 : 0), wide, x, y };
};

const mmText = (value: number) => Number(value.toFixed(2));

export const project: Project = {
  check: (values) => {
    const { columns, rows } = values;
    const { deep, wide, x, y } = grid(values);

    if (columns * rows === 1 || (wide && columns < 2)) {
      return { key: 'columns', message: ['Use at least two columns for this layout.', '這個配置至少需要兩欄。'] };
    }

    if (deep && rows < 2) {
      return { key: 'rows', message: ['Use at least two rows for a deep back row.', '後排加深至少需要兩排。'] };
    }

    if (x < 10 - 1e-8) {
      return {
        key: 'columns',
        message: ['Widen the box or use fewer columns for 10 mm pockets.', '加寬盒子或減少欄數，讓每格至少寬 10 mm。'],
      };
    }

    if (y < 10 - 1e-8) {
      return {
        key: 'rows',
        message: ['Increase depth or use fewer rows for 10 mm pockets.', '增加盒深或減少排數，讓每格至少深 10 mm。'],
      };
    }

    return undefined;
  },
  description: [
    'Sort small hardware or jewelry in a finger-jointed tray with an optional lift-off lid.',
    '用指接榫與十字插榫組成分格盒，收納螺絲、耳環和戒指。',
  ],
  feedback: (values) => {
    const { deep, rise, wide, x, y } = grid(values);
    const n = values.columns * values.rows;
    const size = `${mmText(x)} × ${mmText(y)} × ${mmText(rise)} mm`;
    const extra = wide ? mmText(2 * x) : mmText(2 * y);

    return [
      `${n} pockets · Clear W × D × divider height ≈ ${size}` +
        (wide ? ` · Left column ${extra} mm wide` : deep ? ` · Back row ${extra} mm deep` : ''),
      `${n} 格 · 格內寬 × 深 × 隔板高約 ${size}` +
        (wide ? ` · 左欄寬 ${extra} mm` : deep ? ` · 後排深 ${extra} mm` : ''),
    ];
  },
  fields: [
    choice(
      'layout',
      ['Pocket layout', '分格配置'],
      [
        ['Even grid', '平均分格'],
        ['Double-width left column', '左欄加寬一倍'],
        ['Double-depth back row', '後排加深一倍'],
      ],
    ),
    count('columns', ['Columns', '欄數'], 3, 1, 10),
    count('rows', ['Rows', '排數'], 2, 1, 8),
    mm('width', ['Outer width', '外寬'], 118, 60, 380),
    mm('depth', ['Outer depth', '外深'], 80, 48, 300),
    mm('height', ['Wall above base', '底板以上壁高'], 21, 16, 65),
    choice(
      'lid',
      ['Cover', '盒蓋'],
      [
        ['Open tray', '開放式'],
        ['Lift-off lid', '可取式防塵蓋'],
      ],
    ),
    ...when(
      ({ lid }) => !!lid,
      choice(
        'ornament',
        ['Lid engraving', '盒蓋雕刻'],
        [
          ['Plain', '素面'],
          ['Rosette', '花瓣紋'],
        ],
        1,
      ),
    ),
    mm('stock', ['Measured thickness', '實測板厚'], 3, 2, 5, 0.05),
    mm('fit', ['Joint allowance', '榫槽寬度補償'], 0.1, -0.3, 0.6, 0.05),
  ],
  id: 'G53',
  instructions: ({ columns, fit, layout, lid, rows, stock }) => [
    [
      `Test a ${mmText(stock + fit)} mm slot on scrap before cutting. Dry-fit all joints first.`,
      `用餘料試切 ${mmText(stock + fit)} mm 榫槽，正式組裝前先試插。`,
    ],
    columns > 1 && rows > 1
      ? ['Slide the columns, slots down, over the rows with slots up.', '橫隔板槽口朝上，直隔板槽口朝下交叉插合。']
      : ['Line up the parallel dividers with the wall slots.', '平行排列隔板，對準牆板榫孔。'],
    rows === 1
      ? [
          'Use the front mortises to space the columns. Fit both side panels into the front corners.',
          '先把直隔板插進前板榫孔，再把兩側板插進前板角榫。',
        ]
      : layout === 1
        ? ['Keep wide pockets left. Fit the two sides over the row ends.', '寬格靠左，左右側板套入橫隔板端榫。']
        : layout === 2
          ? [
              'Keep deep pockets at the back. Fit the two sides over the row ends.',
              '深格靠後，左右側板套入橫隔板端榫。',
            ]
          : ['Fit both side panels first, engaging any row tenons.', '先裝左右側板，有橫隔板時對準端榫插入。'],
    rows === 1
      ? [
          'Fit the back over the column ends and corner fingers. Seat all eight tabs in the base.',
          '後板套住直隔板端榫與兩側角榫，再將八個底榫插入底板。',
        ]
      : columns === 1
        ? [
            'Fit the front and back onto the corner fingers. Seat all eight tabs in the base.',
            '前後板套入四角指接榫，再將八個底榫插入底板。',
          ]
        : [
            'Press front and back onto the corner fingers and column ends. Seat all eight tabs in the base.',
            '前後板對準四角指接榫與直隔板端榫壓合，再將八個底榫插入底板。',
          ],
    [
      'Square the corners and glue the base to all four walls. The tabs alone cannot hold a loaded base.',
      '校正四角成直角，將底板與四面牆板黏牢。盛裝零件時，底榫本身不足以承重。',
    ],
    ...(lid
      ? [
          [
            'Insert the four feet from below and glue them to the lid only. Never glue the lid to the tray.',
            '從下方插入四片定位腳，只黏在盒蓋上。切勿將盒蓋黏住盒身。',
          ] as const,
        ]
      : []),
    [
      'Let the glue cure fully before loading. Support the base when carrying the box.',
      '等膠完全固化後再放入零件。搬運時請托住底板。',
    ],
  ],
  keywords: 'organizer tray storage bolts screws jewelry rings 分格盒子 收納 螺絲 首飾 零件',
  name: ['Compartment organizer', '分格盒子'],
  presets: [
    {
      label: ['Rings & earrings', '戒指與耳環'],
      values: { columns: 4, depth: 80, height: 17, layout: 1, lid: 1, rows: 2, width: 118 },
    },
    {
      label: ['Bolts & nuts', '螺絲與螺帽'],
      values: { columns: 3, depth: 80, height: 24, layout: 2, lid: 0, rows: 3, width: 118 },
    },
  ],
  tip: [
    'With no other compensation, subtract one measured kerf from the desired slot-to-stock gap. Cut tabs gain another kerf of play. At 0.15 mm kerf, +0.10 mm allowance gives 0.25 mm at a divider slot and 0.40 mm across a base tab.',
    '未另做切縫補償時，榫槽補償設為目標板厚間隙減去實測切縫寬。榫頭也經切割時會再多一道切縫。例如切縫寬 0.15 mm、補償 +0.10 mm，隔板插槽間隙為 0.25 mm，底榫左右總間隙為 0.40 mm。',
  ],
};
