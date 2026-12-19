import { choice, count, mm, when } from '../../fields';
import type { Check, Copy, Project, Values } from '../../types';

const styles: Copy[] = [
  ['Tuck-end carton', '雙插舌盒'],
  ['Open tray', '開口托盒'],
  ['Hinged gift box', '掀蓋禮盒'],
  ['Sliding drawer', '抽屜盒'],
  ['Polygon box', '多邊形天地盒'],
  ['Ribbon pyramid', '綁帶角錐盒'],
  ['Two-piece box', '天地蓋紙盒'],
  ['Lock bottom', '插底盒'],
];

export const polygon = ({ style }: Values) => style === 4 || style === 5;
export const tuck = ({ style }: Values) => style === 0 || style === 7;
export const apron = (h: number) => Math.min(h, Math.max(12, h * 0.55));
// Fold centre spacing includes both half-walls, one wrapped corner and,
// on a locking lid, the opposing arrow that returns to the inside.
export const capGap = ({ allowance, stock, style }: Values) => allowance + (style === 6 ? 3 : 2) * stock;

const size = (mm: number) => +mm.toFixed(2);

export const check: Check = (values) => {
  const { depth, diameter, height, sides, stock, style, tab } = values;

  if (polygon(values)) {
    if (diameter * Math.sin(Math.PI / sides) < Math.max(12, 20 * stock)) {
      return {
        key: 'diameter',
        message: ['Increase the diameter or use fewer sides.', '請增加外接圓直徑或減少邊數。'],
      };
    }

    if (style === 4 && apron(height) * 0.75 * Math.tan(Math.PI / sides) < Math.max(3, 5 * stock)) {
      return { key: 'height', message: ['Raise the walls for wider seam tabs.', '請加高盒壁，讓黏貼片有足夠寬度。'] };
    }

    return undefined;
  }

  if (tuck(values) && tab * 2 + 2 > height) {
    return { key: 'tab', message: ['Shorten the tongues to fit the height.', '請縮短插舌，讓折片能收進盒內。'] };
  }

  if (!tuck(values) && 2 * tab + 2 > depth) {
    return { key: 'tab', message: ['Shorten the locking tabs or increase depth.', '請縮短卡舌或增加盒深。'] };
  }

  if ((!tuck(values) && tab + 2 > height) || (tuck(values) && tab + 2 > depth)) {
    return { key: 'tab', message: ['Shorten the flap to fit the box.', '請縮短折片以配合盒身。'] };
  }

  return undefined;
};

