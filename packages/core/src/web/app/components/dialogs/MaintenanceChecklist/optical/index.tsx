import React, { useCallback, useEffect, useRef, useState } from 'react';

import { ArrowLeftOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { Alert, Button, Modal } from 'antd';

import i18n from '@core/helpers/i18n';
import useI18n from '@core/helpers/useI18n';

import type { Selection } from '../utils';
import { keySuffix } from '../utils';

import { connectMachine } from './connection';
import { bedFigure } from './figures';
import { fireState, initialGuide, planFor, reduce } from './guide';
import type { Action, GuideState } from './guide';
import { Help } from './Help';
import styles from './index.module.scss';
import type { CoverIssue, OpticalMachine } from './machine';
import { POSITIONS } from './profile';
import { Drawing } from './Report';
import { stepView } from './steps';
import type { View } from './steps';
import type { Copy } from './text';
import { bannerText, mirrorName } from './text';

interface OpticalGuideProps {
  onClose: () => void;
  onComplete: () => void;
  selection: Selection;
}

const progressKey = (id: string) => `maintenance:optical:v1:${id}`;

function loadProgress(id: string): GuideState | null {
  try {
    const item = JSON.parse(localStorage.getItem(progressKey(id)) || 'null') as null | {
      at: number;
      state: GuideState;
    };

    if (!item || !Number.isFinite(item.at) || item.at > Date.now() || Date.now() - item.at >= 86400000) return null;

    const s = item.state;

    if (!['fire', 'mile', 'need', 'rep', 'step', 'unlock'].includes(s.scr.id) || !Array.isArray(s.hist)) return null;

    // The previous session ended with tape removal. A pending report must use fresh marks.
    if (s.scr.id === 'rep') {
      s.scr = { id: 'fire', st: s.scr.st, v: 'again' };
      s.farT = 1;
    }

    // After leaving, all old tape was removed. A retained-tape pulse needs a new pair of marks.
    if (s.scr.id === 'fire' && s.scr.v === 'confirm') {
      s.scr.v = 'again';
      s.farT = 1;
    }

    return {
      ...s,
      backOpened: false,
      busy: false,
      chk: {},
      covers: null,
      lidOpened: false,
      sheet: null,
      shown: null,
      tap: null,
      tapeGone: false,
    };
  } catch {
    return null;
  }
}

function saveProgress(id: string, state?: GuideState) {
  try {
    if (!state) localStorage.removeItem(progressKey(id));
    else localStorage.setItem(progressKey(id), JSON.stringify({ at: Date.now(), state: { ...state, covers: null } }));
  } catch {
    // In private browsing the guide still works for the current visit.
  }
}

function OpticalGuide({ onClose, onComplete, selection }: OpticalGuideProps) {
  const t = useI18n().maintenance;
  const c: Copy = (en, zh) => (i18n.getActiveLang().startsWith('zh') ? zh : en);
  const [saved] = useState(() => loadProgress(selection.key));
  const [state, setState] = useState(() => initialGuide());
  const [machine, setMachine] = useState<OpticalMachine>();
  const [connecting, setConnecting] = useState(false);
  const [issue, setIssue] = useState<CoverIssue>();
  const [leaving, setLeaving] = useState(false);
  const inFlight = useRef(false);
  const finished = useRef(false);
  const dispatch = useCallback((action: Action) => setState((s) => reduce(s, action)), []);
  const { busy, covers, scr, shown } = state;
  const home = scr.id === 'home';
  const complete = scr.id === 'pass' || scr.id === 'done';
  const aligning = !home && scr.id !== 'pass' && scr.id !== 'need' && !('st' in scr && scr.st === 'q');
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!machine) return undefined;

    const unsubscribe = machine.watchCovers((value, reason) => {
      setIssue(reason);
      dispatch({ covers: value, type: 'covers' });
    });

    return () => {
      machine.stop();
      unsubscribe();
    };
  }, [dispatch, machine]);

  useEffect(() => {
    if (complete) saveProgress(selection.key);
    else if (!home && !busy) saveProgress(selection.key, state);
  }, [home, complete, busy, selection.key, state]);

  const page = JSON.stringify(scr);

  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [page]);

  const connect = async (resume = false) => {
    if (inFlight.current) return;

    inFlight.current = true;
    setConnecting(true);
    setIssue(undefined);
    setMachine(undefined);
    try {
      const active = await connectMachine(selection);

      setMachine(active);

      if (home) setState(resume && saved ? saved : reduce(initialGuide(), { type: 'start' }));
    } catch {
      setIssue('offline');
    } finally {
      inFlight.current = false;
      setConnecting(false);
    }
  };

  const fire = async () => {
    if (inFlight.current || !machine || scr.id !== 'fire' || !fireState(state).ok || state.sheet || leaving) return;

    const shots = planFor(state, scr.st);

    inFlight.current = true;
    dispatch({ type: 'fireStart' });
    try {
      const outcome = await machine.fire(shots, () => dispatch({ type: 'fireShot' }));

      dispatch({ outcome, type: 'fireEnd' });
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      const detail =
        reason === 'busy'
          ? c('Wait until the machine is idle.', '請等待機器閒置。')
          : reason === 'head'
            ? c('Install the stock CO₂ head.', '請確認已安裝原廠 CO₂ 雷射頭。')
            : c('Check the connection, covers and tape before trying again.', '請確認連線、機蓋與膠帶狀態後再試。');

      dispatch({ detail, type: 'fireError' });
    } finally {
      inFlight.current = false;
    }
  };

  const finish = () => {
    if (!complete || !state.tapeGone || !covers || covers.back || finished.current) return;

    finished.current = true;
    saveProgress(selection.key);
    onComplete();
  };
  const exit = () => {
    if (busy || connecting) return;

    if (home && !machine) onClose();
    else setLeaving(true);
  };
  const offline = c(
    'Select a connected beamo II in the checklist to begin.',
    '請在檢查表選擇已連線的 beamo II，再開始檢查。',
  );
  const reconnect = c(
    'Check Wi-Fi and machine firmware. Reconnect to read the covers.',
    '無法讀取機蓋。請確認 Wi-Fi 連線與機器韌體，再重新連線。',
  );
  const connectionHint =
    issue === 'unsupported'
      ? c('Update the machine firmware to read the back cover.', '韌體未提供後蓋狀態，請更新機器韌體。')
      : issue === 'offline'
        ? reconnect
        : undefined;
  const intro: View = {
    action: (
      <>
        {saved && (
          <Button disabled={!selection.uuid || connecting} onClick={() => void connect(true)}>
            {c('Resume', '接續上次進度')}
          </Button>
        )}
        <Button disabled={!selection.uuid} loading={connecting} onClick={() => void connect()} type="primary">
          {c('Start check', '開始檢查')}
        </Button>
      </>
    ),
    art: (
      <>
        <Drawing
          figure={bedFigure({ head: POSITIONS.TL, tubeLabel: c('Tube', '雷射管') })}
          label={t.tasks.optical_inspection.name}
        />
        <span>{c('The beam passes through three mirrors to the nozzle.', '雷射經過三面反射鏡到達噴嘴。')}</span>
      </>
    ),
    body: (
      <>
        <strong>{c('About 2 minutes', '約需 2 分鐘')}</strong>
        <h3>{c('Check the optical path', '檢查光路是否對準')}</h3>
        <p>
          {c(
            'Clear the work area and prepare double-sided tape. You will compare the marks from two positions and adjust the mirrors only if needed.',
            '清空工作區，準備雙面膠帶。比對兩個位置的印痕後，若有偏移，再依引導調整鏡座。',
          )}
        </p>
        <p>
          {c(
            'Stay with the machine. Motion and laser pulses begin only when you confirm the tape is ready.',
            '請全程留在機器旁。確認貼好膠帶並按下打點後，雷射頭才會移動並出光。',
          )}
        </p>
      </>
    ),
    hint: !selection.uuid ? offline : connectionHint,
  };
  const view = home ? intro : stepView({ c, dispatch, finish, fire, state, stop: () => machine?.stop() });
  const waiting = !home && !busy && !covers;
  const title = aligning ? t.tasks.align.name : t.tasks.optical_inspection.name;

  return (
    <>
      <Modal
        centered
        classNames={{ content: styles.modal }}
        closable={!busy && !connecting}
        footer={
          <div className={styles.footer}>
            {!busy && !home && state.hist.length > 0 && (
              <Button
                disabled={connecting}
                icon={<ArrowLeftOutlined />}
                onClick={() => dispatch({ type: 'back' })}
                type="text"
              >
                {c('Back', '上一步')}
              </Button>
            )}
            {!busy && (
              <Button icon={<QuestionCircleOutlined />} onClick={() => dispatch({ type: 'help' })} type="text">
                {c('Help', '協助')}
              </Button>
            )}
            <span role="status">
              {waiting ? (connectionHint ?? c('Waiting for cover readings…', '等待機蓋感測回報…')) : view.hint}
            </span>
            {waiting && (
              <Button disabled={!selection.uuid} loading={connecting} onClick={() => void connect()}>
                {c('Reconnect', '重新連線')}
              </Button>
            )}
            {view.action}
          </div>
        }
        keyboard={!busy && !connecting}
        maskClosable={false}
        onCancel={exit}
        open
        title={
          <div className={styles.title}>
            {title}
            <span>
              {selection.nickname || 'beamo II'}
              {selection.uuid && ` · ${keySuffix(selection.key)}`}
            </span>
          </div>
        }
        width={800}
      >
        <div className={styles.body} ref={body}>
          {aligning && (
            <div className={styles.track}>
              {(['m1', 'm2', 'm3'] as const).map((m) => (
                <span
                  aria-current={state.tracker[m] === 'active' ? 'step' : undefined}
                  data-state={state.tracker[m]}
                  key={m}
                >
                  {state.tracker[m] === 'ok' && '✓ '}
                  {mirrorName(c, m)}
                </span>
              ))}
            </div>
          )}
          {shown && !busy && (
            <Alert message={bannerText(c, shown)} showIcon type={'warn' in shown ? 'warning' : 'info'} />
          )}
          <div className={styles.layout} key={page}>
            {view.art && <div className={styles.art}>{view.art}</div>}
            <div aria-live="polite" className={styles.panel}>
              {view.body}
            </div>
          </div>
          {!home && (
            <div className={styles.covers}>
              {(['lid', 'bottom', 'back'] as const).map((k, i) => (
                <span data-open={covers?.[k]} key={k}>
                  {[c('Lid', '上蓋'), c('Bottom', '底蓋'), c('Back', '後蓋')][i]} ·{' '}
                  {covers ? (covers[k] ? c('Open', '開啟') : c('Closed', '關閉')) : '—'}
                </span>
              ))}
            </div>
          )}
        </div>
      </Modal>
      <Help c={c} dispatch={dispatch} state={state} />
      <Modal
        cancelText={c('Stay', '繼續操作')}
        centered
        okText={c('Tape removed, leave', '已撕除，離開')}
        onCancel={() => setLeaving(false)}
        onOk={onClose}
        open={leaving}
        title={c('Leave the guide?', '離開校正引導？')}
      >
        {c(
          'Remove all tape before leaving. Tape left inside can catch fire during a job. This inspection will not be logged.',
          '請確認已撕掉機器內的所有膠帶，以免加工時起火。離開後不會記錄為已完成。',
        )}
      </Modal>
    </>
  );
}

export default OpticalGuide;
