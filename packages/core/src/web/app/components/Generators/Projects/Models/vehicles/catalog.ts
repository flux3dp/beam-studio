import { choice, mm, when } from '../../fields';
import type { Copy, Project, Values } from '../../types';

import { laminatedHeights } from './profiles';

const styles: Copy[] = [
  ['Sport coupe', '雙門跑車'],
  ['Farm pickup', '農場皮卡'],
  ['Surf camper', '衝浪露營車'],
  ['City taxi', '城市計程車'],
  ['Police car', '巡邏警車'],
  ['Ambulance', '救護車'],
  ['Excavator', '輪式挖土機'],
  ['Van', '廂型車'],
  ['SUV', '休旅車'],
  ['Fire engine', '消防車'],
  ['City bus', '市區公車'],
  ['Rally hatch', '拉力掀背車'],
];

export const dimensions = ({ length, stock, style }: Values) => {
  const roofStart = Math.round(
    length * [0.32, 0.4, 0.06, 0.25, 0.24, 0.045, 0.18, 0.07, 0.16, 0.045, 0.05, 0.15][style],
  );
  const roofEnd = Math.round(length * [0.6, 0.66, 0.82, 0.65, 0.64, 0.6, 0.51, 0.745, 0.69, 0.65, 0.88, 0.61][style]);

  const crown = style === 8 ? 3 : 0;
  const cab =
    style === 5 || style === 9
      ? { left: roofEnd, right: Math.round(length * 0.846), tab: Math.round(length * 0.72), y: style === 5 ? 9 : 6 }
      : undefined;
  const beacon = style === 4 || !!cab;

  return {
    beacon,
    cab,
    crown,
    height: style === 6 ? 48 : stock + [39, 44, 51, 45, 43, 55, 0, 48, 47, 53, 51, 41][style],
    roofEnd,
    roofStart,
  };
};

const equipmentCount = (style: number) => [1, 1, 2, 2, 2, 2, 0, 1, 3, 3, 1, 2][style];

export const vehicleCount = ({ construction, style }: Values) =>
  style === 6 ? 19 : construction ? 14 : 14 + equipmentCount(style) + Number(style === 5 || style === 9);
export const bodyWidth = ({ construction, stock, width }: Values) => (construction ? 6 * stock : width);

const mmText = (n: number) => Number(n.toFixed(2));
const dowelLength = (values: Values) => mmText(bodyWidth(values) + 4 * values.stock + 1);

