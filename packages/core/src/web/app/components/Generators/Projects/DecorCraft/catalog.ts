import { choice, count, mm, when } from '../fields';
import type { Project } from '../types';

const stock = mm('stock', ['Sheet thickness', '板材厚度'], 3, 1.5, 6, 0.05);
const fit = mm('fit', ['Slot adjustment', '槽寬增減量'], 0, -0.3, 0.4, 0.05);

export const projects: Project[] = [
  {
    check: ({ diameter, hand, hardware, nut, stock, thread }) => {
      if (!hardware) return;

      const short = Number((stock + nut - thread).toFixed(2));

      if (short > 0) {
        return {
          key: 'thread',
          message: [
            `Thread is ${short} mm short. Use a thinner dial or a longer shaft.`,
            `螺紋短 ${short} mm。請減薄面板或改用長軸機芯。`,
          ],
        };
      }

      if (hand > diameter / 2) {
        return {
          key: 'hand',
          message: [
            'The hand extends past the dial. Shorten it or increase the diameter.',
            '分針超出鐘面。請縮短分針或增加直徑。',
          ],
        };
      }
    },
    description: [
      'Lay out twelve hour batons and a dotted minute track around your movement.',
      '依機芯軸徑製作帶有時標與分鐘圓點的鐘面。',
    ],
    feedback: ({ diameter, hand, hardware, nut, stock, thread }) => {
      if (!hardware) return;

      const extra = Number((thread - stock - nut).toFixed(2));
      const margin = Number((diameter / 2 - hand).toFixed(2));

      return [
        `${extra} mm of thread left. The minute hand clears the edge by ${margin} mm.`,
        `螺紋餘量 ${extra} mm，分針尖端距鐘面外緣 ${margin} mm。`,
      ];
    },
    fields: [
      mm('diameter', ['Dial diameter', '鐘面直徑'], 180, 70, 450),
      mm('shaft', ['Shaft opening', '軸孔直徑'], 8.2, 3, 22),
      choice(
        'marks',
        ['Hour labels', '時標樣式'],
        [
          ['Batons', '純刻度'],
          ['Quarters', '四方位'],
          ['Numbers', '全數字'],
          ['Roman', '羅馬數字'],
        ],
      ),
      choice(
        'minutes',
        ['Minute dots', '分鐘刻度'],
        [
          ['Show', '顯示'],
          ['Hide', '隱藏'],
        ],
      ),
      mm('length', ['Hour mark length', '時標長度'], 14, 5, 35),
      mm('inset', ['Edge margin', '邊緣留白'], 6, 3, 30),
      choice(
        'hardware',
        ['Movement fit', '機芯檢查'],
        [
          ['Unmeasured', '待量測'],
          ['Measured', '輸入實測值'],
        ],
      ),
      ...when(
        (v) => v.hardware === 1,
        mm('thread', ['Thread length', '可用螺紋長'], 9, 1, 30),
        mm('stock', ['Dial thickness', '面板厚度'], 3, 0.5, 8),
        mm('nut', ['Hardware depth', '五金佔用厚度'], 4, 0.5, 8),
        mm('hand', ['Minute hand', '分針長度'], 72, 15, 200),
      ),
    ],
    id: 'G21',
    keywords: 'wall clock face hands time movement 時鐘 掛鐘 時針 機芯',
    name: ['Clock dial', '時鐘面板'],
    tip: [
      'Check the threaded shaft length against your sheet and mounting nut. Point the twin bars up.',
      '確認機芯螺紋軸長度足以穿過板材並鎖上螺帽。將雙線時標朝上。',
    ],
  },
  {
    description: [
      'Space flower stems across a vase with a removable honeycomb grid.',
      '用可取下的蜂巢孔板，讓花枝均勻分布在瓶口。',
    ],
    fields: [
      mm('mouth', ['Inside mouth diameter', '瓶口內徑'], 90, 35, 240),
      mm('rim', ['Overlap per side', '單邊搭接寬度'], 8, 4, 20),
      mm('hole', ['Stem opening', '花枝孔徑'], 12, 5, 32),
      mm('web', ['Gap between openings', '孔間淨距'], 4, 2, 12),
    ],
    id: 'G22',
    keywords: 'frog floral arrangement bouquet lid 插花 花器 花束 花瓶蓋',
    name: ['Vase flower grid', '花瓶插花板'],
    tip: [
      'Use water-resistant sheet. Measure the narrowest part of the neck and leave enough overlap to rest on the rim.',
      '選用耐水板材。量取瓶頸最窄處的內徑，預留足夠寬度讓孔板架在瓶口。',
    ],
  },
  {
    description: [
      'Slot two pierced lantern silhouettes together to make a hanging ornament.',
      '將兩片鏤空燈籠造型的板件交叉插合，組成立體吊飾。',
    ],
    fields: [
      mm('width', ['Body width', '燈身寬度'], 68, 40, 150),
      mm('height', ['Total height', '總高度'], 92, 55, 200),
      mm('hole', ['Cord hole diameter', '掛繩孔徑'], 3, 2, 6),
      stock,
      fit,
    ],
    id: 'G23',
    keywords: '3D interlocking hanging lantern mobile 立體 卡榫 燈籠 吊掛',
    name: ['Slotted ornament', '插接式吊飾'],
    tip: [
      'Test the slot on scrap. Slide the piece with the two cord holes down over the other, glue the joint and thread the cord.',
      '先用廢料試切槽寬。將有兩個繩孔的板件由上往下插合，黏牢接縫後穿繩。',
    ],
  },
  {
    description: [
      'Suspend a row of rimmed propagation tubes between two arched feet.',
      '以兩片拱形腳架支撐一排有凸緣的水耕試管。',
    ],
    fields: [
      count('tubes', ['Tubes', '試管數量'], 3, 1, 8),
      mm('opening', ['Tube opening', '試管孔徑'], 21, 10, 40),
      mm('pitch', ['Center spacing', '孔中心距'], 38, 16, 80),
      mm('height', ['Clear height', '板下淨高'], 110, 45, 220),
      stock,
      fit,
    ],
    id: 'G24',
    keywords: 'vase test tube plant cuttings stand vial 花架 水培 扦插 花瓶 植物',
    name: ['Propagation rack', '水耕試管架'],
    tip: [
      'Choose an opening wider than the tube but smaller than its lip. Check tube length and lip spacing. Glue both feet into the shelf before filling.',
      '孔徑要大於管身、小於管口凸緣。確認管長和凸緣間距，將兩片腳架黏入頂板後再裝水。',
    ],
  },
  {
    description: [
      'Repeat two rings of tapered petals around a solid center.',
      '以實心花心為中心，排出內外兩圈漸尖花瓣。',
    ],
    fields: [
      mm('diameter', ['Outer diameter', '外徑'], 135, 55, 320),
      count('petals', ['Petals per ring', '每圈花瓣數'], 12, 5, 24),
      mm('hub', ['Center diameter', '花心直徑'], 26, 10, 80),
      mm('rim', ['Border width', '外框寬度'], 5, 3, 15),
    ],
    id: 'G25',
    keywords: 'mandala radial lace medallion coaster 窗花 曼陀羅 杯墊 花紋',
    name: ['Cutout rosette', '鏤空花飾'],
    tip: [
      'Reduce the petal count or enlarge the center for sturdier bridges. Lay over a contrasting backing to reveal the pattern.',
      '減少花瓣數或加大花心可加寬連接處。搭配對比色底板，凸顯鏤空圖案。',
    ],
  },
  {
    description: [
      'Frame a short message above a mountain motif on a pointed banner.',
      '在尖尾掛旗上刻上短句，搭配山景圖案。',
    ],
    fields: [
      mm('width', ['Banner width', '旗面寬度'], 135, 65, 300),
      mm('height', ['Total height', '總高度'], 156, 80, 350),
      mm('slot', ['Ribbon slot length', '緞帶槽長度'], 19, 6, 45),
      mm('gap', ['Ribbon slot width', '緞帶槽寬度'], 3, 1.5, 8),
    ],
    id: 'G26',
    keywords: 'sign flag banner ribbon mountain nursery 掛牌 布條 旗幟 兒童房 山景',
    name: ['Wall pennant', '牆面掛旗'],
    text: { initial: 'WANDER', label: ['Message', '文字'], maxChars: 30 },
    tip: [
      'Feed ribbon through both slots from the back. Tie the ends above the point where the banner balances.',
      '將緞帶從背面穿過兩道長槽，調整到旗面平衡後在上方打結。',
    ],
  },
  {
    description: [
      'Cut a mirrored pair of leaf drops with curved vein openings.',
      '成對切出左右對稱的葉形耳墜，搭配弧形鏤空葉脈。',
    ],
    fields: [
      mm('width', ['Leaf width', '葉片寬度'], 22, 14, 48),
      mm('height', ['Drop length', '耳墜長度'], 44, 28, 90),
      mm('hole', ['Jump ring hole', '連接圈孔徑'], 1.8, 1, 4),
    ],
    id: 'G27',
    keywords: 'jewellery jewelry dangle leaf pair 耳飾 耳墜 葉子 首飾',
    name: ['Pierced earrings', '鏤空耳環'],
    tip: [
      'Use lightweight stock. Allow for the sheet thickness and the 2 mm bridge above each hole when choosing jump rings.',
      '選用輕薄板材。挑選連接圈時，請考量板厚與孔上方的 2 mm 邊距。',
    ],
  },
  {
    description: [
      'Wind thread around a curved waist and tuck the ends into twin notches.',
      '將繡線繞在弧形腰部，線頭卡入兩道缺口。',
    ],
    fields: [
      mm('width', ['Card width', '卡片寬度'], 40, 25, 85),
      mm('height', ['Card height', '卡片高度'], 45, 32, 95),
      mm('waist', ['Winding width', '繞線處寬度'], 28, 12, 75),
      mm('notch', ['Notch width', '卡線槽寬度'], 1, 0.5, 3),
    ],
    id: 'G28',
    keywords: 'floss sewing thread spool embroidery 線軸 收線 繡花 十字繡',
    name: ['Thread bobbin', '繡線繞線板'],
    tip: [
      'Tuck the first end into one notch, wrap across the waist, then secure the loose end in the other notch.',
      '將一端卡入缺口，沿腰部橫向繞線，再把另一端固定在第二個缺口。',
    ],
  },
  {
    description: [
      'Space warp notches around a round loom with a center tie hole.',
      '沿圓周均勻排出經線槽，中央留孔方便綁線。',
    ],
    fields: [
      mm('diameter', ['Loom diameter', '織板直徑'], 145, 60, 320),
      count('notches', ['Warp notches', '經線槽數'], 31, 9, 80),
      mm('width', ['Notch width', '槽寬'], 2, 1, 6),
      mm('depth', ['Notch depth', '槽深'], 6, 3, 15),
      mm('hole', ['Center hole', '中心孔徑'], 6, 3, 14),
    ],
    id: 'G29',
    keywords: 'yarn tapestry round warp weaving 織布 毛線 經緯線 編織器',
    name: ['Circular weaving loom', '圓形編織板'],
    tip: [
      'For a continuous over-under spiral, choose an odd count. Tie one warp from each notch to the center.',
      '若要連續一上一下繞圈編織，請選奇數槽。從每個槽各拉一條經線至中心綁好。',
    ],
  },
  {
    description: [
      'Sort skeins along a scalloped edge with room to mark each color.',
      '沿波浪邊分孔收納繡線，每孔上方可標記色號。',
    ],
    fields: [
      count('holes', ['Thread colors', '繡線色數'], 8, 2, 24),
      mm('hole', ['Bundle hole diameter', '線束孔徑'], 10, 5, 22),
      mm('pitch', ['Center spacing', '孔中心距'], 18, 10, 35),
      mm('band', ['Label band height', '標記區高度'], 14, 9, 28),
    ],
    id: 'G30',
    keywords: 'embroidery thread keeper palette sewing cross stitch 刺繡 十字繡 整線 收納 色卡',
    name: ['Embroidery floss organizer', '繡線分線板'],
    tip: [
      'Write a color code above each line. Push a folded bundle through the hole and pull the ends through the loop.',
      '在短線上方寫下色號。將線束對折穿孔，再把線尾穿過線圈固定。',
    ],
  },
];
