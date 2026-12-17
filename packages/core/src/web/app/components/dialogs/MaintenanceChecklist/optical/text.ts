/**
 * Words of the optical alignment guide. The Traditional Chinese text is the
 * prototype's, tuned with the product owner; keep its fixed terms (打點, 圓痕,
 * 固定片, 止付螺絲, 第三鏡入光口, 噴嘴口). English follows FLUX help article 4-10:
 * pulse, screws holder, 3rd mirror entrance.
 */
import type { Banner, FireVariant, GuideState, HintKey, Suggestion, TodoRow } from './guide';
import { hyp, type MirrorId, mirrorOf, type ScrewKey, type StageId, STAGES, type TapeSpot, type Vec } from './profile';

/** `copy('English', '中文')` from the app's language store. */
export type Copy = (en: string, zh: string) => string;

export const mirrorName = (c: Copy, m: MirrorId) =>
  ({ m1: c('1st mirror', '第一鏡'), m2: c('2nd mirror', '第二鏡'), m3: c('3rd mirror', '第三鏡') })[m];
/** Where the mirror is, to follow its name: "… is at the rear left corner". */
export const mirrorPlace = (c: Copy, m: MirrorId) =>
  ({
    m1: c('at the rear left corner of the machine', '在機器左後角'),
    m2: c('at the left end of the gantry', '在橫桿左端'),
    m3: c('on the laser head', '在雷射頭上'),
  })[m];
export const mirrorView = (c: Copy, m: MirrorId) =>
  ({
    m1: c('seen from behind, on the right', '從後面看在右手邊'),
    m2: c('seen from the left side of the machine', '從機器左側看'),
    m3: c('seen from the front of the machine', '從機器正面看'),
  })[m];
export const spotName = (c: Copy, w: TapeSpot) =>
  ({
    m1f: c('front of the 1st mirror', '第一鏡前'),
    m2: c('2nd mirror', '第二鏡'),
    m3in: c('3rd mirror entrance', '第三鏡入光口'),
    nozzle: c('nozzle', '噴嘴口'),
  })[w];
export const screwName = (c: Copy, k: ScrewKey) =>
  ({
    BL: c('Bottom-left', '左下'),
    BR: c('Bottom-right', '右下'),
    TL: c('Top-left', '左上'),
    TR: c('Top-right', '右上'),
  })[k];

const FRACTIONS: Record<number, string> = { 1: '⅛', 2: '¼', 3: '⅜', 4: '½' };

export const fraction = (n: number) => FRACTIONS[Math.abs(n)] || Math.abs(n) + '/8';
export const dirName = (c: Copy, v: Vec) =>
  [
    c('right', '右'),
    c('lower right', '右下'),
    c('bottom', '下'),
    c('lower left', '左下'),
    c('left', '左'),
    c('upper left', '左上'),
    c('top', '上'),
    c('upper right', '右上'),
  ][((Math.round(Math.atan2(v[1], v[0]) / (Math.PI / 4)) % 8) + 8) % 8];
export const instruction = (c: Copy, s: Suggestion) =>
  c(
    `${screwName(c, s.k)} screw, ${fraction(s.n)} turn ${s.n > 0 ? 'clockwise' : 'counter-clockwise'}`,
    `${screwName(c, s.k)}螺絲，${s.n > 0 ? '順時針' : '逆時針'} ${fraction(s.n)} 圈`,
  );
/** Where the pulse lands on the bed drawing. */
export const pointLabel = (c: Copy, at: string) =>
  ({
    bottom: c('Front', '前方'),
    BR: c('Bottom right', '右下'),
    center: c('Centre', '中央'),
    left: c('Left', '左邊'),
    mid: c('Middle', '中間'),
    park: '',
    right: c('Right', '右邊'),
    TL: c('Top left', '左上'),
    top: c('Back', '後方'),
  })[at] ?? '';

