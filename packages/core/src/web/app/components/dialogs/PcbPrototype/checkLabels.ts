import { errors } from './alignment/registration';

// Localize only at the display boundary. The source messages and instructions
// also identify grouped checks and the field that should receive focus.
const labels: Record<string, string> = {
  'A copper layer is required.': '請指定至少一個銅層。',
  'Ambiguous coordinate. Specify the fixed format or export decimals.':
    '座標格式不明，請指定固定格式或匯出含小數點的座標。',
  'Assign PTH or NPTH intent.': '請指定孔型為 PTH 或 NPTH。',
  'Assign this layer before continuing.': '請先指定圖層用途。',
  'Board contours intersect or are incomplete.': '板框輪廓相交或不完整。',
  'Board exceeds the selected lens field.': '板框超出所選鏡頭的工作範圍。',
  'Check format and zero suppression.': '請檢查座標格式和省零方式。',
  'Check mirrored artwork.': '請確認圖稿是否已鏡射。',

  'Choose a connection method for this PTH.': '請選擇鍍通孔的導通方式。',
  'Confirm the handoff notes after these changes.': '變更後請再次確認交接備註。',
  'Confirm this board has no holes or import a drill file.': '請確認此板無需鑽孔，或匯入鑽孔檔。',
  'Conflicting Job, X2 or filename roles. Assign this layer explicitly.':
    'Job、X2 或檔名的圖層資訊衝突，請手動指定用途。',
  'Copper edits connect previously separate copper regions.': '修改後，原本分離的銅箔區域已相連。',
  'Copper extends beyond the board or into a cutout.': '銅箔超出板框或延伸至挖空區。',
  'Drill files contain holes. Clear the no-holes confirmation.': '鑽孔檔含有孔位，請取消無孔確認。',
  'Duplicate file name.': '檔名重複。',
  [errors.axis]: '量測點順序與翻面後的板子不符。',
  [errors.invalid]: '請確認對位座標和容差。',
  [errors.line]: '請選取三個相異且不共線的點。',
  [errors.missing]: '翻面後請輸入三個實測點。',

  [errors.references]: '請選擇三個 CAD 基準點。',
  [errors.tolerance]: '最大對位誤差超出容差。',
  'Expanded PCB files exceed 10 MiB.': 'PCB 檔案解壓後超過 10 MiB。',
  'Expected one board with a closed outer boundary.': '請使用單片電路板，並確認外框封閉。',
  'Explain how you verified the plating assignment.': '請說明如何確認孔壁是否鍍銅。',
  'Explain the change in plating intent.': '請說明變更孔型的原因。',
  'Explain the exclusion.': '請說明排除此孔的原因。',
  'Gerber drill artwork is unsupported. Re-export the drill file as Excellon.':
    '不支援 Gerber 鑽孔圖，請改用 Excellon 格式匯出鑽孔檔。',
  'Include a drill file with 1–1024 holes.': '請提供包含 1–1024 個孔位的鑽孔檔。',
  'Include both copper faces or enter the known annular width.': '請提供雙面銅層或輸入已知的孔環寬度。',
  'Incomplete drill program.': '鑽孔程式不完整。',
  'Incomplete Gerber file.': 'Gerber 檔案不完整。',
  'Inner copper, multilayer and blind/buried drills are unsupported.': '不支援內銅層、多層板、盲孔或埋孔。',
  'Invalid or encrypted ZIP.': 'ZIP 檔案無效或已加密。',
  'Invalid PCB project. Open a .beampcb file saved by Beam Studio.':
    'PCB 專案無效，請開啟 Beam Studio 儲存的 .beampcb 檔。',
  'Invalid stock. Import a template with disjoint, plated holes.': '板材無效，請匯入含有鍍通孔且孔位不重疊的模板。',
  'Missing board outline.': '缺少板框。',
  'Missing copper layer.': '缺少銅層。',
  'Missing units.': '缺少單位。',
  'Missing valid blank outline.': '缺少有效的空白板框。',
  'Multilayer Job is view-only.': '多層板僅供檢視。',
  'Multiple bottom layers. Select one.': '有多個底層，請只選一個。',
  'Multiple Gerber jobs. Select one revision.': '有多個 Gerber Job，請只選一個版本。',
  'Multiple outline layers. Select one.': '有多個板框，請只選一個。',
  'Multiple top layers. Select one.': '有多個頂層，請只選一個。',
  'Multiple X2 projects or revisions. Select one project.': '有多個 X2 專案或版本，請只選一個。',
  'No copper on bottom.': '底層沒有銅箔。',
  'No copper on top.': '頂層沒有銅箔。',
  'No copper removal area.': '沒有需要去銅的區域。',

  'Pre-plated stock requires an outline and both copper faces.': '預鍍孔板材需要板框和雙面銅層。',
  'Protection extends beyond the board or into a cutout.': '保護區超出板框或延伸至挖空區。',
  'Protection requires a simple, closed contour.': '保護區輪廓必須封閉且不可自交。',
  'Recognized drill file. Select Drill or import the correct file set.':
    '這是鑽孔檔，請選擇「鑽孔」或重新匯入正確的檔案。',
  'Reference layers cannot be used as artwork.': '參考層無法用於加工。',
  'Registered board exceeds the lens field.': '對位後的板框超出工作範圍。',
  'Resolve the mismatch with pre-plated stock.': '孔位與預鍍孔板材不符，請核對板材模板。',
  'Route slots to external drilling.': '槽孔須交由外部鑽孔。',
  'Select a .zip, .csv or ViaGrid .brd file.': '請選取 .zip、.csv 或 ViaGrid .brd 檔案。',
  'Select a single ZIP or individual PCB files.': '請選取一個 ZIP 壓縮檔或個別 PCB 檔案。',
  'Select one bottom copper layer.': '請指定一個底層銅箔圖層。',
  'Select one closed board outline.': '請指定一個封閉的板框。',

  'Select one top copper layer.': '請指定一個頂層銅箔圖層。',
  'Some assignments have no source hole. Reset the drill assignments.': '部分孔位已不存在，請清除失效的孔位設定。',
  'Stock is missing material inside the design. Check the blank outline and cutouts.':
    '板材未完整涵蓋設計範圍，請檢查板框和挖空區。',
  'The corrected diameter must be positive.': '補償後的孔徑必須大於零。',
  'Unrecognized EAGLE blank. Download the linked Standard .brd file or import a CSV.':
    '無法辨識 EAGLE 板材，請下載連結中的 Standard .brd 檔或匯入 CSV。',
  'Unsupported negative or ambiguous file polarity.': '不支援負片或極性不明的檔案。',
  'Use external drilling with MOPA.': '使用 MOPA 時，請選擇外部鑽孔。',
  'X2 coordinate origins disagree. Re-export with a common origin.': 'X2 座標原點不一致，請使用相同原點重新匯出。',
};

