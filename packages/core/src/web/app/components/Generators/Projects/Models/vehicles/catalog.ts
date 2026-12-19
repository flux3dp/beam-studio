import { choice, mm, when } from '../../fields';
import type { Copy, Project, Values } from '../../types';

import { coach } from './coach';
import { laminatedArea, laminatedCount } from './laminated';
import { mudguards } from './mudguards';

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
  const roofStart = Math.round(length * [0.32, 0.4, 0, 0.25, 0.24, 0.045, 0.18, 0, 0.16, 0.045, 0, 0.15][style]);
  const roofEnd = Math.round(length * [0.6, 0.66, 0.82, 0.65, 0.64, 0.6, 0.51, 0.745, 0.69, 0.65, 0.96, 0.61][style]);

  const crown = style === 8 ? 3 : 0;
  const cab =
    style === 5 || style === 9
      ? { left: roofEnd, right: Math.round(length * 0.82), tab: Math.round(length * 0.72), y: style === 5 ? 9 : 6 }
      : undefined;
  const beacon = style === 4 || !!cab;

  return {
    beacon,
    cab,
    crown,
    height: style === 6 ? 52 : stock + [39, 44, 51, 45, 43, 55, 0, 48, 47, 53, 51, 41][style],
    roofEnd,
    roofStart,
  };
};

const equipmentCount = (style: number) => [1, 1, 5, 2, 2, 2, 1, 1, 3, 5, 6, 5][style];

export const vehicleCount = (v: Values) =>
  v.style === 6
    ? v.construction
      ? 19
      : 20
    : v.construction
      ? laminatedCount(v) + mudguards(v).count
      : 14 +
        mudguards(v).count +
        equipmentCount(v.style) +
        Number(!!dimensions(v).cab) +
        coach(v, dimensions(v)).panels.length;
export const bodyWidth = ({ construction, stock, width }: Values) => (construction ? 6 * stock : width);

const mmText = (n: number) => Number(n.toFixed(2));
const dowelLength = (values: Values) => mmText(bodyWidth(values) + 4 * values.stock + 1);