export function bannerText(c: Copy, b: Banner): string {
  switch (b.key) {
    case 'still':
      return c(
        'The dot did not move. Check that the screw really turned and the tape is new.',
        '點沒有移動。確認螺絲有轉到，膠帶也換成新的了。',
      );
    case 'farther':
      return c(
        'The dot moved further away. Check the direction: clockwise turns to the right.',
        '點離得更遠了。確認轉向：順時針是往右轉。',
      );
    case 'slipped':
      return c('It shifted while locking. Adjust once more.', '鎖回時跑掉了，再調一次。');
    case 'nozzleNoDot':
      return c(
        'Still no dot at the nozzle. Going back to check the 1st and 2nd mirrors.',
        '噴嘴一直沒有點，回頭檢查第一、二鏡。',
      );
    case 'recheck':
      return c('Going back to check the 1st and 2nd mirrors.', '回頭檢查第一、二鏡。');
    case 'interrupted':
      return c(
        'A cover opened while pulsing. Put on new tape and pulse again.',
        '打點時蓋子打開了，重貼膠帶再打一次。',
      );
    case 'machineError':
      return c(`The machine did not finish: ${b.detail}`, `機器沒有完成：${b.detail}`);
    case 'closer':
      return c(
        `Closer: ${b.m === 'm3' ? 'from the centre' : 'apart'} ${b.from.toFixed(1)} → ${b.to.toFixed(1)} mm.`,
        `近了：${b.m === 'm3' ? '離中心' : '相距'} ${b.from.toFixed(1)} → ${b.to.toFixed(1)} mm。`,
      );
    case 'mirrorOk':
      return c(`The ${mirrorName(c, b.m)} is fine.`, `${mirrorName(c, b.m)}正常。`);
    case 'nearOk':
      return c('Aligned at close range. Checking the full distance again.', '近距離對上了，拉回全程再確認。');
    case 'brOk':
      return c('Bottom right passes. Check the centre again.', '右下角合格。回頭再確認中央。');
    case 'centerOk':
      return c('The centre passes. Now the bottom right.', '中央合格。接著看右下角。');
    case 'spotOk':
      return c('The spot is fine.', '光斑正常。');
    case 'm12Ok':
      return c('The 1st and 2nd mirrors are fine. The problem is at the 3rd mirror.', '第一、二鏡正常，問題在第三鏡。');
    case 'm1First':
      return c('The two dots do not overlap. Start with the 1st mirror.', '兩點沒有重合。先查第一鏡。');
    case 'stopped':
      return c('Stopped', '已停止');
  }
}

export function hintText(c: Copy, hint: HintKey): string {
  return {
    backNotLeaned: c('The back cover is not back in place', '後蓋還沒靠回'),
    bottomOpen: c('The bottom cover is not closed', '底蓋沒有關好'),
    closeLidAfter: c('Tape on? Close the lid', '貼好後關上上蓋'),
    closeLidToFire: c('Close the lid to pulse', '關上上蓋就能打點'),
    firing: c('Pulsing. Keep the lid closed', '打點中，先別開上蓋'),
    leanBack: c('Tape on? Put the back cover back in place. No screws needed', '貼好後靠回後蓋，不用鎖螺絲'),
    leanBackFirst: c('Put the back cover back in place first', '先靠回後蓋'),
    lidStillOpen: c('The lid is still open', '上蓋還開著'),
    needBackOff: c('Take off the back cover first to reach the 1st mirror', '先拿開後蓋，才碰得到第一鏡'),
    needBackOffSpot: c(
      'Take off the back cover first to reach the front of the 1st mirror',
      '先拿開後蓋，才貼得到第一鏡前',
    ),
    noSensors: c('Reading the cover sensors…', '正在確認機蓋狀態…'),
    openLidStick: c('Open the lid to put on the tape', '先打開上蓋貼膠帶'),
    openLidSwap: c('Open the lid to change the tape', '先打開上蓋換膠帶'),
    tickAll: c('Tick each item when done. All ticked to pulse', '做完一項勾一項，全部勾完才能打點'),
  }[hint];
}

