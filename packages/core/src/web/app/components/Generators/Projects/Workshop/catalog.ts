import { choice, count, mm, when } from '../fields';
import type { Project } from '../types';

import { houseCheck, standCheck } from './validation';

const stock = mm('stock', ['Sheet thickness', '板材厚度'], 3, 2, 6, 0.05);
const fit = mm('fit', ['Slot adjustment', '槽寬增減量'], 0, -0.3, 0.4, 0.05);
const allowance = mm('allowance', ['Extra opening width', '開孔加寬量'], 0.4, 0, 2, 0.05);

export const projects: Project[] = [
  {
    description: ['Build a shallow box from stacked rings and a swinging lid.', '堆疊框片，做出可水平旋開盒蓋的淺盒。'],
    fields: [
      mm('width', ['Outer width', '外寬'], 82, 40, 180),
      mm('depth', ['Outer depth', '外深'], 56, 30, 120),
      count('rings', ['Wall layers', '框片層數'], 4, 1, 10),
      mm('wall', ['Wall width', '框邊寬度'], 5, 3, 12),
      mm('post', ['Post diameter', '轉軸直徑'], 3, 2, 8),
      mm('play', ['Extra hole diameter', '軸孔加大量'], 0.35, 0.1, 1, 0.05),
      stock,
    ],
    id: 'G09',
    keywords: 'pivot jewelry keepsake hinge ring layered 珠寶 首飾 轉軸 活動上蓋 盒子',
    name: ['Swivel lid box', '旋蓋收納盒'],
    tip: [
      'Glue the rings to one solid plate. Add a thin washer and the lid. Fit a binding post through the stack with a little play. Use feet to clear the screw head.',
      '將框片疊黏在一片底板上，加薄墊圈和上蓋。用子母螺絲穿過整疊板材，留些轉動間隙。底部貼腳墊避開螺絲頭。',
    ],
  },
  {
    description: ['Divide a drawer into equal cells with interlocking strips.', '交叉卡合隔板，將抽屜分成等大的格子。'],
    fields: [
      mm('width', ['Inside width', '抽屜內寬'], 150, 40, 600),
      mm('depth', ['Inside depth', '抽屜內深'], 100, 40, 600),
      mm('height', ['Divider height', '隔板高度'], 32, 15, 120),
      count('columns', ['Columns', '欄數'], 3, 2, 12),
      count('rows', ['Rows', '列數'], 3, 2, 12),
      stock,
      fit,
    ],
    id: 'G10',
    keywords: 'organizer box tray insert drawer storage 格板 收納盒 抽屜 分格',
    name: ['Grid dividers', '井字分隔板'],
    tip: [
      'Test the slot width on scrap. Turn one set of strips upside down and slide the slots together inside the drawer.',
      '先用廢料試切槽寬。將一組隔板上下翻轉，在抽屜內對準另一組的槽口插合。',
    ],
  },
  {
    description: ['Arrange pairs of studs on a freestanding arch.', '在拱形立架上成對展示耳針。'],
    fields: [
      count('pairs', ['Pairs per row', '每列對數'], 4, 1, 10),
      count('rows', ['Rows', '列數'], 3, 1, 6),
      mm('pitch', ['Pair spacing', '每對中心距'], 30, 20, 50),
      mm('spacing', ['Row spacing', '列距'], 28, 15, 45),
      mm('hole', ['Hole diameter', '孔徑'], 1.8, 1, 4),
      stock,
      fit,
    ],
    id: 'G16',
    keywords: 'stud jewelry rack stand market 首飾 攤位 耳飾',
    name: ['Earring display', '耳環展示架'],
    tip: [
      'Choose a sheet thin enough for your earring posts. Test the fit, then glue both tabs into the base.',
      '確認耳針長度足以穿過板材。先試插，再將兩支榫腳黏入底座。',
    ],
  },
  {
    check: standCheck,
    description: ['Fit a phone, card, book or picture frame.', '為手機、卡片、書本或相框製作桌架。'],
    feedback: ({ angle, fit, mode, stock }) => {
      if (!mode) return;

      const slot = +(stock + fit).toFixed(2);

      return [
        `Slot ${slot} mm · Lean ${90 - angle}°. Test the fit on scrap before loading the stand.`,
        `插槽寬 ${slot} mm，後仰 ${90 - angle}°。請先用餘料試插並檢查穩定性。`,
      ];
    },
    fields: [
      choice(
        'mode',
        ['Stand type', '支架類型'],
        [
          ['Phone · cradle', '手機・雙側架'],
          ['Phone · two pieces', '手機・雙片插合'],
          ['Card', '卡片'],
          ['Book or frame', '書本或相框'],
        ],
      ),
      mm('phone', ['Item thickness', '物品含殼厚度'], 12, 1, 30, 0.05),
      ...when((v) => !v.mode, mm('span', ['Support spacing', '支架中心距'], 46, 30, 90)),
      ...when((v) => !!v.mode, mm('width', ['Back width', '靠背寬度'], 72, 50, 150)),
      mm('height', ['Back height', '靠背高度'], 100, 70, 135),
      stock,
      fit,
      ...when((v) => !!v.mode, { ...mm('angle', ['Angle to table', '與桌面夾角'], 65, 50, 80, 1), unit: '°' }),
      ...when((v) => v.mode === 1, mm('cable', ['Cable slot (0 off)', '走線口（0 關閉）'], 14, 0, 36)),
      ...when((v) => v.mode === 1 && v.cable > 0, mm('plug', ['Plug width', '接頭寬度'], 12, 3, 32)),
    ],
    id: 'G17',
    keywords:
      'stand generator dock mobile holder desk charging book card frame 底座 支架 桌面 手機座 書架 卡片架 相框架',
    name: ['Phone stand', '手機架'],
    tip: [
      'Allow for the case. Glue the two supports into the base with both lips facing you. Center the phone across both supports.',
      '量測時請包含手機殼。將兩片支架黏入底座，兩片擋片都朝向自己。手機置中橫跨兩片支架。',
    ],
    variantName: (v) =>
      v.mode === 2 ? ['Card stand', '卡片架'] : v.mode === 3 ? ['Book or frame stand', '書本或相框架'] : undefined,
  },
  {
    description: ['Align a batch of pencils with numbered slots and center marks.', '用編號槽和中心刻線批次定位鉛筆。'],
    fields: [
      count('rows', ['Pencils', '鉛筆支數'], 8, 1, 24),
      mm('length', ['Pencil length', '筆長'], 178, 40, 240),
      mm('diameter', ['Pencil width', '筆寬'], 7.5, 4, 20),
      mm('web', ['Gap between slots', '槽間距'], 5, 3, 20),
      allowance,
    ],
    id: 'G07',
    keywords: 'engraving fixture pen batch alignment 筆 批次 雕刻 定位板',
    name: ['Pencil jig', '鉛筆定位治具'],
    tip: [
      'Fix a thin jig to a flat backing. Seat each pencil against the numbered end and check alignment with a scrap first.',
      '將薄治具固定在平坦底板上，鉛筆靠齊編號端，先用廢料確認位置。',
    ],
  },
  {
    description: [
      'Compare a series of slot widths around your stock thickness.',
      '以板厚為基準，比較不同槽寬的鬆緊度。',
    ],
    fields: [
      mm('stock', ['Sheet thickness', '板材厚度'], 3, 1, 12, 0.01),
      mm('step', ['Width increment', '槽寬級距'], 0.05, 0.01, 0.3, 0.01),
      count('each', ['Steps each side', '單側級數'], 4, 1, 10),
      mm('depth', ['Slot depth', '槽深'], 15, 6, 40),
    ],
    id: 'G18',
    keywords: 'kerf comb tolerance test thickness fit sample 卡榫 公差 板厚 切縫 測試',
    name: ['Slot gauge', '插槽試片'],
    tip: [
      'Use the same stock and cut settings as your project. Slide an offcut into each slot. Labels show drawn widths in mm before cutting.',
      '使用正式作品的板材和切割設定。將同板材邊料逐槽試插，刻字為切割前的設計槽寬（mm）。',
    ],
  },
  {
    description: [
      'Locate round blanks in a grid with finger recesses for removal.',
      '以整齊排列的圓孔定位工件，指槽方便取出。',
    ],
    fields: [
      mm('diameter', ['Blank diameter', '圓片直徑'], 50, 20, 150),
      count('columns', ['Columns', '欄數'], 3, 1, 10),
      count('rows', ['Rows', '列數'], 2, 1, 10),
      mm('web', ['Gap between openings', '孔間距'], 6, 3, 20),
      allowance,
    ],
    id: 'G19',
    keywords: 'coaster disk circles batch fixture alignment 杯墊 圓形 批次 雕刻 定位板',
    name: ['Round blank jig', '圓片定位治具'],
    tip: [
      'Secure the jig to a flat backing. Check one blank for fit and lift it out through the side recess.',
      '將治具固定在平坦底板上。先放一片工件確認鬆緊，再從側面指槽取出。',
    ],
  },
  {
    description: ['Trace four corner radii with a labeled set of guides.', '製作四片標有半徑的樣板，方便描繪圓角。'],
    fields: [
      mm('first', ['First radius', '起始半徑'], 5, 2, 30),
      mm('step', ['Radius increment', '半徑級距'], 5, 1, 20),
      mm('hole', ['Ring hole diameter', '收納孔徑'], 5, 3, 10),
      stock,
    ],
    id: 'G20',
    keywords: 'template curve fillet guide gauge router 弧度 圓弧 量規 半徑',
    name: ['Corner radius set', '圓角樣板'],
    tip: [
      'Align the two edges beside the upper-right arc with your workpiece and trace the curve. Thread a split ring through the holes for storage.',
      '將右上圓弧兩側直邊對齊工件邊緣，沿弧線描繪。收納時可用鑰匙圈串起樣板。',
    ],
  },
  {
    check: (v) => {
      if (v.reading && v.length < 50) {
        return {
          key: 'length',
          message: ['A reading guide needs a range of at least 50 mm.', '閱讀窗量程請設為至少 50 mm。'],
        };
      }

      if (v.reading && v.windowHeight > v.width - (v.system === 2 ? 23 : 13)) {
        return {
          key: 'windowHeight',
          message: [
            'Make the window smaller or widen the ruler to clear the marks.',
            '請減小閱讀窗或加寬尺身，避免切入刻度。',
          ],
        };
      }

      if (!v.reading && v.calibration && v.length < 130) {
        return {
          key: 'length',
          message: [
            'The 100 mm check line needs a range of at least 130 mm.',
            '加入 100 mm 校驗線時，量程需至少 130 mm。',
          ],
        };
      }
    },
    description: ['Metric or inch scales with an optional reading window.', '公英制刻度尺，可加閱讀窗與比例尺。'],
    feedback: ({ length, origin }) => {
      if (origin !== 2) return;

      const side = +(length / 2).toFixed(2);

      return [
        `${side} mm on each side. Check the finished graduations against a trusted ruler.`,
        `中心左右各 ${side} mm。請用可靠的量尺核對成品刻度。`,
      ];
    },
    fields: [
      choice(
        'reading',
        ['Style', '款式'],
        [
          ['Standard', '標準直尺'],
          ['Reading guide', '閱讀窗'],
        ],
      ),
      choice(
        'system',
        ['Graduations', '刻度'],
        [
          ['Metric', '公制'],
          ['Inches', '英制'],
          ['Both', '雙制'],
        ],
      ),
      mm('length', ['Measuring range', '量程'], 150, 40, 600),
      mm('width', ['Ruler width', '尺寬'], 36, 26, 65),
      choice(
        'origin',
        ['Zero at', '零點'],
        [
          ['Left', '左端'],
          ['Right', '右端'],
          ['Centre', '中央'],
        ],
      ),
      mm('margin', ['End margins', '兩端留白'], 5, 3, 20),
      ...when(
        (v) => v.system > 0,
        choice(
          'fraction',
          ['Inch division', '英吋分度'],
          [
            ['⅛ in', '⅛ 吋'],
            ['1/16 in', '1/16 吋'],
            ['1/32 in', '1/32 吋'],
          ],
          1,
        ),
      ),
      choice(
        'scale',
        ['Model scale', '模型比例'],
        [
          ['1:1', '1:1'],
          ['1:10', '1:10'],
          ['1:20', '1:20'],
          ['1:50', '1:50'],
          ['1:100', '1:100'],
        ],
      ),
      ...when((v) => !!v.reading, mm('windowHeight', ['Window height', '閱讀窗高度'], 6, 3, 15)),
      ...when(
        (v) => !v.reading,
        choice(
          'calibration',
          ['100 mm check line', '100 mm 校驗線'],
          [
            ['Off', '無'],
            ['On', '加入'],
          ],
        ),
      ),
    ],
    id: 'G51',
    keywords: 'ruler generator scale reading guide inch metric measuring tool 讀書尺 直尺 閱讀尺 比例尺 公英制',
    name: ['Ruler', '直尺'],
    numbered: true,
    tip: [
      'The range excludes both end margins. Check the finished graduations against a trusted ruler.',
      '量程不含兩端留白。完成後請用可靠的量尺核對刻度。',
    ],
  },
  {
    check: houseCheck,
    description: ['Seven panels with a pitched roof and adjustable windows.', '七片式斜頂小屋，可調整窗數與門型。'],
    feedback: ({ depth, height, rise, stock, width }) => {
      const size = `${width} × ${depth} × ${+(height + rise).toFixed(2)} mm`;
      const wall = +(depth - 2 * stock).toFixed(2);

      return [
        `Body ${size} · Glue the ${wall} mm side walls between the gables, then fit both roof panels.`,
        `屋身 ${size}。將 ${wall} mm 側牆夾黏於前後牆之間，再貼兩片屋頂。`,
      ];
    },
    fields: [
      choice(
        'mode',
        ['Use', '用途'],
        [
          ['Model', '模型小屋'],
          ['LED shade', 'LED 燈罩'],
        ],
      ),
      choice(
        'door',
        ['Doorway', '門型'],
        [
          ['Arch', '拱門'],
          ['Square', '方門'],
        ],
      ),
      mm('width', ['House width', '屋身寬度'], 78, 60, 150),
      mm('depth', ['House depth', '屋身深度'], 58, 45, 130),
      mm('height', ['Wall height', '牆高'], 64, 48, 120),
      mm('rise', ['Roof rise', '屋脊升高'], 26, 18, 50),
      stock,
      count('windows', ['Windows per side', '每側窗數'], 3, 1, 6),
      mm('eaves', ['Overhang', '出簷長度'], 4, 1, 12),
      ...when((v) => !!v.mode, mm('lamp', ['LED opening', '燈座孔徑'], 32, 10, 60)),
    ],
    id: 'G52',
    keywords:
      'house generator cottage model miniature village wall ornament lighting LED 建築 小屋 房屋 燈罩 街屋 居家佈置',
    name: ['Model house', '組裝小屋'],
    tip: [
      'Glue the side walls between the gables before fitting the roof.',
      '先將兩片側牆夾黏在前後牆之間，再安裝屋頂。',
    ],
  },
];
