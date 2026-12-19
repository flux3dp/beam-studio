import { choice, count, mm, when } from '../../fields';
import type { Check, Copy, Project, Values } from '../../types';

const styles: Copy[] = [
  ['Moon pavilion', '月洞門樓閣'],
  ['Tudor cottage', '都鐸木屋'],
  ['Kyoto screens', '京都格柵宅'],
  ['Modernist villa', '現代主義別墅'],
];

const setbacks = [0.1, 0.035, 0.065, 0.12];

// Keep roof contacts on the contour grid before computing the assembled pose.
export const snap = (mm: number) => Math.round(mm * 100) / 100;

export function roof({ storeys, style, width }: Values) {
  const step = setbacks[style];
  const topWidth = snap(width * (1 - step * (storeys - 1)));
  const rise = snap(topWidth * [0.21, 0.45, 0, 0][style]);
  const angle = Math.atan2(rise, topWidth / 2);

  return { angle, rise, step, topWidth };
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

export const project: Project = {
  check,
  description: [
    'Stack a pavilion, timber cottage or modern retreat, floor by floor.',
    '從古典樓閣、歐式木屋到現代住宅，逐層搭出自己的房子。',
  ],
  feedback: (values) => {
    const { height, stock, storeys, style } = values;
    const { angle, rise } = roof(values);
    const assembled = +((height + stock) * storeys + rise + stock * Math.cos(angle)).toFixed(1);
    const pieces = 5 * storeys + (style < 2 ? 2 : 1);

    return [`${pieces} pieces · Assembled height ${assembled} mm`, `共 ${pieces} 片，組裝後高 ${assembled} mm`];
  },
  fields: [
    choice('style', ['Architecture', '建築風格'], styles),
    mm('width', ['Ground floor width', '一樓寬度'], 52, 44, 120),
    mm('depth', ['Ground floor depth', '一樓深度'], 40, 36, 100),
    mm('height', ['Wall height per floor', '每層牆高'], 28, 24, 64),
    count('storeys', ['Storeys', '樓層數'], 2, 1, 3),
    mm('eave', ['Eave projection', '出簷長度'], 5, 2.5, 10),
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
  instructions: ({ fit, lighting, stock, storeys, style }) => [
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
    [
      'Join the side fingers to the end notches, engraving out. Press all four feet into the base.',
      '將側牆的指榫扣入前後牆缺口，雕刻面朝外。四面牆的底榫一起插入底板。',
    ],
    ...(storeys > 1
      ? [
          [
            'Seat each deck on the four upper tabs. Insert the next wall ring in the centre slots.',
            '將樓板套上四個上榫，再把上一層牆組插入各邊中央榫孔。',
          ] as const,
        ]
      : []),
    ...(lighting
      ? [
          [
            'Check that the LED openings line up before attaching the roof.',
            '安裝屋頂前，先確認各層的 LED 開孔對齊。',
          ] as const,
        ]
      : []),
    style < 2
      ? [
          'Press each roof half onto the sloping gable tabs. A V-shaped seam remains at the ridge.',
          '將兩片屋頂分別套入山牆斜榫，屋脊會留下一道 V 形接縫。',
        ]
      : ['Press the roof onto the four upper tabs, engraving up.', '屋頂雕刻面朝上，套入四個上榫。'],
    ['Square the walls, then glue any joints that slide freely.', '確認牆角成直角後，將會自由滑動的接合處上膠固定。'],
  ],
  keywords:
    'architecture building tower house miniature model village east west traditional modern japan pagoda tudor 房子模型 建築 樓閣 東方 西方 古代 現代 別墅 木屋 京都 日式',
  name: ['Architectural models', '房子模型'],
  tip: [
    'Never force a tight tab. Square the walls and glue loose joints.',
    '請勿硬壓榫頭。校正牆角後，將鬆動的接合處上膠固定。',
  ],
  variantName: ({ style }) => styles[style],
};
