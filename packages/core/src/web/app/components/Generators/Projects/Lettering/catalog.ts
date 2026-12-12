import type { Copy, NumberField, Project } from '../types';

const width = (initial: number, min: number, max: number): NumberField => ({
  initial,
  key: 'width',
  label: ['Width', '寬度'],
  max,
  min,
});
const columns = (initial: number, max: number): NumberField => ({
  initial,
  key: 'columns',
  label: ['Columns', '每列數量'],
  max,
  min: 1,
  unit: 'count',
});
const hole = (label: Copy, initial: number): NumberField => ({
  initial,
  key: 'hole',
  label,
  max: 10,
  min: 2,
});

export const projects: Project[] = [
  {
    check: ({ bridge }) => {
      if (bridge > 0 && bridge < 0.8) {
        return {
          key: 'bridge',
          message: ['Choose 0 for automatic bridges or enter at least 0.8 mm.', '輸入 0 自動補橋，或輸入至少 0.8 mm。'],
        };
      }
    },
    description: ['Cut a whole name in one piece.', '讓整個名字連成一片。'],
    fields: [
      width(150, 45, 420),
      { initial: 5, key: 'spine', label: ['Underline height', '底線粗細'], max: 12, min: 2 },
      { initial: 0, key: 'bridge', label: ['Bridge (0 = auto)', '補橋寬度（0 自動）'], max: 4, min: 0 },
    ],
    id: 'G01',
    keywords:
      'name gift 姓名禮物 word script monogram connected welded text name sign 字母 連字 姓名 招牌 英文 文字 焊接',
    name: ['Joined lettering', '連體字牌'],
    text: { initial: 'Luna', label: ['Name or word', '名字或單字'], maxChars: 20 },
    tip: [
      'Small bridges join loose dots and accents. Check the thinnest strokes before cutting.',
      '圓點與重音符號會自動連接。切割前請檢查最細的筆畫。',
    ],
  },
  {
    description: ['Arrange names below a family heading.', '將家人的名字排列在標題下方。'],
    fields: [width(200, 100, 400), columns(2, 5), hole(['Cord hole diameter', '吊孔直徑'], 5)],
    id: 'G02',
    keywords: 'name gift 姓名禮物 hanging wall home surname parents children housewarming 姓氏 家族 掛牌 入厝 名字',
    name: ['Family sign', '家庭吊牌'],
    text: { initial: 'The Lees\nMia\nLeo\nTheo\nNora', label: ['Heading and names', '標題與名字'], maxLines: 25 },
    tip: [
      'Use the first line as a heading, then add one name per line. Thread cord through both holes.',
      '首行輸入標題，接著每行輸入一個名字。將吊繩穿過上方兩孔。',
    ],
  },
  {
    description: ['Make letter tiles and a matching tray.', '製作字母拼片與對應的底座。'],
    fields: [
      { initial: 31, key: 'tile', label: ['Tile size', '拼片邊長'], max: 60, min: 22 },
      { initial: 0.2, key: 'gap', label: ['Clearance per side', '單側間隙'], max: 1, min: 0 },
      { initial: 3, key: 'stock', label: ['Sheet thickness', '板材厚度'], max: 8, min: 1, step: 0.05 },
    ],
    id: 'G05',
    keywords: 'alphabet blocks board game spelling letters 字母 拼字 積木 教具 玩具',
    name: ['Name puzzle', '姓名拼圖'],
    text: { initial: 'OLIVE', label: ['Letters', '文字'], maxChars: 14 },
    tip: [
      'Glue the frame to the backing. Leave the tiles loose and test the fit with one tile first.',
      '將外框黏在底板上，拼片不需黏合。建議先試切一片確認鬆緊度。',
    ],
  },
  {
    description: ['Pair a house number with a street name.', '搭配門牌號碼與街道名稱。'],
    fields: [
      width(210, 90, 420),
      { initial: 105, key: 'height', label: ['Height', '高度'], max: 250, min: 48 },
      hole(['Mounting hole diameter', '安裝孔直徑'], 5),
    ],
    id: 'G11',
    keywords: 'house number door street address apartment room 房號 住址 門號 招牌',
    name: ['Address plaque', '門牌'],
    text: { initial: '128\nCedar Lane', label: ['Number and street', '門號與街道'], maxLines: 2 },
    tip: [
      'Enter the number first and the street on the next line. Size the holes for your screws.',
      '首行輸入門號，第二行輸入街道。依螺絲尺寸調整孔徑。',
    ],
  },
  {
    description: ['Fit an arched card to each guest’s name.', '依賓客姓名長度調整拱形席卡。'],
    fields: [
      { initial: 105, key: 'width', label: ['Maximum card width', '席卡最大寬度'], max: 160, min: 58 },
      { initial: 46, key: 'height', label: ['Card height', '席卡高度'], max: 80, min: 32 },
      columns(2, 6),
    ],
    id: 'G03',
    keywords: 'name gift 姓名禮物 batch name table seating guests reception dinner 宴會 婚宴 桌牌 座位 姓名 批次',
    name: ['Wedding place cards', '婚禮席卡'],
    text: { initial: 'Isla\nAlexander\nJune\nMatteo', label: ['Guest names', '賓客姓名'], maxLines: 30 },
    tip: [
      'Enter one guest per line. Short names get narrower cards and long names scale to fit.',
      '每行輸入一位賓客。短名字會縮窄席卡，長名字會自動縮小字級。',
    ],
  },
  {
    description: ['Add a message to a scalloped medallion.', '在花邊圓牌上刻下祝福。'],
    fields: [
      { initial: 110, key: 'diameter', label: ['Medallion diameter', '圓牌直徑'], max: 200, min: 60 },
      { initial: 65, key: 'stem', label: ['Stem length', '插腳長度'], max: 140, min: 30 },
    ],
    id: 'G06',
    keywords: 'birthday wedding celebration party pick decoration 生日 婚禮 慶祝 派對 裝飾',
    name: ['Cake topper', '蛋糕插牌'],
    text: { initial: 'Happy\nBirthday', label: ['Message', '祝福語'], maxLines: 2 },
    tip: [
      'The stem cuts in one piece with the sign. Use a food-safe sleeve over the stem.',
      '插腳與圓牌一體成形。接觸蛋糕的部分請套上食品級保護套。',
    ],
  },
];
