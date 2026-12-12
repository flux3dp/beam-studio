import { count, mm } from '../fields';
import type { Project } from '../types';

const hole = mm('hole', ['Hole diameter', '孔徑'], 5, 2, 10);

export const projects: Project[] = [
  {
    description: ['Divide a disc into equal slices marked with their fractions.', '將圓片等分，每片都刻上對應的分數。'],
    fields: [
      mm('diameter', ['Assembled diameter', '拼合後直徑'], 120, 70, 240),
      count('pieces', ['Equal parts', '等分數'], 6, 2, 12),
    ],
    id: 'G41',
    keywords: 'math pie sectors slices teaching 分數圓 扇形 教具 數學',
    name: ['Fraction circle', '分數圓盤'],
    tip: [
      'Make a second set with the same diameter. Try replacing a half with three sixths.',
      '用相同直徑再做一組不同等分的圓片，試著用三片六分之一拼出二分之一。',
    ],
  },
  {
    description: [
      'Space a rectangular grid of peg holes with a solid border.',
      '自訂孔距和四周留邊，做出等距的圓孔陣列。',
    ],
    fields: [
      count('columns', ['Columns', '欄數'], 10, 2, 20),
      count('rows', ['Rows', '列數'], 7, 2, 20),
      mm('pitch', ['Center spacing', '孔中心距'], 18, 6, 40),
      hole,
      mm('margin', ['Border beyond holes', '孔邊到板邊距離'], 10, 4, 25),
    ],
    id: 'G42',
    keywords: 'grid geoboard dowels pegs pattern 釘板 洞洞板 幾何板 插銷',
    name: ['Pegboard grid', '插釘孔板'],
    tip: [
      'Test one hole with your peg. Glue a solid sheet underneath for a tabletop board.',
      '先試切一孔，確認插釘鬆緊度。底部黏上整片底板即可平放在桌面使用。',
    ],
  },
  {
    description: [
      'Make matching pairs of rounded tiles with nature silhouettes.',
      '以自然景物剪影製作成對的圓角圖卡。',
    ],
    fields: [
      count('pairs', ['Pairs', '配對組數'], 6, 2, 10),
      mm('side', ['Tile side', '圖卡邊長'], 38, 25, 70),
      mm('radius', ['Corner radius', '圓角半徑'], 6, 1, 18),
    ],
    id: 'G43',
    keywords: 'game match cards flip pairs concentration 記憶遊戲 配對 翻牌 桌遊',
    name: ['Memory tiles', '記憶配對牌'],
    tip: [
      'Use opaque stock with a uniform back. Shuffle face down and turn over two at a time.',
      '選用背面一致的不透光材料。將圖案朝下洗牌，每次翻開兩張找出相同的圖案。',
    ],
  },
  {
    description: [
      'Compare lengths with a staircase of rods divided into equal units.',
      '製作逐級加長的數棒，每一格代表一個單位。',
    ],
    fields: [
      count('rods', ['Number of rods', '數棒支數'], 10, 2, 15),
      mm('unit', ['Unit length', '單位長度'], 16, 10, 30),
      mm('height', ['Rod width', '棒寬'], 13, 9, 30),
    ],
    id: 'G44',
    keywords: 'math addition number length measure 教具 數學 加法 計數 長度',
    name: ['Counting rods', '階梯數棒'],
    tip: [
      'Line up the left edges. Place two short rods end to end to find their sum on a longer rod.',
      '將數棒靠左對齊。把兩支短棒首尾相接，找出等長的數棒，就能看出兩數的和。',
    ],
  },
  {
    description: [
      'Cut a landscape cover and a plain back with matching binding holes.',
      '製作山景封面與素面封底，兩片的裝訂孔彼此對齊。',
    ],
    fields: [
      mm('width', ['Cover width', '封面寬度'], 110, 65, 240),
      mm('height', ['Cover height', '封面高度'], 155, 85, 320),
      count('holes', ['Binding holes', '裝訂孔數'], 6, 2, 30),
      mm('pitch', ['Hole spacing', '孔中心距'], 25, 6, 100),
      mm('inset', ['Binding edge to center', '裝訂邊到孔中心'], 7, 4, 18),
      hole,
    ],
    id: 'G45',
    keywords: 'journal book cover binding rings punch 筆記本 裝訂 活頁 手帳',
    name: ['Notebook covers', '筆記本封面組'],
    tip: [
      'Measure your paper from the first hole center to the last and divide by the number of gaps. Bind both covers with loose rings.',
      '量出內頁第一孔到最後一孔的中心距，除以間隔數即為孔距。用活頁圈串起封面、內頁與封底。',
    ],
  },
  {
    description: [
      'Step the tabs down one edge so every section stays visible.',
      '讓標籤沿側邊依序錯開，方便快速翻到各章節。',
    ],
    fields: [
      count('tabs', ['Dividers', '分頁張數'], 3, 2, 8),
      mm('width', ['Page width', '頁寬'], 82, 45, 220),
      mm('height', ['Page height', '頁高'], 136, 65, 300),
      mm('reach', ['Tab extension', '標籤凸出長度'], 12, 8, 25),
    ],
    id: 'G46',
    keywords: 'tabbed file folder planner organizer tabs 分類 索引標籤 文件夾 分隔頁',
    name: ['Stepped index dividers', '階梯索引分頁'],
    tip: [
      'Cut from stiff card, stack in numerical order and punch the left edge to match your binder.',
      '使用硬卡紙切割，依編號疊好後，照活頁夾的孔位在左側打孔。',
    ],
  },
  {
    description: [
      'Hold a book open with two curved wings and a fitted thumb opening.',
      '利用拇指孔和兩側弧形翼片，單手就能攤開書頁。',
    ],
    fields: [
      mm('span', ['Wing span', '兩翼總寬'], 110, 80, 160),
      mm('thumb', ['Thumb hole diameter', '拇指孔徑'], 23, 15, 32),
      mm('rim', ['Ring width', '指環寬度'], 6, 4, 10),
    ],
    id: 'G47',
    keywords: 'book reading thumb ring spreader 書夾 閱讀 書頁固定器 指環',
    name: ['Thumb page holder', '拇指壓書器'],
    tip: [
      'Test the thumb opening on scrap. Smooth the edges before resting the wings across the pages.',
      '先用邊料試切拇指孔。將邊緣磨圓，再把兩翼平放在左右書頁上。',
    ],
  },
  {
    description: [
      'Wrap a cable around a narrow waist and tuck its ends into opposing slots.',
      '將線材繞在束腰處，兩端分別卡入相對的凹槽。',
    ],
    fields: [
      mm('length', ['Overall length', '總長'], 92, 65, 145),
      mm('width', ['End width', '兩端寬度'], 42, 32, 65),
      mm('waist', ['Waist width', '腰部寬度'], 22, 14, 40),
      mm('slot', ['Cord slot width', '卡線槽寬'], 3, 1.5, 8),
    ],
    id: 'G48',
    keywords: 'cable keeper organizer earphone wrap charger 收線 線材 耳機 充電線',
    name: ['Cord winder', '繞線板'],
    tip: [
      'Test the slot on scrap with your cord. Round the edges and wrap loosely to avoid tight bends.',
      '先用邊料試切卡線槽，確認線材能放入。磨圓板邊，鬆鬆繞線以免過度彎折。',
    ],
  },
  {
    description: [
      'Read angles from the right-hand zero with long marks every ten degrees.',
      '從右側零度起讀，每十度以長刻線標示。',
    ],
    fields: [
      mm('diameter', ['Diameter', '直徑'], 160, 130, 290),
      mm('hole', ['Center hole diameter', '中心孔徑'], 3, 1, 6),
    ],
    id: 'G49',
    keywords: 'semicircle angle degrees ruler geometry 角度 半圓尺 幾何 刻度',
    name: ['Semicircular protractor', '半圓量角器'],
    tip: [
      'Use clear stock. Center the hole over the vertex and align the baseline with one ray. Verify a right angle after cutting.',
      '使用透明板材。將中心孔對準頂點，基準線對齊角的一邊。切好後用直角校對。',
    ],
  },
  {
    description: [
      'Frame a name or short line between a tassel eye and a cluster of stars.',
      '在流蘇孔與星芒之間刻上名字或短句。',
    ],
    fields: [mm('length', ['Length', '長度'], 145, 80, 210), mm('width', ['Width', '寬度'], 30, 18, 48), hole],
    id: 'G50',
    keywords: 'reading book name quote ribbon library 書籤 閱讀 姓名 緞帶',
    name: ['Tassel bookmark', '星光流蘇書籤'],
    text: { initial: 'One more chapter', label: ['Inscription', '刻字內容'], maxChars: 48 },
    tip: [
      'Use thin material. Pass a folded cord through the opening and pull both ends through the loop.',
      '選用薄板。將繩子對折穿過圓孔，再把兩端穿入繩圈拉緊。',
    ],
  },
];
