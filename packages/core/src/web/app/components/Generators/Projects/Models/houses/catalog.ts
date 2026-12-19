import { choice, count, mm, when } from '../../fields';
import type { Check, Copy, Project, Values } from '../../types';

import { bladeCenters, crestProjection, stackHeight } from './accents';
import { hasHips } from './hip';
import { parapetHeight } from './parapet';
import { porticoHeight } from './portico';

const styles: Copy[] = [
  ['Moon pavilion', '月洞門樓閣'],
  ['Tudor cottage', '都鐸木屋'],
  ['Kyoto machiya', '京都町屋'],
  ['Modernist villa', '現代主義別墅'],
  ['American suburban', '美式郊區房'],
  ['American mansion', '美式莊園別墅'],
  ['Dutch canal house', '荷蘭運河屋'],
  ['Mediterranean arcade', '地中海拱廊宅'],
];

const setbacks = [0.1, 0, 0.025, 0.12, 0.04, 0, 0, 0.075];

export const sizes = [
  [64, 46, 26, 2, 7],
  [56, 42, 26, 2, 4],
  [70, 40, 25, 2, 5],
  [84, 44, 24, 2, 5],
  [86, 42, 29, 1, 4],
  [88, 42, 25, 2, 4],
  [44, 42, 32, 2, 3],
  [78, 40, 30, 1, 4],
].map(([width, depth, height, storeys, eave]) => ({ depth, eave, height, storeys, width }));

// Keep roof contacts on the contour grid before computing the assembled pose.
export const snap = (mm: number) => Math.round(mm * 100) / 100;

// Street elevation in millimetres, measured from the centre of the wall.
// Each segment carries one key at its midpoint on both gable walls.
export function suburbanSlopes(width: number, rise: number) {
  const points = [
    [-width / 2, 0],
    [-0.18 * width, rise],
    [0.14 * width, snap(rise * 0.26)],
    [width / 2, 0],
  ];

  return points.slice(1).map(([end, height], i) => {
    const [x, z] = points[i];
    const angle = Math.atan2(z - height, end - x);
    const length = Math.hypot(end - x, height - z);

    return { angle, length, x, z };
  });
}

export function roof({ depth, storeys, style, width }: Values) {
  const step = setbacks[style];
  const acrossStreet = [0, 2, 5, 7].includes(style);
  const topWidth = snap((acrossStreet ? depth : width) * (1 - step * (storeys - 1)));
  const topDepth = snap((acrossStreet ? width : depth) * (1 - step * (storeys - 1)));
  const rise = snap(topWidth * [0.29, 0.526, 0.185, 0, 0.24, 0.35, 0, 0.24][style]);
  const ridge = style === 4 ? -0.18 * topWidth : 0;
  const crown = style === 6 ? snap(width * 0.44) : 0;
  const slopes = style === 4 ? suburbanSlopes(topWidth, rise) : [];
  const pitch = (sign: number) =>
    slopes.length ? Math.abs(slopes[sign < 0 ? 0 : 1].angle) : Math.atan2(rise, topWidth / 2 - sign * ridge);

  return { acrossStreet, crown, pitch, ridge, rise, slopes, step, topDepth, topWidth };
}

// The hip panels sit over the last wall ring, after every setback.
export function hipRoof(v: Values) {
  const { topDepth, topWidth } = roof(v);
  const top = { ...v, depth: topWidth, width: topDepth };

  return hasHips(top) ? top : null;
}

export function pieceCount(v: Values) {
  const { storeys, style, width } = v;
  let blades = 0;

  if (style === 3) {
    for (let i = 1; i < storeys; i++) blades += bladeCenters(v, snap(width * (1 - setbacks[style] * i))).length;
  }

  // Roof, façade and approach pieces in addition to the wall rings.
  return (
    (hipRoof(v) ? (style === 7 ? 3 : 2) : 0) +
    blades +
    5 * storeys +
    [6, 6, 3, 6, 6, 9, 7, 5][style] +
    (style === 0 ? storeys - 1 : style === 2 ? 3 * (storeys - 1) : 0)
  );
}

