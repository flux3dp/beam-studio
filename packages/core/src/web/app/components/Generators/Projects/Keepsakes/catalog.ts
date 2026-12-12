import { choice, count, mm, when } from '../fields';
import type { NumberField, Project } from '../types';

import { printSize } from './printSize';

const width = (initial: number, min: number, max: number): NumberField => ({
  initial,
  key: 'width',
  label: ['Width', '寬度'],
  max,
  min,
});
const height = (initial: number, min: number, max: number): NumberField => ({
  initial,
  key: 'height',
  label: ['Height', '高度'],
  max,
  min,
});
const hole = (initial: number): NumberField => ({
  initial,
  key: 'hole',
  label: ['Hole diameter', '孔徑'],
  max: 8,
  min: 2,
});

export const projects: Project[] = [
  {
    description: ['A shield with a paw print and your pet’s name.', '盾形寵物名牌，刻上肉球和毛孩的名字。'],
    fields: [width(38, 28, 65), hole(4)],
    id: 'G04',
    keywords: 'pet ID dog cat collar puppy kitten animal 寵物 狗牌 貓牌 項圈 吊牌 爪印',
    name: ['Paw tag', '肉球名牌'],
    text: { initial: 'Mochi', label: ['Pet name', '寵物名字'], maxChars: 16 },
    tip: [
      'Size the hole for your split ring. Smooth both faces and all edges before attaching it to a collar.',
      '依雙圈環尺寸調整孔徑。磨平兩面和所有邊緣後再掛上項圈。',
    ],
  },
  {
    description: ['Engrave one or two layers for each name.', '每行一個名字，製作單片或雙層吊牌。'],
    feedback: (v) =>
      v.layers
        ? ['Each non-empty line makes one tag. Leave room for the ring.', '每個非空白行製成一片。請為吊環預留空間。']
        : undefined,
    fields: [
      choice(
        'layers',
        ['Construction', '結構'],
        [
          ['Two layers', '雙層吊牌'],
          ['One layer', '單層吊牌'],
        ],
      ),
      choice(
        'side',
        ['Ring position', '吊孔位置'],
        [
          ['Left', '左側'],
          ['Right', '右側'],
        ],
      ),
      width(68, 45, 120),
      height(28, 20, 55),
      hole(5),
      mm('margin', ['Hole edge margin', '孔邊留白'], 3, 2, 10),
      ...when((v) => !v.layers, mm('inset', ['Border', '邊框寬度'], 2, 1, 6)),
      mm('stock', ['Sheet thickness', '板材厚度'], 3, 1, 6, 0.05),
      count('perSheet', ['Tags per sheet (0 auto)', '每板件數（0 自動）'], 0, 0, 12),
    ],
    id: 'G08',
    keywords:
      'name gift batch keychain 姓名禮物 批次 key ring keyring fob tag two layers acrylic gift 鑰匙扣 吊飾 壓克力 姓名牌',
    name: ['Layered keychain', '雙層鑰匙圈'],
    text: { initial: 'Hazel', label: ['One name per line', '每行一個姓名'], maxChars: 20, maxLines: 12 },
    tip: [
      'Use two colours. Slip a pin through both holes to align the plates while gluing.',
      '選用兩色板材。黏合時用細棒穿過兩個圓孔，對齊上下層。',
    ],
    variantName: (v) => (v.layers ? ['Single-layer keychain', '單層鑰匙圈'] : undefined),
  },
  {
    description: ['Mountain peaks, two lines of text and a strap slot.', '山景吊牌，可刻兩行文字並調整穿帶孔。'],
    fields: [
      width(60, 38, 100),
      height(95, 60, 160),
      { initial: 25, key: 'slotWidth', label: ['Slot width', '穿帶孔寬度'], max: 70, min: 10 },
      { initial: 5, key: 'slotHeight', label: ['Slot height', '穿帶孔高度'], max: 12, min: 2 },
    ],
    id: 'G14',
    keywords: 'travel bag suitcase backpack address ID strap 旅行 箱 包包 背包 姓名牌',
    name: ['Luggage tag', '行李吊牌'],
    text: { initial: 'Alex Chen\nTPE', label: ['Name and destination', '姓名與目的地'], maxChars: 32, maxLines: 2 },
    tip: [
      'Leave room for the folded strap. Try your name on the first line and an airport code on the second.',
      '穿帶孔要預留背帶對折的空間。第一行可填姓名，第二行填機場代碼。',
    ],
  },
  {
    check: (v) => {
      if (!v.layout) return;

      const { height, width } = printSize(v);

      if (v.paper === 2 && v.printWidth > v.printHeight) {
        return { key: 'printWidth', message: ['The short side exceeds the long side.', '短邊不可大於長邊。'] };
      }

      if (2 * v.overlap >= Math.min(width, height) || v.border < v.overlap + 3) {
        return {
          key: 'overlap',
          message: ['Reduce overlap to leave at least 3 mm for the frame.', '減少遮邊，讓相紙外至少保留 3 mm 框邊。'],
        };
      }
    },
    description: ['Size a frame by its opening or photo print.', '依相紙或開口尺寸設計相框和背板。'],
    feedback: (v) => {
      if (!v.layout) return;

      const { openingHeight, openingWidth, outerHeight, outerWidth } = printSize(v);
      const format = (w: number, h: number) => `${+w.toFixed(2)} × ${+h.toFixed(2)} mm`;
      const aperture = format(openingWidth, openingHeight);
      const frame = format(outerWidth, outerHeight);

      return [
        `Opening ${aperture} · Frame ${frame} · ${v.back + 1} pc`,
        `開口 ${aperture} · 外框 ${frame} · ${v.back + 1} 片`,
      ];
    },
    fields: [
      choice(
        'layout',
        ['Size by', '尺寸基準'],
        [
          ['Arch opening', '拱形開口'],
          ['Photo print', '實際相紙'],
        ],
      ),
      ...when(
        (v) => !v.layout,
        mm('openingWidth', ['Opening width', '開口寬度'], 92, 35, 260),
        mm('openingHeight', ['Opening height', '開口高度'], 142, 35, 260),
      ),
      ...when(
        (v) => !!v.layout,
        choice(
          'paper',
          ['Print size', '相紙尺寸'],
          [
            ['4 × 6 in', '4 × 6 吋'],
            ['5 × 7 in', '5 × 7 吋'],
            ['Custom', '自訂'],
          ],
        ),
        choice(
          'orientation',
          ['Orientation', '方向'],
          [
            ['Portrait', '直式'],
            ['Landscape', '橫式'],
          ],
        ),
      ),
      ...when(
        (v) => v.paper === 2,
        mm('printWidth', ['Short side', '短邊'], 90, 30, 300),
        mm('printHeight', ['Long side', '長邊'], 130, 30, 400),
      ),
      mm('border', ['Border', '邊框寬度'], 12, 8, 30),
      ...when(
        (v) => !!v.layout,
        mm('overlap', ['Overlap per side', '單邊遮邊'], 3, 0.5, 16),
        choice(
          'corners',
          ['Corners', '外框角型'],
          [
            ['Rounded', '圓角'],
            ['Bevelled', '切角'],
            ['Square', '方角'],
          ],
        ),
        mm('extra', ['Extra at bottom', '下框加高'], 0, 0, 40),
        choice(
          'back',
          ['Backing', '背板'],
          [
            ['None', '僅外框'],
            ['Solid', '實心背板'],
            ['Slide-in', '抽換夾層'],
          ],
        ),
      ),
      ...when(
        (v) => !!v.back,
        mm('stock', ['Sheet thickness', '板材厚度'], 3, 1, 8, 0.05),
        choice(
          'separate',
          ['Sheet layout', '板材排版'],
          [
            ['Together', '合併排版'],
            ['One per sheet', '每片分板'],
          ],
        ),
      ),
    ],
    id: 'G15',
    keywords:
      'photo frame photoframe 背板 相紙 picture portrait wedding memory polaroid photograph mat 照片 拍立得 畫框 紀念 婚禮',
    name: ['Arch photo frame', '拱形相框'],
    text: { initial: 'Summer', label: ['Caption (optional)', '題字（選填）'], maxChars: 40, optional: true },
    tip: [
      'Make the opening a few millimetres smaller than the print, then tape the photo to the back.',
      '開口寬高各比相片小幾毫米，將相片貼在背面。',
    ],
    variantName: (v) => (v.layout ? ['Photo frame', '相紙相框'] : undefined),
  },
  {
    description: ['A slip-on marker for each guest’s glass.', '每位賓客一個名牌，從側邊套入杯腳。'],
    fields: [
      width(48, 36, 75),
      height(26, 20, 40),
      { initial: 8, key: 'gap', label: ['Side opening', '側邊開口'], max: 18, min: 4 },
    ],
    id: 'G12',
    keywords: 'wine glass charms stemware cocktail party wedding names 高腳杯 杯環 紅酒 酒會 婚宴 派對',
    name: ['Drink markers', '酒杯識別牌'],
    text: { initial: 'Ivy\nLeo\nAva\nKai', label: ['Guest names', '賓客姓名'], maxChars: 20, maxLines: 24 },
    tip: [
      'Measure the stem and allow a little clearance. Slide each marker onto the stem above the foot.',
      '量好杯腳直徑並預留間隙，從側邊將名牌套入，平放在杯座上。',
    ],
  },
  {
    description: ['Notched event tickets with consecutive numbers.', '帶有弧形缺口的活動票券，自動編排流水號。'],
    fields: [
      width(80, 55, 140),
      height(32, 22, 60),
      { initial: 1, key: 'start', label: ['First number', '起始號碼'], max: 9999, min: 0, unit: 'count' },
      { initial: 4, key: 'count', label: ['Tickets', '票券張數'], max: 24, min: 1, unit: 'count' },
    ],
    id: 'G13',
    keywords: 'voucher coupon raffle stub admission serial number batch concert 抽獎券 號碼牌 入場券 門票 音樂會',
    name: ['Numbered tickets', '流水號票券'],
    text: { initial: 'JAZZ NIGHT', label: ['Event', '活動名稱'], maxChars: 32 },
    tip: [
      'Set the first number to continue a previous batch. The dotted divider is engraved.',
      '接續上一批製作時，請調整起始號碼。虛線分隔處會以雕刻呈現。',
    ],
  },
];
