import React from 'react';

import { Button } from 'antd';

import { ABS_BOX, ABS_SCALE, absTarget, REL_BOX, REL_SCALE, relTarget, thumbFigure } from './figures';
import type { Figure, ThumbId } from './figures';
import type { Action, GuideState, Screen } from './guide';
import styles from './index.module.scss';
import type { Vec } from './profile';
import type { Copy } from './text';
import { nozzleReadout, relativeReadout, stageView } from './text';

export const Drawing = ({ figure, label = '' }: { figure: Figure; label?: string }) => (
  <img
    alt={label}
    draggable={false}
    height={figure.height}
    src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(figure.xml)}`}
    width={figure.width}
  />
);

interface ReportProps {
  c: Copy;
  dispatch: (action: Action) => void;
  screen: Extract<Screen, { id: 'rep' }>;
  state: GuideState;
}

function Target({ c, dispatch, screen, state }: ReportProps) {
  const nozzle = screen.pos;
  const [x, y, width, height] = nozzle ? ABS_BOX : REL_BOX;
  const scale = nozzle ? ABS_SCALE : REL_SCALE;
  const tap = (p: Vec) => dispatch({ p, type: 'tap' });
  const title = nozzle
    ? c('Where is the dot on the nozzle imprint?', '點在噴嘴圓痕的哪一邊？')
    : c('Where is the light mark relative to the deep mark?', '淺點在深點的哪一邊？');
  const figure = nozzle
    ? absTarget(state.tap, {
        hint: c('Select the dot', '點選印痕位置'),
        tail: c('↓ Spare tape towards you', '↓ 多留的那段朝自己'),
      })
    : relTarget(state.tap, {
        deep: c('Deep', '深'),
        down: c('Down', '下'),
        hint: c('Select the light mark', '點選淺點的位置'),
        left: c('Left', '左'),
        right: c('Right', '右'),
        up: c('Up', '上'),
      });
  const nudges: Record<string, Vec> = { ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1] };

  return (
    <>
      <h3>{title}</h3>
      <p>
        {nozzle
          ? c('Sticky side down, spare length towards you.', '膠帶黏面朝下，多留的那段朝自己。')
          : stageView(c, screen.st)}
      </p>
      <button
        aria-label={title}
        className={styles.target}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();

          if (event.detail === 0) {
            tap(state.tap ?? [0, 0]);

            return;
          }

          tap([
            (x + ((event.clientX - rect.left) / rect.width) * width) / scale,
            (y + ((event.clientY - rect.top) / rect.height) * height) / scale,
          ]);
        }}
        onKeyDown={(event) => {
          const delta = nudges[event.key];

          if (!delta) return;

          event.preventDefault();

          const [a, b] = state.tap ?? [0, 0];

          tap([a + delta[0] * 0.1, b + delta[1] * 0.1]);
        }}
        type="button"
      >
        <Drawing figure={figure} />
      </button>
      <div role="status">
        {state.tap
          ? (nozzle ? nozzleReadout : relativeReadout)(c, state.tap)
          : c('Click or use the arrow keys.', '點選位置，或用方向鍵移動。')}
      </div>
    </>
  );
}

export function Report(props: ReportProps) {
  const { c, dispatch, screen, state } = props;

  if (screen.pos || screen.two) return <Target {...props} />;

  const { conf, st } = screen;
  const nozzle = st === 'm3' || st === 'm3b';
  const seen = st === 'sp' ? state.backOpened : state.lidOpened;
  const choice = (v: 'A' | 'B' | 'C', title: string, thumbs: ThumbId[]) => (
    <button className={styles.choice} disabled={!seen} onClick={() => dispatch({ type: 'pick', v })} type="button">
      <span>
        {thumbs.map((key) => (
          <Drawing figure={thumbFigure(key)} key={key} />
        ))}
      </span>
      {title}
    </button>
  );

  return (
    <>
      <h3>
        {st === 'q' || nozzle
          ? c('Peel off the tape. What do you see?', '撕下膠帶，印痕是哪一種？')
          : st === 'sp'
            ? c('Check the spot in front of the first mirror', '確認第一鏡前的光斑')
            : conf
              ? c('How many marks after the extra pulse?', '補打後，膠帶上有幾個點？')
              : c('How many marks are on the tape?', '膠帶上有幾個點？')}
      </h3>
      {nozzle && (
        <p>
          {c('Lay the tape sticky side down, spare length towards you.', '膠帶黏面朝下，多留的那段朝自己。')}
          {st === 'm3b' && c(' At the bottom right, only roundness matters.', '右下角只需確認點是圓的。')}
        </p>
      )}
      {stageView(c, st) && (
        <p>
          {stageView(c, st)}
          {c('. Overlapping marks look like one dot.', '。深淺點重合時，只會看到一個點。')}
        </p>
      )}
      {!seen && (
        <p role="status">
          {st === 'sp'
            ? c('Remove the back cover to check the tape.', '先拿開後蓋看膠帶。')
            : c('Open the lid to check the tape.', '先打開上蓋看膠帶。')}
        </p>
      )}
      <div className={styles.choices}>
        {st === 'q' ? (
          <>
            {choice('A', c('One round dot in the centre', '一個圓點，在中央'), ['center', 'slight'])}
            {choice('B', c('Anything else or no dot', '其他樣子，或沒有點'), ['two', 'half', 'none'])}
          </>
        ) : st === 'sp' ? (
          <>
            {choice('A', c('Round and deep', '又圓又深'), ['sgood'])}
            {choice('B', c('Faint, hollow or irregular', '很淡、空心或不圓'), ['sring', 'smoon', 'speanut'])}
          </>
        ) : nozzle ? (
          <>
            {choice('A', c('Round and centred', '圓，在正中央'), ['center'])}
            {choice('B', c('Round but off centre', '圓，但偏離中央'), ['slight'])}
            {choice('C', c('Half, oval or chipped', '半圓、橢圓或缺一塊'), ['half', 'oval', 'chip'])}
          </>
        ) : (
          <>
            {choice('A', conf ? c('Still one', '還是一個') : c('One', '一個'), ['one'])}
            {choice('B', conf ? c('Now two', '變成兩個') : c('Two', '兩個'), ['bump', 'sep'])}
          </>
        )}
        {st !== 'q' && (
          <Button disabled={!seen} onClick={() => dispatch({ type: 'nodot' })}>
            {c('No dot', '沒有點')}
          </Button>
        )}
      </div>
    </>
  );
}