export const project: Project = {
  check,
  description: [
    'Choose among eight nets, from polygon gift boxes to locking trays.',
    '從多邊形禮盒到卡扣托盒，八種刀模，折線可編輯。',
  ],
  feedback: (values) => {
    const { allowance, depth, diameter, height, sides, style, width } = values;

    if (polygon(values)) {
      const side = size(diameter * Math.sin(Math.PI / sides));

      return [
        `${sides} sides × ${side} mm · ${height} mm high · ${style === 5 ? 'Tie with cord' : 'Lift-off lid'}`,
        `${sides} 邊形 · 邊長 ${side} mm · 高 ${height} mm · ${style === 5 ? '穿繩收口' : '分離式盒蓋'}`,
      ];
    }

    const dimensions = `${width} × ${depth} × ${height} mm`;

    return style === 3 || style === 6
      ? [`Tray ${dimensions} · ${allowance} mm clearance per side`, `內盒 ${dimensions} · 單側預留 ${allowance} mm`]
      : [`Folded size ${dimensions} · Score before cutting.`, `成盒尺寸 ${dimensions}。請先劃折線，再切外框。`];
  },
  fields: [
    choice('style', ['Box style', '盒型'], styles),
    ...when(
      (values) => !polygon(values),
      mm('width', ['Width', '盒寬'], 56, 24, 300),
      mm('depth', ['Depth', '盒深'], 36, 18, 280),
    ),
    ...when(
      polygon,
      count('sides', ['Sides', '邊數'], 6, 3, 12),
      mm('diameter', ['Vertex circle Ø', '外接圓直徑'], 66, 24, 300),
    ),
    mm('height', ['Height', '盒高'], 28, 12, 200),
    mm('stock', ['Card thickness', '紙厚'], 0.35, 0.2, 0.8, 0.05),
    ...when((values) => !polygon(values), mm('tab', ['Flap length', '折片長度'], 8, 4, 18)),
    ...when(({ style }) => [3, 4, 6].includes(style), mm('allowance', ['Clearance per side', '單側間隙'], 0.5, 0.2, 3)),
    ...when(
      ({ style }) => style !== 5,
      choice(
        'window',
        ['Display window', '展示窗'],
        [
          ['None', '無'],
          ['Round', '圓形'],
          ['Arch', '拱形'],
        ],
        2,
      ),
    ),
    choice(
      'crease',
      ['Fold lines', '折線'],
      [
        ['Dashed', '虛線'],
        ['Solid score', '實線劃線'],
      ],
    ),
    ...when(
      ({ crease }) => !crease,
      mm('dash', ['Dash', '線段長度'], 2, 0.2, 5),
      mm('gap', ['Gap', '間隔'], 1, 0.3, 6),
    ),
  ],
  id: 'G54',
  instructions: (values) => {
    const { allowance, crease, height, sides, style } = values;
    const steps: Copy[] = [
      crease
        ? [
            'Test the Score layer on scrap. Crease the card without cutting through.',
            '先在邊料測試「劃線」圖層，確認有摺痕且沒有切穿。',
          ]
        : [
            'Test the dashed Score layer on scrap. Leave enough card between dashes to hold each fold.',
            '先用邊料測試「劃線」圖層的虛線，確認線段之間有足夠紙材連結。',
          ],
    ];

    if (tuck(values)) {
      steps.push([
        'Wrap the four walls and glue the narrow tab inside the side seam.',
        '沿四片盒壁折成一圈，將窄黏貼片黏在接縫內側。',
      ]);

      if (style === 7) {
        steps.push([
          'For light items only. Fold the slotted bottom in, then both short ears. Flex the arrow into the slot until its shoulders catch.',
          '適合輕物。先折有插孔的底片，再折兩側短翼，最後將箭頭扣入孔中，確認兩肩卡住。',
        ]);
      }

      steps.push([
        'Close each tuck end by folding in the dust flaps before inserting the long tongue.',
        '封口時先內折兩側防塵翼，再將長插舌塞入盒內。',
      ]);
    } else if (style === 5) {
      steps.push(
        [
          `Lift all ${sides} facets. Thread thin cord (up to 1 mm) around the tips through each eyelet.`,
          `立起 ${sides} 片斜面，用直徑 1 mm 以內的細繩依序穿過每個小孔。`,
        ],
        [
          'Draw the tips together gently and tie a bow. Leave the small opening free of glue.',
          '輕拉細繩收攏頂端，打上蝴蝶結。頂端留小開口，無須黏合。',
        ],
      );
    } else {
      if (style === 4) {
        steps.push([
          `Raise the ${sides} walls. Test-fit each tapered ear inside the next wall, then glue around the base. Repeat for the lid.`,
          `立起 ${sides} 面盒壁，先將斜耳試折到相鄰盒壁內側，再依序黏合。盒蓋也以相同步驟組裝。`,
        ]);
      } else {
        steps.push([
          'Raise the long side walls first. Wrap each corner tab outside, then flex the arrow through its slot to the inside. Check all four shoulders.',
          '先立起有插孔的左右側壁，讓前後卡舌包覆在外，將箭頭由外向內穿過插孔。確認四角都卡緊。',
        ]);
      }

      if (style === 2) {
        steps.push([
          'Fold the lid ears down first. Guide them between the walls, then tuck in the front tongue.',
          '先將盒蓋兩側折耳朝下折，順著內壁闔蓋，再收進前方插舌。',
        ]);
      }

      if (style === 3) {
        steps.push([
          `Allow ${allowance} mm per side beyond the wrapped corners. Test the slide, then glue the sleeve seam outside on the bottom.`,
          `卡舌外每側另留 ${allowance} mm。先試滑，再將外套接縫黏在底面外側。`,
        ]);
      }

      if (style === 4 || style === 6) {
        steps.push([
          `Make the ${size(apron(height))} mm deep lid the same way. Invert it and test the fit before loading (${allowance} mm extra per side).`,
          `同法組裝深 ${size(apron(height))} mm 的盒蓋，翻面試蓋後再裝入物品（每側另留 ${allowance} mm）。`,
        ]);
      }
    }

    steps.push([
      '3D shows the exterior. Use the flat pattern to locate all flaps and slots.',
      '3D 顯示成品外觀，請對照展開圖辨認各折片與插孔。',
    ]);

    return steps;
  },
  keywords:
    'paper box cardstock packaging dieline perforation carton mailer matchbox fold gift polygon hexagon pyramid triangle octagon 紙盒模型 紙箱 包裝 禮盒 刀模 折線 虛線 抽屜 天地蓋 多邊形 六角形 角錐 插底盒',
  name: ['Paper boxes', '紙盒模型'],
  tip: ['Set the Score layer separately. Test on scrap first.', '請單獨設定劃線圖層，先用邊料試作。'],
  variantName: ({ style }) => styles[style],
};