export const rowText = (c: Copy, row: TodoRow) =>
  row.k === 'lock'
    ? row.m === 'm3'
      ? c(
          'Hold the screw with pliers and tighten the 3 nuts clockwise with the wrench',
          '鉗子夾住螺絲，扳手順時針鎖緊 3 顆螺帽',
        )
      : c(
          'Put the screws holder back and tighten the set screws half a turn each, in turns',
          '套回固定片，止付螺絲每次半圈輪流鎖緊',
        )
    : row.spot === 'nozzle'
      ? c('One layer of new tape on the nozzle', '噴嘴口貼一層新膠帶')
      : row.spot === 'm3in'
        ? c(
            'Lay two fresh layers flat and vertical across the 3rd mirror entrance',
            '在第三鏡入光口直貼兩層新膠帶，平整覆蓋',
          )
        : c(`New tape on the ${spotName(c, row.spot)}`, `${spotName(c, row.spot)}的膠帶換成新的`);

/** The cover row of a checklist: what the sensors still want, or that they are satisfied. */
export const coverRowText = (c: Copy, cv: { m1: boolean; ok: boolean }, backOpen: boolean) =>
  cv.ok
    ? cv.m1
      ? c('Back cover and lid are closed', '後蓋、上蓋都關好了')
      : c('The lid is closed', '上蓋關好了')
    : cv.m1 && backOpen
      ? c('Put the back cover back in place. No screws needed', '靠回後蓋，不用鎖螺絲')
      : c('Close the lid', '關上上蓋');

const stageWhere = (c: Copy, st: StageId) =>
  ({
    k0: c('The 3rd mirror entrance is on the left side of the laser head. ', '第三鏡入光口在雷射頭左側。'),
    m1: c(
      'The 2nd mirror is at the left end of the gantry; the 1st mirror shines onto it. ',
      '第二鏡在橫桿左端，第一鏡的光會打在這裡。',
    ),
    m2: c(
      'The 3rd mirror entrance is on the left side of the laser head, facing the 2nd mirror. ',
      '第三鏡入光口在雷射頭左側，第二鏡的光會打在這裡。',
    ),
    m3: '',
    m3b: '',
    q: c('The nozzle is at the very bottom of the laser head. ', '噴嘴口在雷射頭最下方。'),
    sp: '',
  })[st];

/** From where to look at the tape of a two-dot stage. */
export const stageView = (c: Copy, st: StageId) =>
  ({
    k0: c('Look at the tape from the left side of the machine', '從機器左側，面對膠帶看'),
    m1: c('Look at the tape from behind the machine', '從機器後方，面對膠帶看'),
    m2: c('Look at the tape from the left side of the machine', '從機器左側，面對膠帶看'),
    m3: '',
    m3b: '',
    q: '',
    sp: '',
  })[st];