export const project: Project = {
  description: [
    'Build 12 rolling vehicles, including a police car, an ambulance and an excavator with a pivoting bucket.',
    '12 款可動車，從警車、救護車、廂型車、休旅車到可轉動鏟斗的挖土機。',
  ],
  feedback: (v) => {
    const { axle, inset, length } = v;
    const size = `Ø${axle} × ${dowelLength(v)} mm`;

    if (v.style === 6) {
      return [
        `2 axles · ${size} + 2 pivot pins · ${length - 2 * inset} mm wheelbase`,
        `輪軸 2 支 · ${size}＋轉軸 2 支 · 軸距 ${length - 2 * inset} mm`,
      ];
    }

    return [
      `2 dowels · ${size} · ${length - 2 * inset} mm wheelbase · ${mmText(bodyWidth(v))} mm body`,
      `圓棒 2 支 · ${size} · 軸距 ${length - 2 * inset} mm · 車寬 ${mmText(bodyWidth(v))} mm`,
    ];
  },
  fields: [
    choice('style', ['Vehicle', '車型'], styles),
    choice(
      'construction',
      ['Body construction', '車身結構'],
      [
        ['Tab-and-slot shell', '榫接中空車身'],
        ['Laminated layers', '板材疊層'],
      ],
    ),
    ...when(
      ({ style }) => style === 6,
      { ...mm('boom', ['Boom angle', '動臂角度'], 8, 0, 45, 1), unit: '°' },
      { ...mm('bucket', ['Bucket tilt', '鏟斗角度'], 0, -20, 20, 1), unit: '°' },
    ),
    ...when(
      ({ style }) => style === 7,
      choice(
        'passenger',
        ['Van layout', '廂型車配置'],
        [
          ['Cargo', '貨運'],
          ['Passenger', '客運'],
        ],
      ),
    ),
    mm('length', ['Body length', '車身長度'], 110, 92, 160, 1),
    ...when(
      ({ construction }) => !construction,
      mm('width', ['Outside body width', '車身外寬'], 38, 34, 64, 1),
      mm('fit', ['Extra slot clearance', '榫槽額外間隙'], 0, 0, 0.25, 0.05),
    ),
    mm('inset', ['Axle inset from each end', '前後軸距車端'], 22, 18, 24, 1),
    mm('wheel', ['Wheel diameter', '車輪直徑'], 30, 24, 38, 1),
    choice(
      'rim',
      ['Wheel engraving', '輪圈雕刻'],
      [
        ['Spokes', '輻條'],
        ['Rally', '拉力賽'],
        ['Plain', '素面'],
      ],
    ),
    mm('axle', ['Dowel diameter', '圓棒直徑'], 3, 2, 5),
    mm('play', ['Bore clearance (diameter)', '軸孔間隙（直徑差）'], 0.4, 0.2, 0.8, 0.05),
    mm('stock', ['Sheet thickness', '板材厚度'], 3, 2, 6),
    mm('kerf', ['Measured kerf', '實測切縫寬'], 0.15, 0, 0.4, 0.05),
  ],
  id: 'G55',
  instructions: (v) => {
    const { axle, construction, fit, kerf, length, stock, style, width } = v;
    const { beacon, cab, crown, height, roofEnd, roofStart } = dimensions(v);
    const laminated = Math.ceil(
      (6 * length * (style === 6 ? 48 : (laminatedHeights[style] * length) / 110)) / 100 - 1e-7,
    );
    const seatH = Math.min(14, height - 20 - 2 * stock - (cab?.y ?? 0));
    const span = width - 2 * stock - 2;
    const run = roofEnd - roofStart - 4;
    const roofArea =
      style === 2
        ? run * (13 + stock)
        : style === 3
          ? 24 * (10 + stock)
          : style === 8
            ? 2 * run * (9 + stock)
            : style === 9
              ? run * (10.8 + stock)
              : style === 11
                ? span * (8 + stock)
                : 0;
    const extra =
      (style === 6 ? 0 : (span - 2) * (seatH + stock)) +
      (beacon ? span * (8 + stock) : 0) +
      (cab ? (cab.right - cab.left) * width : 0) +
      roofArea;
    const bridges = 4 + Number(!!cab) + equipmentCount(style);
    const shell = Math.ceil(
      (2 * length * (height + crown) + width * (length + roofEnd - roofStart + 28) + extra) / 100,
    );

    return [
      [
        `Prepare two Ø${axle} × ${dowelLength(v)} mm dowels. Test on scrap without extra kerf compensation. The dowels should spin in the body and fit snugly in the wheels.`,
        `準備兩支 Ø${axle} × ${dowelLength(v)} mm 圓棒。用廢料試切，勿重複補償切縫。確認圓棒在車身孔內能自由轉動，與輪孔緊密貼合。`,
      ],
      [
        `Body blanks before nesting, excluding wheels and tools · ${construction ? '6 layers' : `2 sides + ${bridges} keyed panels`} · shell ≈ ${shell} cm² at ${construction ? 'default ' : ''}${width} mm width, layered ≈ ${laminated} cm².`,
        `車身毛料估算（不含輪組與機具）· ${construction ? '6 層側板' : `2 片側板＋${bridges} 片榫接板`} · 中空（${construction ? '預設' : ''}寬 ${width} mm）約 ${shell} cm²，疊層約 ${laminated} cm²。`,
      ],
      ...(construction
        ? [
            [
              'Align the axle holes and glue the six body layers with engraving facing out. Remove the dowels before the glue sets.',
              '穿入圓棒對齊軸孔，雕刻面朝外，黏合六層車身。膠乾前抽出圓棒。',
            ] as const,
          ]
        : [
            [
              `Test a ${mmText(stock + fit)} mm slot. With kerf, expect ${mmText(fit + kerf)} mm across and ${mmText(fit + 2 * kerf)} mm along each tab. If loose, reduce the extra clearance or shim the joint.`,
              `試切 ${mmText(stock + fit)} mm 榫槽。含切縫後，板厚方向約留 ${mmText(fit + kerf)} mm，榫長方向約留 ${mmText(fit + 2 * kerf)} mm。太鬆時請減少額外間隙或加薄墊片。`,
            ] as const,
            ...(style === 6
              ? []
              : [
                  [
                    'Before fitting the sides, press the backrest into the floor with both rounded corners up.',
                    '先將椅背雙榫插入底板，圓角朝上，側板先不要裝。',
                  ] as const,
                ]),
            ...(style === 2
              ? [
                  [
                    'Seat the surfboard in the roof slots with the fin toward the tail.',
                    '將衝浪板插入車頂雙槽，尾鰭朝車尾。',
                  ] as const,
                ]
              : []),
            ...(style === 3
              ? [
                  [
                    'Seat the TAXI sign in the two roof slots, lettering facing out.',
                    '將 TAXI 燈牌插入車頂雙槽，字面朝外。',
                  ] as const,
                ]
              : []),
            ...(style === 8
              ? [
                  [
                    'Press both luggage rails into the paired slots along each roof edge.',
                    '將兩側行李架分別插入車頂兩邊的雙槽。',
                  ] as const,
                ]
              : []),
            ...(style === 9
              ? [
                  [
                    'Press the ladder into the two slots on the long rear roof.',
                    '將雲梯雙榫插入較長的後車廂頂板。',
                  ] as const,
                ]
              : []),
            ...(style === 11
              ? [
                  [
                    'Fit the rear wing across the rear end of the roof, above the tail.',
                    '將尾翼雙榫橫向插入車頂靠近車尾的榫槽。',
                  ] as const,
                ]
              : []),
            ...(beacon
              ? [
                  [
                    'Insert the light bar in the cab roof with the lenses facing forward. Seat both shoulders against the roof.',
                    '將警示燈條的雙榫插入駕駛艙頂，燈面朝前，榫肩貼齊頂板。',
                  ] as const,
                ]
              : []),
            [
              'Lay one side engraving down. Fit the floor and roof with engraving up when the car stands upright. Fit the end panels with lights facing out.',
              '將一片側板雕刻面朝下。插入底板和車頂，兩片的雕刻面都朝車頂方向。再裝前後端板，車燈朝外。',
            ] as const,
            ...(cab
              ? [
                  [
                    'Fit the shorter cab roof to the lower slots in front of the equipment box.',
                    '把較短的駕駛艙頂板對準後車廂前方的低階榫槽。',
                  ] as const,
                ]
              : []),
            [
              'Press the other side onto the matching tabs. Check the axles turn and the frame is square, then secure the joints with a drop of glue.',
              '將另一片側板對準所有榫頭壓入。確認車軸可轉動且車身方正，再於榫接處點膠固定。',
            ] as const,
          ]),
      ...(style === 6
        ? [
            [
              `Slide a Ø${axle} × ${mmText(bodyWidth(v) + 2 * stock + 1)} mm pin through the shoulder. Glue the raised arms flush to its ends. Leave 0.5 mm free per side.`,
              `將 Ø${axle} × ${mmText(bodyWidth(v) + 2 * stock + 1)} mm 轉軸穿過車身上方支點。動臂彎角朝上，兩端與棒端齊平點膠，每側留 0.5 mm。`,
            ] as const,
            [
              `Pass a Ø${axle} × ${mmText(bodyWidth(v) + 4 * stock + 2)} mm pin through the arm tips. Fit the blade into the bucket sides with its lip toward the cab. The drawn 0.1 mm clearance gives about ${mmText(0.1 + kerf)} mm across and ${mmText(0.1 + 2 * kerf)} mm along each tab after cutting.`,
              `將 Ø${axle} × ${mmText(bodyWidth(v) + 4 * stock + 2)} mm 轉軸穿過臂尖，鏟刃朝駕駛艙，將底片雙榫插入鏟斗側板。圖面留 0.1 mm，實切後板厚方向約留 ${mmText(0.1 + kerf)} mm，榫長方向約留 ${mmText(0.1 + 2 * kerf)} mm。`,
            ] as const,
            [
              'Glue the blade tabs and pin ends to the bucket sides only. Leave 0.5 mm per side. The joints swing freely. Hold the arm and bucket to pose.',
              '只固定鏟斗側板上的底片榫頭與棒端，每側留 0.5 mm。轉軸自由活動，展示時以手扶住動臂與鏟斗。',
            ] as const,
          ]
        : []),
      [
        'Center and glue one spacer to the back of each wheel. Slide the dowels through the dry body.',
        '在每個車輪背面對準圓心黏上一片墊圈。車身乾燥後穿入圓棒。',
      ],
      [
        'Glue only the wheels to the dowel ends, flush with the rims. Leave 0.5 mm between each spacer and body. Let dry and test on a level surface.',
        '只將車輪黏在圓棒兩端，棒端與輪面齊平。墊圈與車身各留 0.5 mm，乾燥後在平面試推。',
      ],
    ];
  },
  keywords:
    'rolling vehicles cars coupe pickup truck van camper taxi wheels toy 車子模型 汽車 卡車 可動 輪胎 跑車 皮卡 露營車 計程車 police patrol ambulance rescue excavator digger cargo passenger van minivan suv sport utility fire engine bus rally hatchback 警車 巡邏 救護車 挖土機 挖掘機 怪手 箱型車 廂型車 客運 貨運 休旅車 越野車 消防車 公車 巴士 拉力賽 掀背車',
  name: ['Rolling vehicles', '可動車子模型'],
  tip: [
    'Bores already include kerf compensation. Keep glue out of the axle holes.',
    '軸孔已補償切縫，請勿重複補償。車身軸孔內請勿上膠。',
  ],
  variantName: ({ passenger, style }) =>
    style === 7 ? (passenger ? ['Passenger van', '客運廂型車'] : ['Cargo van', '貨運廂型車']) : styles[style],
};