function coverSteps(style: number): Copy[] {
  const decks = [0, 3, 4].includes(style);
  const cab = [5, 9].includes(style);
  const tips: Copy[] = [
    [
      'With the frame square, dry-fit each cover straight onto its pair of raised side tabs. Keep engraving outside. The wipers sit at the base of the front window.',
      '車身校正方正後，將封板兩邊的缺口對準側板凸榫，垂直於各自的斜面試套。雕刻面朝外，雨刷在前擋風窗下緣。',
    ],
  ];

  if (cab) {
    tips.push([
      'Fit the bonnet in front of the cab. Fit the tall double doors at the rear and the grille at the nose.',
      '前蓋裝在駕駛艙前方，高的雙門板裝在車尾，水箱護罩朝車頭。',
    ]);
  } else {
    tips.push([
      `Fit the rear window with the brake light up. ${decks ? 'Match the bonnet and rear deck to their slopes.' : style === 1 ? 'Fit the bonnet and leave the cargo bed open.' : [2, 10].includes(style) ? 'The glazing runs down to the fascia.' : 'Fit the short bonnet in front of the windshield.'} Seat both fascia panels with the bumpers down.`,
      `後擋風窗的煞車燈朝上。${decks ? '將前引擎蓋和後廂蓋分別貼合對應斜面。' : style === 1 ? '裝上前蓋，後貨斗保留開口。' : [2, 10].includes(style) ? '窗框直接銜接端面板。' : '裝上前擋風窗前方的短車蓋。'}前後面板的保險桿朝下。`,
    ]);
  }

  tips.push([
    'Check all shoulders sit flush, then glue the tabs. Keep glue away from the bores.',
    '確認所有榫肩貼合後再點膠，軸孔內不要沾膠。',
  ]);

  return tips;
}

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
      `2 dowels · ${size} · ${length - 2 * inset} mm wheelbase · ${mmText(bodyWidth(v))} mm body · ${mmText(length + 2 * v.stock)} mm overall`,
      `圓棒 2 支 · ${size} · 軸距 ${length - 2 * inset} mm · 車寬 ${mmText(bodyWidth(v))} mm · 全長 ${mmText(length + 2 * v.stock)} mm`,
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
    mm('length', ['Chassis length', '底盤長度'], 110, 92, 160, 1),
    ...when(
      ({ construction }) => !construction,
      mm('width', ['Outside body width', '車身外寬'], 38, 34, 64, 1),
      mm('fit', ['Extra slot clearance', '榫槽額外間隙'], 0, 0, 0.25, 0.05),
    ),
    mm('inset', ['Axle inset from chassis ends', '前後軸距底盤端點'], 22, 18, 24, 1),
    mm('wheel', ['Wheel diameter', '車輪直徑'], 30, 24, 38, 1),
    choice(
      'rim',
      ['Wheel design', '輪圈造型'],
      [
        ['Spokes', '輻條'],
        ['Rally', '拉力賽'],
        ['Plain', '素面'],
        ['Open spokes', '鏤空輻條'],
      ],
      3,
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
    const guards = mudguards(v);
    const shellGuards = mudguards({ ...v, construction: 0 });
    const laminated = laminatedArea(v, true);
    const covers = style === 6 ? [] : coach(v, dimensions(v)).panels;
    const seatH = style === 10 ? 22 : Math.min(14, height - 20 - 2 * stock - (cab?.y ?? 0));
    const span = width - 2 * stock - 2;
    const run = roofEnd - roofStart - 4;
    const capWidth = 2 * Math.min(8, width / 2 - 1.5 * stock - 3) + stock + 6;
    const roofArea =
      style === 2
        ? run * 22 + 2 * Math.min(32, span - 4) * (5 + 2 * stock) + 14 * (9 + stock)
        : style === 3
          ? 24 * (10 + stock)
          : style === 8
            ? 2 * run * (9 + stock)
            : style === 9
              ? run * (2 * (12 + 2 * stock) + capWidth)
              : style === 10
                ? 30 * (2 * (5 + 2 * stock) + capWidth)
                : style === 11
                  ? Math.min(32, span) * (7.5 + stock) + 16 * (width + 2) + 2 * 21 * (9 + 2 * stock)
                  : 0;
    const extra =
      (style === 6 ? (span - 2) * (22 + stock) : (span - 2) * (seatH + stock) * (style === 10 ? 3 : 1)) +
      (beacon ? span * (8 + stock) : 0) +
      (cab ? (cab.right - cab.left) * width : 0) +
      roofArea;
    const bridges = 4 + Number(!!cab) + equipmentCount(style) + covers.length;
    const shell = Math.ceil(
      (2 * (length + (style === 6 ? 0 : 2 * stock)) * (height + crown) +
        width * (length + roofEnd - roofStart + 28 + covers.reduce((a, p) => a + p.run, 0)) +
        extra +
        shellGuards.area) /
        100,
    );

    return [
      [
        `Prepare two Ø${axle} × ${dowelLength(v)} mm dowels. Test on scrap without extra kerf compensation. The dowels should spin in the body and fit snugly in the wheels.`,
        `準備兩支 Ø${axle} × ${dowelLength(v)} mm 圓棒。用廢料試切，勿重複補償切縫。確認圓棒在車身孔內能自由轉動，與輪孔緊密貼合。`,
      ],
      [
        `Body blanks before nesting, excluding wheels and tools · ${construction ? (style === 6 ? '6 layers' : '6 layers + 2 end plates') : `2 sides + ${bridges} keyed panels`}${guards.count ? ' + 4 fenders' : ''} · shell ≈ ${shell} cm² at ${construction ? 'default ' : ''}${width} mm width, layered ≈ ${laminated} cm².`,
        `車身毛料估算（不含輪組與機具）· ${construction ? (style === 6 ? '6 層側板' : '6 層側板＋2 片端板') : `2 片側板＋${bridges} 片榫接板`}${guards.count ? '＋4 片輪拱' : ''} · 中空（${construction ? '預設' : ''}寬 ${width} mm）約 ${shell} cm²，疊層約 ${laminated} cm²。`,
      ],
      ...(construction
        ? [
            [
              'Align the axle holes and glue the six body layers with engraving facing out. Remove the dowels before the glue sets.',
              '穿入圓棒對齊軸孔，雕刻面朝外，黏合六層車身。膠乾前抽出圓棒。',
            ] as const,
            ...([3, 4].includes(style)
              ? [
                  [
                    'Pair the two raised centre layers with the roof sign faces pointing out. Add two flat layers to each side.',
                    '將有頂牌的兩片放在正中間，頂牌雕刻面分別朝外，兩側再各疊兩片平頂車身。',
                  ] as const,
                ]
              : []),
            ...(style === 6
              ? []
              : [
                  [
                    `Keep the cabin and window openings clear. Centre the grille and tail panels across the six layers, bumpers down. Glue their lower edges ${mmText((2 * length) / 110)} mm above the chassis base. Finished length is ${mmText(length + 2 * stock)} mm.`,
                    `保持座艙與窗孔暢通。將前後端板對齊六層車身置中貼合，保險桿朝下，底緣高於底盤下緣 ${mmText((2 * length) / 110)} mm。含端板車長為 ${mmText(length + 2 * stock)} mm。`,
                  ] as const,
                ]),
          ]
        : [
            [
              `Test a ${mmText(stock + fit)} mm slot. With kerf, expect ${mmText(fit + kerf)} mm across and ${mmText(fit + 2 * kerf)} mm along each tab. If loose, reduce the extra clearance or shim the joint.`,
              `試切 ${mmText(stock + fit)} mm 榫槽。含切縫後，板厚方向約留 ${mmText(fit + kerf)} mm，榫長方向約留 ${mmText(fit + 2 * kerf)} mm。太鬆時請減少額外間隙或加薄墊片。`,
            ] as const,
            ...(style === 10
              ? [
                  [
                    'Insert the three seat backs in the paired floor slots. Point the ribs forward and the raised headrests up.',
                    '將三片椅背分別插入底板上的三對榫槽。椅背刻紋朝車頭，頭枕朝上。',
                  ] as const,
                ]
              : style === 6
                ? [
                    [
                      'Insert the seat into the two floor slots facing forward.',
                      '將椅背雙榫插入底板的兩個榫槽，椅面朝車頭。',
                    ] as const,
                  ]
                : [
                    [
                      'Before fitting the sides, press the backrest into the floor with both rounded corners up.',
                      '先將椅背雙榫插入底板，圓角朝上，側板先不要裝。',
                    ] as const,
                  ]),
            ...(style === 2
              ? [
                  [
                    'Seat the two racks across the roof. Fit the board over the top tabs, pointed nose forward. Insert the fin at the tail with its tip swept back.',
                    '將兩片橫架插入車頂，衝浪板尖端朝前套上橫架頂榫，再將尾鰭插入板尾，鰭尖朝後。',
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
            ...(style === 10
              ? [
                  [
                    'Insert both air conditioner side panels into the roof. Fit the grille over the four upper tabs with the vents facing up.',
                    '將兩片冷氣機側板插入車頂，再將通風格柵朝上套入四個頂榫。',
                  ] as const,
                ]
              : []),
            ...(style === 9
              ? [
                  [
                    'Fit the two triangular ladder trusses into the four rear roof slots. Lower the rung panel onto the four upper tabs.',
                    '將兩片三角桁架插入後車廂頂板的四個榫槽，再將梯級板套上四個頂榫。',
                  ] as const,
                ]
              : []),
            ...(style === 11
              ? [
                  [
                    'Slot both wing mounts into the roof, leaning toward the tail. Lower the wing onto the upper tabs with the stripes up. Fit both feet of the four-lamp bar into the bonnet with the lenses facing forward.',
                    '將兩片尾翼支架向車尾傾斜插入車頂，尾翼條紋朝上套入兩個頂榫。將四聯燈雙榫裝進引擎蓋，燈面朝前。',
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
              'Lay one side engraving down. Fit the floor and roof with engraving up when the car stands upright. Seat the narrow end braces below the floor, engraving out.',
              '將一片側板雕刻面朝下。插入底板和車頂，兩片的雕刻面都朝車頂方向。再將兩片較窄的前後支撐板插在底板下方，雕刻面朝外。',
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
              style === 6
                ? 'Press the other side onto the matching tabs. Check the axles turn and the frame is square, then secure the joints with a drop of glue.'
                : 'Press the other side onto the matching tabs. Check the axles turn and the frame is square. Leave the joints dry until all covers fit.',
              style === 6
                ? '將另一片側板對準所有榫頭壓入。確認車軸可轉動且車身方正，再於榫接處點膠固定。'
                : '將另一片側板對準榫頭壓入，確認車軸能轉動且車身方正。先試套所有封板，暫不上膠。',
            ] as const,
            ...(style === 6 ? [] : coverSteps(style)),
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
        style === 6
          ? 'Center and glue one spacer to the back of each wheel. Slide the dowels through the dry body.'
          : 'Centre the slightly smaller tyre disc behind each engraved wheel and glue them together. Slide the dowels through the dry body.',
        style === 6
          ? '在每個車輪背面對準圓心黏上一片墊圈。車身乾燥後穿入圓棒。'
          : '將直徑略小的內輪片對準圓心，黏在每個車輪雕刻面的背側。車身乾燥後穿入圓棒。',
      ],
      ...(guards.count
        ? [
            [
              'Dry-fit a wheel as a centring guide. Glue only the four curved fenders to the sides, with a uniform 1.5 mm radial gap above each tyre. Remove the wheels until dry.',
              '用車輪試套定位，將四片輪拱黏在車身兩側。輪拱內側與輪胎之間均勻留出 1.5 mm，取下車輪等待膠乾。',
            ] as const,
          ]
        : []),
      [
        'Glue only the wheels to the dowel ends, flush with the rims. Use a removable 0.5 mm shim between each wheel assembly and the body. Remove the shims once dry and test on a level surface.',
        '只將車輪黏在圓棒兩端，棒端與輪面齊平。在兩側輪組與車身間各墊一片 0.5 mm 薄片，膠乾後抽出薄片，再於平面試推。',
      ],
    ];
  },
  keywords:
    'rolling vehicles cars coupe pickup truck van camper taxi wheels toy 車子模型 汽車 卡車 可動 輪胎 跑車 皮卡 露營車 計程車 police patrol ambulance rescue excavator digger cargo passenger van minivan suv sport utility fire engine bus rally hatchback 警車 巡邏 救護車 挖土機 挖掘機 怪手 箱型車 廂型車 客運 貨運 休旅車 越野車 消防車 公車 巴士 拉力賽 掀背車',
  name: ['Rolling vehicles', '可動車子模型'],
  tip: [
    'The preview shows optional hand painting. Bores include kerf compensation. Keep glue out of the axle holes.',
    '預覽含手工上色示意。軸孔已補償切縫，請勿重複補償或在孔內上膠。',
  ],
  variantName: ({ passenger, style }) =>
    style === 7 ? (passenger ? ['Passenger van', '客運廂型車'] : ['Cargo van', '貨運廂型車']) : styles[style],
};