export const check: Check = ({ depth, diameter, lighting, stock, storeys, style, width }) => {
  if (!lighting) return;

  // Maintain 2 mm of clearance inside each wall at the narrowest level.
  const interior = Math.min(depth, width) * (1 - setbacks[style] * (storeys - 1)) - 2 * stock;
  const limit = Math.floor((interior - 4 + 1e-6) * 10) / 10;

  if (diameter > limit) {
    return {
      key: 'diameter',
      message: [
        `Use an opening up to ${limit} mm to clear the top walls.`,
        `請將孔徑縮至 ${limit} mm 以下，避開頂樓牆板。`,
      ],
    };
  }
};

function sequence(v: Values): Copy[] {
  const { lighting, storeys, style } = v;
  const steps: Copy[] = [];

  if (style === 1 || style === 6) {
    steps.push([
      'Centre the relief door in the engraved entrance, hinges or panels out. Leave the top trim visible and the step clear. Glue the door to the wall before assembly.',
      '將立體門片對準正面牆的入口刻線置中黏合，鉸鏈或門板刻紋朝外，露出上方門框並避開踏階，再組裝牆身。',
    ]);
  }

  const porch: Copy = [
    'With the engraving up, slide the shade into the columns from behind. Support the lintel and outer posts. Seat the two feet in the front of the base before covering the porch. Leave the joints dry.',
    '遮簷雕刻面朝上，從後方插入柱廊。扶住橫樑與兩側立柱，趁上方還沒封閉，把兩支底榫插進底板前緣，先別上膠。',
  ];

  if (style !== 6 || storeys > 1) {
    steps.push([
      'Join the two fingered walls to the two notched walls, engraving out. Seat the four feet in the base.',
      '將兩片帶指榫的牆板扣入另外兩片牆板的側邊缺口，雕刻面朝外。四面牆的底榫一起插進底板。',
    ]);
  }

  if (style === 4) {
    steps.push([
      'Seat the porch feet in the base. Lower the sloping canopy onto the two tabs above the lintel, engraving up and the longer end toward the house.',
      '把門廊底榫插入底板，再將斜雨棚套入橫樑上方的雙榫。雕刻面朝上，長邊朝向屋內。',
    ]);
  }

  if (style === 7) steps.push(porch);

  if (storeys > 1 && style === 2) {
    steps.push([
      'Seat the two tapered awning supports in the projecting deck with the high ends against the house. Slide the rain roof over their sloping tabs.',
      '將兩片斜簷支架插入外伸樓板，高端朝屋內，再將遮雨棚沿斜榫裝上。',
    ]);
  }

  if (storeys > 1 && style === 0) {
    steps.push([
      'Insert each gallery eave in the outer pair of slots along the front of the deck, engraving forward.',
      '將各層簷板插入樓板前緣的外側雙榫孔，刻線朝街道。',
    ]);
  }

  if (storeys > 1) {
    steps.push(
      style === 6
        ? [
            'Seat each deck on the four upper tabs. Stop before fitting the top-storey walls.',
            '將樓板套上四個上榫，逐層組到頂樓的樓板，頂樓牆面先保留。',
          ]
        : [
            'Seat each deck on the four upper tabs. Insert the next wall ring in the centre slots.',
            '將樓板套上四個上榫，再把上一層牆組插入各邊中央榫孔。',
          ],
    );
  }

  if (style === 5) steps.push(porch);

  if (lighting) steps.push(['Check the light passage before closing the roof.', '封頂前確認照明孔上下貫通。']);

  if (style === 0) {
    steps.push([
      'Seat each curved fascia on the engraved roof face with its tips raised. Insert both feet together, perpendicular to the slope, with the fine line facing the street or rear. Fit the stepped crest into the second pair of slots near the front ridge.',
      '將弧形簷板放在屋頂雕刻面上，兩端翹起。雙榫垂直坡面一起壓入，細飾線分別朝街道和後方。將階形脊飾插入前坡靠近屋脊的另一對榫孔。',
    ]);
  }

  if (hipRoof(v) && style !== 5) {
    steps.push([
      'Lower each trapezoidal roof half vertically over the paired wall tabs. Seat the triangular hips on the end walls with the tile ribs facing out.',
      '兩片梯形屋面分別垂直套入前後牆的雙榫，再將三角斜屋面裝到兩側端牆，瓦紋朝外。',
    ]);

    if (style === 7) {
      steps.push([
        'After checking both roof keys, glue the narrow tile course over them. Align its rounded ends with the front gutter.',
        '確認前坡雙榫已入座，再把窄片瓦排黏在榫孔上方，圓瓦端對齊前簷。',
      ]);
    }
  } else if (hipRoof(v)) {
    steps.push([
      'Seat each trapezoidal roof half vertically over the wall tabs, chimney slots to the rear. Lower the triangular hips onto the end walls with the slate lines out.',
      '先將兩片梯形屋面垂直套入牆榫，煙囪孔朝後，再將左右三角斜屋面落在端牆上，瓦紋朝外。',
    ]);
  } else if (style === 4) {
    steps.push([
      'Fit each steep roof half onto the gable tabs, engraving out. The short panel without an overhang goes on the right of the ridge. Fit the shallow garage roof last, with its short end toward the joint.',
      '兩片陡坡屋頂雕刻面朝外，裝到山牆斜榫上。沒有外伸屋簷的短板位於屋脊右側。最後裝上較平緩的車庫屋頂，榫孔距板端較短的一側朝接縫。',
    ]);
  } else if (style === 6) {
    steps.push(
      [
        'Build the top floor separately. Join the back and sides in a U. Lower the roof slots onto the two rear tabs.',
        '頂層先在桌面上組裝。背牆和兩片側牆圍成 U 形，將屋頂榫孔從上方套入背牆雙榫。',
      ],
      [
        'Slide the stepped front onto both the roof tongues and the side fingers horizontally. Lower this complete unit onto its four feet.',
        '將階梯山牆水平推入，同時套住屋頂前榫和側牆指榫。整組對準四個底榫，垂直放下。',
      ],
      [
        'Insert both attic frames on the flat deck. Seat the slate panels over their pitched keys, with the longer overhang facing back.',
        '將兩片閣樓山架插入平頂板，斜榫套入兩片瓦頂，較長的出簷朝後。',
      ],
    );
  } else {
    steps.push(
      style === 3
        ? [
            'Fit the roof onto all four tabs with the long cantilever on the left. Insert the front and rear parapets, then the right return with the cap lines facing out. Drop the penthouse cap onto the upper pair of tabs.',
            '將平屋頂套入四個上榫，較長的懸挑朝左。先插上前後兩片女兒牆，再插上右側短牆，壓頂飾線朝外。把頂蓋對準上方兩榫壓下。',
          ]
        : [
            'Press each roof half onto its sloping tabs, engraving out. A V-shaped seam remains at the ridge.',
            '兩片屋頂雕刻朝外，分別套入斜榫，屋脊會留一道 V 形接縫。',
          ],
    );
  }

  if (style === 3 && storeys > 1) {
    steps.push([
      'Press the vertical sun blades into the front walls from the street. Slide the notches in the tallest blades around the projecting roof edge.',
      '從正面插入遮陽直柵。最長的直柵裝在頂層，讓缺口沿著外伸屋簷滑入。',
    ]);
  }

  if (style === 1 || style === 5) {
    steps.push([
      'Pair the chimney plies with their brick faces out. Press the two tongues together into each wide roof slot, perpendicular to the slope.',
      '煙囪兩片一組，磚紋朝外。雙榫併攏，垂直於屋頂坡面壓入寬榫孔。',
    ]);
  }

  steps.push([
    'Seat the doorstep in the projecting base tread, with the engraved line facing forward.',
    '將門階插入底板前方突出的踏面，刻線朝前。',
  ]);
  steps.push([
    'Check the fit and square the walls before bonding loose joints.',
    '確認試插順暢，校正牆角後再把鬆動的接點上膠固定。',
  ]);

  return steps;
}

