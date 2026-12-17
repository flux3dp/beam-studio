import React from 'react';

import { CheckCircleFilled } from '@ant-design/icons';
import { Button, Checkbox, Progress } from 'antd';

import {
  backFigure,
  bedFigure,
  cleanFigure,
  closeupFigure,
  mountFigure,
  spotFigure,
  TOOL_IDS,
  toolFigure,
} from './figures';
import type { ToolId } from './figures';
import { fireState, listRows, planFor } from './guide';
import type { Action, GuideState } from './guide';
import styles from './index.module.scss';
import { hyp, mirrorOf, NOZ, POSITIONS, STAGES } from './profile';
import type { MirrorId } from './profile';
import { Drawing, Report } from './Report';
import { fireCopy, hintText, mirrorName, mirrorPlace, mirrorView, pointLabel, rowText, spotName } from './text';
import type { Copy } from './text';

interface StepOptions {
  c: Copy;
  dispatch: (action: Action) => void;
  finish: () => void;
  fire: () => void;
  state: GuideState;
  stop: () => void;
}
export interface View {
  action?: React.ReactNode;
  art?: React.ReactNode;
  body: React.ReactNode;
  hint?: string;
}

export function stepView({ c, dispatch, finish, fire, state: s, stop }: StepOptions): View {
  const sc = s.scr;
  const tubeLabel = c('Tube', '雷射管');
  const next = (action: Action, disabled = false, text = c('Next', '下一步')) => (
    <Button disabled={disabled} onClick={() => dispatch(action)} type="primary">
      {text}
    </Button>
  );
  const check = (k: string, label: string) => (
    <Checkbox checked={!!s.chk[k]} onChange={(e) => dispatch({ k, type: 'check', value: e.target.checked })}>
      {label}
    </Checkbox>
  );
  const mount = (m: MirrorId, mode?: 'holder' | 'nut') => (
    <>
      <Drawing figure={mountFigure(m, mode ? null : s.sug, mode)} label={mirrorName(c, m)} />
      <span>
        {mirrorName(c, m)} · {mirrorPlace(c, m)}
        <br />
        {mirrorView(c, m)}
      </span>
    </>
  );
  const tick = c('Confirm the step to continue.', '完成後請打勾，才能繼續。');

  if (sc.id === 'fire') {
    const { st, v } = sc;
    const { tape } = STAGES[st];
    const m = mirrorOf(st);
    const gate = fireState(s);
    const copy = fireCopy(c, s, sc);
    const plan = planFor(s, st);
    const bed = bedFigure({
      head: s.busy ? plan[Math.min(s.fired, plan.length - 1)].p : POSITIONS.park,
      ...(s.busy ? { tapes: { [tape]: true } } : { marker: tape }),
      points:
        st === 'sp'
          ? []
          : plan.map(({ at, n, p }, i) => ({ done: s.busy && i < s.fired, label: pointLabel(c, at), n, p })),
      tubeLabel,
    });
    const picture =
      st === 'sp' && !s.busy
        ? spotFigure({ mirror: mirrorName(c, 'm1'), tape: c('Tape', '膠帶'), tube: tubeLabel })
        : bed;

    return {
      action: s.busy ? (
        <Button danger onClick={stop} type="primary">
          {c('Stop', '停止')}
        </Button>
      ) : (
        <Button danger disabled={!gate.ok} onClick={fire} type="primary">
          {v === 'confirm'
            ? c('Keep tape and pulse', '不換膠帶，打點')
            : st === 'sp'
              ? c('Tape ready, pulse once', '貼好了，打一發')
              : c('Tape ready, pulse', '貼好了，打點')}
        </Button>
      ),
      art:
        copy.list && !s.busy ? (
          mount(m, v === 'lock' ? (m === 'm3' ? 'nut' : 'holder') : undefined)
        ) : (
          <Drawing figure={picture} label={c('Machine from above', '機器俯視圖')} />
        ),
      body: s.busy ? (
        <>
          <h3>{c('Marking the tape', '正在打點')}</h3>
          <p>{c('Keep all covers closed.', '請保持所有機蓋關閉。')}</p>
          <Progress
            format={() => `${s.fired} / ${plan.length}`}
            percent={Math.round((100 * s.fired) / plan.length)}
            status="active"
          />
        </>
      ) : (
        <>
          {copy.eye && <strong>{copy.eye}</strong>}
          {copy.h && <h3>{copy.h}</h3>}
          {copy.ins?.map((line, i) => (
            <h3 key={line}>
              {copy.ins!.length > 1 && `${i + 1}. `}
              {line}
            </h3>
          ))}
          {copy.list && listRows(sc).map((row) => <div key={row.k}>{check(row.k, rowText(c, row))}</div>)}
          <div className={styles.inset}>
            <Drawing figure={closeupFigure(tape)} label={spotName(c, tape)} />
            <div>
              <strong>{spotName(c, tape)}</strong>
              <p>
                {copy.p ||
                  (tape === 'm3in'
                    ? c('Lay two layers flat and vertical.', '兩層膠帶直貼，平整覆蓋。')
                    : c('Use fresh tape before testing again.', '換上新膠帶後再打點。'))}
              </p>
            </div>
          </div>
          {plan.some(({ n }) => n === 3) && (
            <small>
              {v === 'confirm'
                ? c('The deep mark uses three pulses.', '深點先打兩發，間隔 0.3 秒再打一發。')
                : c(
                    'Light mark: one pulse. Deep mark: two, then a third after 0.3 s.',
                    '淺點打一發。深點先打兩發，間隔 0.3 秒再打一發。',
                  )}
            </small>
          )}
        </>
      ),
      hint: gate.hint ? hintText(c, gate.hint) : undefined,
    };
  }

  if (sc.id === 'rep') {
    const nearCenter = sc.pos && s.tap && hyp(s.tap) <= NOZ.round;

    return {
      action: (sc.two || sc.pos) && next({ type: 'confirm' }, !s.tap || !!nearCenter, c('Confirm', '確定')),
      body: <Report c={c} dispatch={dispatch} screen={sc} state={s} />,
      hint: nearCenter
        ? c(
            'Select the clipped mark near the edge, or go back and choose round.',
            '請點選邊緣的缺角印痕，或回上一步選擇圓點。',
          )
        : undefined,
    };
  }

  if (sc.id === 'need') {
    const tools: Record<ToolId, string> = {
      pliers: c('Needle-nose pliers', '尖嘴鉗'),
      spray: c('Alcohol spray', '酒精噴霧'),
      swab: c('Cotton swabs', '棉花棒'),
      t8: c('T8 driver', 'T8 星型起子'),
      tape: c('Double-sided tape', '雙面膠帶'),
      wrench: c('Double-ended wrench', '雙頭扳手'),
    };

    return {
      action: next({ type: 'startCal' }, false, c('Start alignment', '開始校正')),
      body: (
        <>
          <h3>{c('Check the mirrors', '光路需要校正')}</h3>
          <p>
            {c(
              'Allow about 15 minutes. Prepare these tools to find and adjust the affected mirrors.',
              '約需 15 分鐘。請先備妥以下工具，接著逐步找出需要調整的鏡子。',
            )}
          </p>
          <div className={styles.tools}>
            {TOOL_IDS.map((key) => (
              <div key={key}>
                <Drawing figure={toolFigure(key)} />
                {tools[key]}
              </div>
            ))}
          </div>
        </>
      ),
    };
  }

  if (sc.id === 'unlock') {
    const m = sc.m;
    const nuts = m === 'm3';
    const blocked = m === 'm1' && !s.covers?.back;
    const name = mirrorName(c, m);

    return {
      action: next({ type: 'unlocked' }, !s.chk.un || blocked),
      art: mount(m, nuts ? 'nut' : 'holder'),
      body: (
        <>
          <h3>
            {nuts
              ? c('Loosen the three nuts', '鬆開第三鏡的螺帽')
              : c(`Remove the ${name} screws holder`, `取下${name}固定片`)}
          </h3>
          <p>
            {nuts
              ? c(
                  'Hold the screw still with pliers. Turn each nut counter-clockwise with the wrench.',
                  '用尖嘴鉗固定螺絲，再用扳手逆時針轉鬆 3 顆螺帽。',
                )
              : c(
                  'Apply alcohol to the three set screws and wait 10 seconds. Loosen with the T8 driver until the holder comes off.',
                  '在 3 顆止付螺絲上噴酒精，等待 10 秒。用 T8 起子鬆開止付螺絲，取下固定片。',
                )}
          </p>
          {check('un', nuts ? c('All three nuts are loose', '已鬆開 3 顆螺帽') : c('Holder removed', '已取下固定片'))}
        </>
      ),
      hint: blocked ? c('Remove the back cover first.', '請先拿開後蓋。') : !s.chk.un ? tick : undefined,
    };
  }

  if (sc.id === 'step') {
    if (sc.k === 'clean') {
      return {
        action: next({ type: 'stepNext' }, false, c('Mirror clean', '鏡面已清潔')),
        art: <Drawing figure={cleanFigure()} label={mirrorName(c, 'm1')} />,
        body: (
          <>
            <h3>{c('Inspect the first mirror', '檢查第一鏡鏡面')}</h3>
            <p>
              {c(
                'If dusty or hazy, wipe gently with a cotton swab and a little alcohol. Let it dry before continuing.',
                '如有灰塵或霧狀髒污，用棉花棒沾少量酒精輕輕擦拭，等鏡面乾燥後再繼續。',
              )}
            </p>
          </>
        ),
      };
    }

    const off = sc.k === 'backoff';
    const sensed = s.covers?.back === off;

    return {
      action: next({ type: 'stepNext' }, !s.chk.back || !sensed),
      art: (
        <>
          <Drawing figure={backFigure(off)} label={c('Back cover', '後蓋')} />
          {c('Rear view. The first mirror is on your right.', '從機器後方看，第一鏡在右手邊。')}
        </>
      ),
      body: (
        <>
          <h3>{off ? c('Remove the back cover', '拆下後蓋') : c('Refit the back cover', '鎖回後蓋')}</h3>
          <p>
            {off
              ? c(
                  'Remove and keep the four screws with the T8 driver. Lift off the long panel over the tube.',
                  '用 T8 起子拆下並收好背面 4 顆螺絲，往上取下雷射管上方的長蓋板。',
                )
              : c(
                  'Seat the panel and tighten all four screws with the T8 driver.',
                  '將後蓋放回原位，用 T8 起子鎖緊 4 顆螺絲。',
                )}
          </p>
          {check('back', off ? c('Cover removed', '已取下後蓋') : c('Cover fastened', '已鎖回後蓋'))}
        </>
      ),
      hint: !sensed ? c('Waiting for the back cover sensor.', '等待後蓋感測確認。') : !s.chk.back ? tick : undefined,
    };
  }

  if (sc.id === 'mile') {
    return {
      action: next(
        { type: 'next' },
        false,
        sc.m === 'm1' ? c('Refit the back cover', '鎖回後蓋') : c('Check the third mirror', '檢查第三鏡'),
      ),
      body: (
        <h3>
          <CheckCircleFilled /> {c(`${mirrorName(c, sc.m)} aligned`, `${mirrorName(c, sc.m)}校正完成`)}
        </h3>
      ),
    };
  }

  const done = sc.id === 'done';

  return {
    action: (
      <Button disabled={!s.tapeGone || !s.covers || s.covers.back} onClick={finish} type="primary">
        {c('Log inspection', '完成並記錄')}
      </Button>
    ),
    body: (
      <>
        <h3>
          <CheckCircleFilled />{' '}
          {done ? c('Alignment complete', '校正完成') : c('The optical path is aligned', '光路正常')}
        </h3>
        <p>
          {done
            ? (['m1', 'm2', 'm3'] as const)
                .filter((m) => s.adjusted[m])
                .map((m) =>
                  c(`${mirrorName(c, m)} · ${s.rounds[m]} rounds`, `${mirrorName(c, m)}・調整 ${s.rounds[m]} 輪`),
                )
                .join(' / ')
            : c('The two corner marks overlap. No adjustment is needed.', '左上與右下的點重合，不需要調整。')}
        </p>
        {s.adjusted.m3 && <p>{c('Run camera calibration next.', '調過第三鏡，接著請執行相機校正。')}</p>}
        <Checkbox checked={s.tapeGone} onChange={(e) => dispatch({ type: 'tapeGone', value: e.target.checked })}>
          {c('I removed all tape from the machine', '我已撕掉機器內的所有膠帶')}
        </Checkbox>
      </>
    ),
    hint: s.covers?.back ? c('Refit the back cover.', '請裝回後蓋。') : undefined,
  };
}