export type FireCopy = { eye?: string; h?: string; ins?: string[]; list?: boolean; p?: string };
/** Heading and body of the screen before a pulse run. The word order is the order of the hands. */
export function fireCopy(c: Copy, S: GuideState, sc: { st: StageId; v: FireVariant }): FireCopy {
  const st = STAGES[sc.st],
    where = spotName(c, st.tape),
    m = mirrorOf(sc.st),
    layersEn = st.layers === 1 ? 'one layer' : 'two layers',
    layersZh = st.layers === 1 ? '一層' : '兩層';
  const moved = S.tapeAt && S.tapeAt !== st.tape;
  // Every tape change names its place.
  const fresh =
    st.tape === 'nozzle'
      ? c('Put one layer of new tape on the nozzle', '在噴嘴口貼一層新膠帶')
      : c(`Replace the tape on the ${where} with new tape`, `把${where}的膠帶換成新的`);
  const strip = c(
    'Cut a long strip. Stick one end over the nozzle and press a ring mark into it; pull the spare length towards the front of the machine. ',
    '剪一長條，一端貼住噴嘴口、壓出圓痕，多留的那段拉向機器正面。',
  );
  const press =
    st.tape === 'm3in'
      ? c('Lay two layers of tape flat and vertical across the entrance.', '將兩層膠帶直貼在入光口上，平整覆蓋即可。')
      : c('Press a ring mark into it.', '壓出圓痕。');

  if (sc.v === 'confirm') {
    return {
      h: c('Confirm with a deep mark halfway between the two positions', '在兩個位置的中間補打一個深點確認'),
      p: c(
        `Still a single dot afterwards means it is fine. Leave the tape on the ${where} as it is.`,
        `打完還是只有一個點，就確定沒問題。${where}的膠帶留著別換。`,
      ),
    };
  }

  if (sc.v === 'adjust') {
    return {
      eye:
        c(`${mirrorName(c, m)} · round ${S.rounds[m]}`, `${mirrorName(c, m)}・第 ${S.rounds[m]} 輪`) +
        (sc.st === 'm3b' ? c(' · bottom right', '・右下角') : ''),
      ins: (S.sug ?? []).map((s) => instruction(c, s)),
      list: true,
    };
  }

  if (sc.v === 'lock') {
    return {
      h:
        m === 'm3'
          ? c('Tighten the 3rd mirror nuts, then check once more', '鎖緊第三鏡的螺帽，再確認一次')
          : c(
              `Put the ${mirrorName(c, m)} screws holder back, then pulse once more to check`,
              `裝回${mirrorName(c, m)}的固定片，再打一次確認`,
            ),
      list: true,
    };
  }

  if (sc.st === 'sp') {
    return {
      h:
        sc.v === 'again'
          ? c('Put new tape in front of the 1st mirror and pulse again', '在第一鏡前貼一段新膠帶，再打一次')
          : c('Check the spot: put tape in front of the 1st mirror', '確認光斑：在第一鏡前貼一段膠帶'),
      p: c(
        'Stand the tape between the laser tube outlet and the 1st mirror, facing the tube. The machine fires one pulse to check the tube’s spot.',
        '將膠帶立在雷射管出口與第一鏡之間，正對雷射管。機器只打一發，用來檢查雷射管的光斑。',
      ),
    };
  }

  if (sc.v === 'again') {
    return { h: c(`${fresh}, then pulse again`, `${fresh}，再打一次`), p: st.tape === 'nozzle' ? strip : press };
  }

  if (sc.st === 'm3b') {
    return {
      h: c('Now the bottom right: put one layer of new tape on the nozzle', '換到右下角：在噴嘴口貼一層新膠帶'),
      p: c('Same as before. The head moves to the bottom right for one pulse.', '貼法一樣。雷射頭會移到右下角打一發。'),
    };
  }

  if (sc.st === 'm3' && S.seen3) {
    return {
      h: c('Back to the centre: put one layer of new tape on the nozzle', '回到中央：在噴嘴口貼一層新膠帶'),
      p: c('Same as before. The head moves to the centre for one pulse.', '貼法一樣。雷射頭會移到中央打一發。'),
    };
  }

  const tail =
    sc.st === 'm3'
      ? strip + c('The head moves to the centre for one pulse.', '雷射頭會移到中央打一發。')
      : sc.st === 'q'
        ? c('Press it with a finger afterwards to leave a round ring mark.', '貼好後用手指壓一下，留下圓形壓痕。')
        : press;

  return {
    h: moved
      ? c(
          `Peel the tape off the ${spotName(c, S.tapeAt!)}, then put ${layersEn} on the ${where}`,
          `撕掉${spotName(c, S.tapeAt!)}的膠帶，改在${where}貼${layersZh}`,
        )
      : c(`Put ${layersEn} of tape on the ${where}`, `在${where}貼${layersZh}膠帶`),
    p: stageWhere(c, sc.st) + tail,
  };
}

/** How far the nozzle dot is from the ring centre, in the words of the report screen. */
export const nozzleReadout = (c: Copy, p: Vec) =>
  c(`${dirName(c, p)} edge of the ring mark`, `在圓痕的${dirName(c, p)}邊`);
export const relativeReadout = (c: Copy, p: Vec) =>
  c(`${dirName(c, p)} · about ${hyp(p).toFixed(1)} mm`, `${dirName(c, p)}・約 ${hyp(p).toFixed(1)} mm`);