export const project: Project = {
  check,
  description: [
    'Explore eight homes, from American porches to Kyoto screens and Dutch gables.',
    '八款建築，從美式郊區房、莊園別墅，到京都町屋與荷蘭運河屋。',
  ],
  feedback: (values) => {
    const { height, stock, storeys, style } = values;
    const { crown, pitch, rise } = roof(values);
    const assembled = +Math.max(
      (height + stock) * storeys +
        Math.max(
          crown,
          rise +
            stock * Math.cos(pitch(1)) +
            parapetHeight(values) +
            (style === 3 ? stock : style === 0 ? crestProjection(pitch(1)) : 0),
        ),
      style === 5 ? porticoHeight(values) : 0,
      stackHeight(values),
    ).toFixed(1);
    const pieces = pieceCount(values);

    return [`${pieces} pieces · Assembled height ${assembled} mm`, `共 ${pieces} 片，組裝後高 ${assembled} mm`];
  },
  fields: [
    choice('style', ['Architecture', '建築風格'], styles),
    mm('width', ['Ground floor width', '一樓寬度'], sizes[0].width, 44, 120),
    mm('depth', ['Ground floor depth', '一樓深度'], sizes[0].depth, 36, 100),
    mm('height', ['Wall height per floor', '每層牆高'], sizes[0].height, 24, 64),
    count('storeys', ['Storeys', '樓層數'], 2, 1, 3),
    mm('eave', ['Eave projection', '出簷長度'], sizes[0].eave, 2.5, 10),
    mm('stock', ['Material thickness', '板材厚度'], 3, 1.5, 4),
    mm('fit', ['Slot adjustment', '榫孔調整'], 0, -0.2, 0.3, 0.05),
    choice(
      'lighting',
      ['Lighting', '照明'],
      [
        ['Solid base', '實心底板'],
        ['LED passage', 'LED 貫穿孔'],
      ],
    ),
    ...when((v) => !!v.lighting, mm('diameter', ['Opening diameter', '開孔直徑'], 14, 6, 48)),
  ],
  id: 'G56',
  instructions: (values) => {
    const { fit, stock } = values;

    return [
      [
        `Test a 6 mm foot and its ${+(6 + fit).toFixed(2)} × ${+(stock + fit).toFixed(2)} mm slot on scrap using the same cut settings.`,
        `用相同切割設定在邊料上試切 6 mm 底榫與 ${+(6 + fit).toFixed(2)} × ${+(stock + fit).toFixed(2)} mm 榫孔，先試插。`,
      ],
      [
        'With uncompensated kerf k, expect the slot adjustment plus k across the sheet thickness and plus 2k along the tab.',
        '若未補償切縫寬度 k，板厚方向的間隙約為榫孔調整值加 k，榫頭寬度方向則加 2k。',
      ],
      [
        'Negative adjustments tighten the fit. If a tab binds, increase the adjustment and retest. Never force it.',
        '負值會縮緊榫孔。若榫頭卡住，請調高數值再試切，切勿硬壓。',
      ],
      ...sequence(values),
    ];
  },
  keywords:
    'architecture building tower house miniature model village east west traditional modern japan pagoda tudor 房子模型 建築 樓閣 東方 西方 古代 現代 別墅 木屋 京都 日式 美式郊區房 美國 美式別墅 莊園 荷蘭 運河屋 町屋 地中海 拱廊 american suburban garage craftsman mansion colonial dutch canal townhouse mediterranean loggia',
  name: ['Architectural models', '房子模型'],
  styleSizes: sizes,
  tip: [
    'Never force a tight tab. Square the walls and glue loose joints.',
    '請勿硬壓榫頭。校正牆角後，將鬆動的接合處上膠固定。',
  ],
  variantName: ({ style }) => styles[style],
};
