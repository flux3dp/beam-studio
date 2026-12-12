import { count, mm } from '../fields';
import type { Project } from '../types';

export const projects: Project[] = [
  {
    description: [
      'Space warp threads evenly across an open frame with a measuring scale.',
      '用兩端的凹槽固定經線，沿框邊刻度量手環長度。',
    ],
    fields: [
      mm('span', ['Weaving length', '編織長度'], 170, 70, 280),
      count('threads', ['Warp threads', '經線條數'], 10, 3, 24),
      mm('pitch', ['Thread spacing', '經線間距'], 4, 2.5, 10),
      mm('slot', ['Notch width', '槽寬'], 1.6, 0.8, 4),
    ],
    id: 'G31',
    keywords: 'weave bead friendship bracelet loom jig wristband 手鍊 編織架 串珠 手繩',
    name: ['Bracelet loom', '手環編織框'],
    tip: [
      'Run thread across the opening and around each end tooth in turn. Tie the ends at the back. Long ticks mark 10 mm.',
      '經線橫跨框內，依序繞過兩端的槽齒，線頭在背面打結。長刻度間距為 10 mm。',
    ],
  },
  {
    description: ['Fan out a row of pierced petals beneath a necklace loop.', '在吊孔下方展開一排鏤空花瓣。'],
    fields: [
      mm('radius', ['Fan radius', '扇面半徑'], 31, 22, 55),
      count('petals', ['Petals', '花瓣數'], 7, 3, 11),
      mm('hole', ['Ring hole diameter', '吊孔直徑'], 3, 1.5, 6),
    ],
    id: 'G32',
    keywords: 'necklace jewelry charm pendant shell scallop 項鍊 首飾 貝殼 墜飾',
    name: ['Fan pendant', '扇形吊墜'],
    tip: [
      'Leave room for a jump ring to reach over the top edge. Use fewer petals on a smaller fan.',
      '選用能跨過頂緣的開口圈。扇面較小時，可減少花瓣數。',
    ],
  },
  {
    description: [
      'Set a pair of post holes below your brand on an arched card.',
      '在拱形卡片上刻上品牌名，調整兩個耳針孔的位置。',
    ],
    fields: [
      mm('width', ['Card width', '卡片寬度'], 54, 36, 100),
      mm('height', ['Card height', '卡片高度'], 74, 48, 140),
      mm('spacing', ['Post spacing', '耳針間距'], 26, 12, 80),
      mm('hole', ['Post hole diameter', '耳針孔徑'], 1.4, 0.8, 4),
    ],
    id: 'G33',
    keywords: 'jewelry display packaging stud pair brand 飾品 耳飾 包裝 耳針',
    name: ['Earring backing card', '耳環背卡'],
    text: { initial: 'LUNEA', label: ['Brand', '品牌名稱'] },
    tip: [
      'Cut from stiff card. Leave room below each hole for the drop and fit the earring backs on the reverse.',
      '使用厚卡紙，孔位下方需留足耳墜長度。從背面裝上耳扣。',
    ],
  },
  {
    description: [
      'Size a retail tag for a display hook with a raised center slot.',
      '依展示掛鉤調整歐式吊孔寬度，刻上商品名稱。',
    ],
    fields: [
      mm('width', ['Tag width', '吊牌寬度'], 60, 38, 120),
      mm('height', ['Tag height', '吊牌高度'], 82, 45, 160),
      mm('slot', ['Slot length', '吊孔全長'], 32, 20, 60),
      mm('hook', ['Center opening height', '中央孔高'], 9, 7, 14),
    ],
    id: 'G34',
    keywords: 'euro slot euroslot peg hook store hangtag packaging 掛孔 掛勾 展示 商品標籤',
    name: ['Retail hang tag', '歐式吊孔商品牌'],
    text: { initial: 'LINEN', label: ['Product', '商品名稱'] },
    tip: [
      'Measure the hook before cutting. The horizontal slot is 5 mm high. Attach the product below the lettering.',
      '先量掛鉤尺寸。橫槽高度為 5 mm，商品可固定在文字下方。',
    ],
  },
  {
    description: [
      'Tuck a gift card into four diagonal slots beneath a greeting.',
      '將禮物卡四角插入斜槽，在上方刻上祝福。',
    ],
    fields: [
      mm('width', ['Gift card width', '禮物卡寬度'], 85.6, 45, 160),
      mm('height', ['Gift card height', '禮物卡高度'], 54, 36, 105),
      mm('depth', ['Corner overlap', '卡角插入深度'], 8, 6, 15),
      mm('margin', ['Side margin', '側邊留白'], 10, 6, 25),
    ],
    id: 'G35',
    keywords: 'voucher holder greeting present photo insert 賀卡 禮券 相片 卡套',
    name: ['Gift card carrier', '禮物卡襯卡'],
    text: { initial: 'For you', label: ['Greeting', '祝福語'] },
    tip: [
      'Use thin, flexible cardstock. Measure the gift card itself. Slip in two corners, then gently flex the backing to tuck in the others.',
      '用薄而有彈性的卡紙，輸入禮物卡本身的尺寸。先插入兩角，再輕彎襯卡插入另兩角。',
    ],
  },
  {
    description: ['Lay out two rows of stamp targets and a reward message.', '排出兩列集點圈，刻上兌換優惠。'],
    fields: [
      count('columns', ['Stamps per row', '每列點數'], 5, 2, 10),
      mm('diameter', ['Target diameter', '集點圈直徑'], 11, 7, 25),
      mm('gap', ['Horizontal gap', '集點圈水平間隔'], 4, 2, 10),
    ],
    id: 'G36',
    keywords: 'stamp rewards cafe membership coffee 集章 會員 咖啡 優惠',
    name: ['Loyalty punch card', '集點卡'],
    text: { initial: 'One coffee on us', label: ['Reward', '兌換優惠'] },
    tip: [
      'Use uncoated card and allow a little extra space for your stamp. Punch from the nearest long edge.',
      '使用容易吸墨的卡紙，集點圈要比印章稍大。若使用打孔器，從最近的長邊打孔。',
    ],
  },
  {
    description: [
      'Turn a price list into individual signs with matching slotted feet.',
      '每行價格各做一面小立牌，附插槽底座。',
    ],
    fields: [
      mm('width', ['Sign width', '立牌寬度'], 68, 40, 130),
      mm('height', ['Sign height', '立牌高度'], 38, 24, 75),
      mm('stock', ['Sheet thickness', '板材厚度'], 3, 2, 6, 0.05),
      mm('fit', ['Slot adjustment', '槽寬增減量'], 0, -0.3, 0.4, 0.05),
    ],
    id: 'G37',
    keywords: 'market price tags menu counter display stand 攤位 價格 標價牌 展示',
    name: ['Batch price signs', '批次價格立牌'],
    text: { initial: '$12\n$16\n$20', label: ['One sign per line', '每行一面立牌'], maxLines: 12 },
    tip: [
      'Measure the stock and test one slot. Insert each sign into a base and glue if needed.',
      '量好板厚後先試切一個插槽。將立牌插入底座，必要時上膠固定。',
    ],
  },
  {
    description: [
      'Thread a ribbon through a scalloped seal with a floral center.',
      '緞帶穿過兩側長孔，讓花心點綴禮物包裝。',
    ],
    fields: [
      mm('diameter', ['Outer diameter', '外徑'], 54, 36, 100),
      mm('ribbon', ['Ribbon width', '緞帶寬度'], 15, 5, 45),
      mm('slot', ['Slot width', '穿帶孔寬度'], 2.5, 1.2, 6),
    ],
    id: 'G38',
    keywords: 'rosette gift wrap bow seal tag package 禮盒 封飾 蝴蝶結 絲帶',
    name: ['Ribbon medallion', '緞帶花飾牌'],
    tip: [
      'Feed the ribbon down one slot, across the back and up the other. Each slot includes 2 mm of extra length.',
      '將緞帶從一側穿到背面，再從另一側穿出。穿帶孔長度已多留 2 mm。',
    ],
  },
  {
    description: [
      'Make every pair from double blank through your chosen maximum.',
      '從雙空白到指定的最大雙點，製作完整的一副牌。',
    ],
    fields: [
      count('max', ['Highest pip count', '單側最大點數'], 6, 2, 9),
      mm('size', ['Tile width', '骨牌短邊'], 25, 16, 45),
      mm('pip', ['Pip diameter', '圓點直徑'], 3.6, 2, 9),
    ],
    id: 'G39',
    keywords: 'game double six pips math tiles 數學 桌遊 多米諾 西洋骨牌',
    name: ['Domino set', '骨牌組'],
    tip: [
      'A double-six set has 28 tiles. Leave the blank halves unmarked and play by matching equal ends.',
      '最大點數為六時共 28 張。空白面代表零點，遊戲時將相同點數接在一起。',
    ],
  },
  {
    description: [
      'Size a nine-square board and two sets of round playing pieces together.',
      '同步調整九宮格棋盤與兩組圓形棋子的大小。',
    ],
    fields: [
      mm('cell', ['Cell size', '每格邊長'], 39, 22, 68),
      mm('diameter', ['Token diameter', '棋子直徑'], 31, 16, 60),
      mm('border', ['Board border', '棋盤邊寬'], 8, 5, 18),
    ],
    id: 'G40',
    keywords: 'tic tac toe noughts crosses game strategy grid OX 井字棋 桌遊 圈圈叉叉',
    name: ['Tic-tac-toe', '井字遊戲'],
    tip: [
      'Separate the five X and five O tokens. Take turns placing one token in an empty square. Three in a row wins.',
      '圈和叉各有五枚，雙方輪流在空格放一枚棋子，先連成一線的獲勝。',
    ],
  },
];
