import { choice, mm, when } from '../../fields';
import type { Copy, Project, Values } from '../../types';

const styles: Copy[] = [
  ['Sport coupe', '雙門跑車'],
  ['Farm pickup', '農場皮卡'],
  ['Surf camper', '衝浪露營車'],
  ['City taxi', '城市計程車'],
];

export const dimensions = ({ length, stock, style }: Values) => {
  const roofStart = Math.round(length * [0.32, 0.4, 0.06, 0.25][style]);
  const roofEnd = Math.round(length * [0.6, 0.66, 0.82, 0.65][style]);

  return { height: stock + [39, 44, 51, 45][style], roofEnd, roofStart };
};

export const bodyWidth = ({ construction, stock, width }: Values) => (construction ? 6 * stock : width);

const mmText = (n: number) => Number(n.toFixed(2));
const dowelLength = (values: Values) => mmText(bodyWidth(values) + 4 * values.stock + 1);

export const project: Project = {
  description: [
    'Build a coupe, pickup, camper or taxi with spinning wheels and engraved trim.',
    '製作雙門跑車、皮卡、露營車或計程車，搭配可轉動車輪與雕刻飾紋。',
  ],
  feedback: (v) => {
    const { axle, inset, length } = v;
    const size = `Ø${axle} × ${dowelLength(v)} mm`;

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
    const { height, roofEnd, roofStart } = dimensions(v);
    const laminated = Math.ceil((6 * length * length * [36, 43, 49, 44][style]) / 11000);
    const shell = Math.ceil((2 * length * height + width * (length + roofEnd - roofStart + 28)) / 100);

    return [
      [
        `Prepare two Ø${axle} × ${dowelLength(v)} mm dowels. Test on scrap without extra kerf compensation. The dowels should spin in the body and fit snugly in the wheels.`,
        `準備兩支 Ø${axle} × ${dowelLength(v)} mm 圓棒。用廢料試切，勿重複補償切縫。確認圓棒在車身孔內能自由轉動，與輪孔緊密貼合。`,
      ],
      [
        `Body blanks before nesting, excluding wheels · ${construction ? '6 layers' : '2 sides + 4 keyed panels'} · shell ≈ ${shell} cm² at ${construction ? 'default ' : ''}${width} mm width, layered ≈ ${laminated} cm².`,
        `車身毛料估算（不含輪組）· ${construction ? '6 層側板' : '2 片側板＋4 片榫接板'} · 中空（${construction ? '預設' : ''}寬 ${width} mm）約 ${shell} cm²，疊層約 ${laminated} cm²。`,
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
            [
              'Lay a side engraving down. Fit the long floor and short roof with engraving toward the roof, then the two end panels with lights facing out.',
              '側板雕刻面朝下，長底板、短車頂的飾紋朝車頂方向，插入對應榫槽。再裝前後端板，車燈朝外。',
            ] as const,
            [
              'Press the other side onto all six tabs. Check the axles turn and the frame is square, then secure the joints with a drop of glue.',
              '將另一側板壓入六個榫頭。確認車軸可轉動且車身方正，再於榫接處點膠固定。',
            ] as const,
          ]),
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
    'rolling vehicles cars coupe pickup truck van camper taxi wheels toy 車子模型 汽車 卡車 可動 輪胎 跑車 皮卡 露營車 計程車',
  name: ['Rolling vehicles', '可動車子模型'],
  tip: [
    'Bores already include kerf compensation. Keep glue out of the axle holes.',
    '軸孔已補償切縫，請勿重複補償。車身軸孔內請勿上膠。',
  ],
  variantName: ({ style }) => styles[style],
};