const face = (side: string) => (side === 'top' ? '頂層' : '底層');

function translate(text: string): string | undefined {
  if (Object.hasOwn(labels, text)) return labels[text];

  const edge = text.match(/^Board edge clearance ([-\d.]+ mm|unavailable), required ([\d.]+ mm)\.$/);

  if (edge) return '板邊淨距' + (edge[1] === 'unavailable' ? '無法計算' : ' ' + edge[1]) + '，至少需 ' + edge[2] + '。';

  const margin = text.match(
    /^(top|bottom) (PTH ring|NPTH copper clearance) ([-\d.]+ mm|unavailable), required ([\d.]+ mm) at (Ø[\d.]+ mm)( \(nominal fallback\))?\.$/,
  );

  if (margin) {
    const [, side, rule, actual, minimum, diameter, fallback] = margin;
    const label = rule === 'PTH ring' ? ' PTH 孔環' : ' NPTH 避銅淨距';

    return (
      face(side) +
      label +
      (actual === 'unavailable' ? '無法計算' : ' ' + actual) +
      '，至少需 ' +
      minimum +
      (fallback ? '（原始孔徑 ' : '（孔徑 ') +
      diameter +
      '）。'
    );
  }

  const gap = text.match(
    /^(Duplicate or overlapping hole|Insufficient clearance to hole) (#\d+)\. Gap ([-\d.]+ mm), required ([\d.]+ mm)\.$/,
  );

  if (gap) {
    return (
      '與孔位 ' +
      gap[2] +
      (gap[1].startsWith('Duplicate') ? ' 重複或重疊' : ' 的淨距不足') +
      '。間距 ' +
      gap[3] +
      '，至少需 ' +
      gap[4] +
      '。'
    );
  }

  const pad = text.match(
    /^The (top|bottom) pad at (\([^)]+\) mm) does not cover the stock ring\. Check the pad size and alignment\.$/,
  );

  if (pad) return face(pad[1]) + ' ' + pad[2] + ' 的焊盤未覆蓋板材孔環，請檢查焊盤尺寸和對位。';

  const touch = text.match(
    /^Stock (\([^)]+\) mm) touches retained (top|bottom) copper\. Clear around the hole or revise the layout\.$/,
  );

  if (touch) return '板材孔位 ' + touch[1] + ' 接觸' + face(touch[2]) + '保留的銅箔，請清除孔周圍的銅箔或修改佈局。';

  for (const [pattern, replacement] of stockMessages) {
    if (pattern.test(text)) return text.replace(pattern, replacement);
  }
}

const stockMessages: Array<[RegExp, string]> = [
  [
    /^Stock measures ([\d.]+ × [\d.]+ mm)\. Board measures ([\d.]+ × [\d.]+ mm)\. Select matching stock\.$/,
    '板材尺寸為 $1，板框為 $2。請選擇相符的板材。',
  ],
  [
    /^No matching plated hole for (\d+) at (\([^)]+\) mm)\. Check the template revision or use plain stock\.$/,
    '孔位 #$1 $2 沒有相符的鍍通孔，請核對模板版本或改用一般板材。',
  ],
  [
    /^Hole (\d+) at (\([^)]+\) mm) requires (N?PTH Ø[\d.]+ mm)\. Check plating and diameter\.$/,
    '孔位 #$1 $2 需要 $3，請核對孔型和孔徑。',
  ],
  [
    /^Hole (\d+) overlaps stock (\([^)]+\) mm)\. Correct its position in CAD\.$/,
    '孔位 #$1 與板材孔位 $2 重疊，請在 CAD 中修正位置。',
  ],
  [/^Stock hole (\([^)]+\) mm) crosses the outline or a cutout\.$/, '板材孔位 $1 超出板框或跨入挖空區。'],
  [/^Duplicate drill assignment at (\([^)]+\) mm)\. Select one drill file\.$/, '孔位 $1 重複指定，請只選一個鑽孔檔。'],
  [/^(\d+) additional stock conflicts\.$/, '另有 $1 項板材衝突。'],
];

export function checkLabel(message: string, zh: boolean): string {
  if (!zh) return message;

  // A filename can contain separators. Only interpret the final instruction.
  const separator = ' · ';
  const index = message.lastIndexOf(separator);

  if (index < 0) return translate(message.replace(/^Error: /, '')) ?? message;

  const start = index + separator.length;
  const translated = translate(message.slice(start));

  return translated ? message.slice(0, start) + translated : message;
}
