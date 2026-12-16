import React, { useState } from 'react';

import classNames from 'classnames';
import { createPortal } from 'react-dom';
import { sprintf } from 'sprintf-js';

import { SELECTION_COLOR } from '@core/app/constants/canvasOverlay';
import { useStorageStore } from '@core/app/stores/storageStore';
import { nodeMoves, type NodePosition } from '@core/app/svgedit/path/straightNodes';
import UnitInput, { type UnitInputProps } from '@core/app/widgets/UnitInput';
import { evaluateLengthExpression } from '@core/helpers/evaluateExpression';
import useI18n from '@core/helpers/useI18n';

import LengthInput from './DimensionPanel/LengthInput';
import styles from './PathEditPanel.module.scss';
import { focusCanvas } from './utils/focusCanvas';

type Axis = 'x' | 'y';

interface PathNodePositionProps {
  isInch: boolean;
  onCommit: (position: NodePosition, axis: Axis, mm: number) => void;
  position: NodePosition;
}

export default function PathNodePosition({ isInch, onCommit, position }: PathNodePositionProps) {
  const i18n = useI18n();
  const lang = i18n.beambox.right_panel.object_panel.path_edit_panel;
  const [draft, setDraft] = useState<null | { axis: Axis; mm: number }>(null);
  const host = draft && document.getElementById('selectorParentGroup');
  const moves = draft && nodeMoves(position, draft.axis, draft.mm);
  const feedback = !draft
    ? null
    : !Number.isFinite(draft.mm)
      ? i18n.unit_input.invalid_length
      : moves
        ? sprintf(lang.move_count, moves.size, position.nodes.length)
        : lang.invalid_move;

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;

    event.stopPropagation();

    if (event.nativeEvent.isComposing) return;

    event.preventDefault();

    if (event.key === 'Enter' && draft) {
      if (!moves || useStorageStore.getState().isInch !== isInch) return;

      if (moves.size) onCommit(position, draft.axis, draft.mm);
    }

    setDraft(null);
    focusCanvas();
  };

  return (
    <div aria-label={lang.node_position} className={styles.pair} role="group">
      <span>{lang.node_position}</span>
      <div className={styles.axes}>
        {(['x', 'y'] as const).map((axis) => {
          const props: UnitInputProps = {
            'aria-label': lang.node_position + ' ' + axis.toUpperCase(),
            controls: false,
            displayFractionDigits: isInch ? 4 : 2,
            id: 'path-node-' + axis,
            isInch,
            outOfRange: 'reject',
            precision: isInch ? 4 : 2,
            size: 'small',
            underline: true,
            unit: isInch ? 'in' : 'mm',
            value: position[axis],
          };
          const active = draft?.axis === axis;

          return (
            <div className={styles.coordinate} key={axis}>
              <label htmlFor={props.id}>{axis.toUpperCase()}</label>
              {position.nodes.length === 1 ? (
                <LengthInput
                  {...props}
                  key={position[axis]}
                  onChange={(value) => {
                    if (value !== null) onCommit(position, axis, value);
                  }}
                />
              ) : (
                <UnitInput
                  {...props}
                  allowExpression={(text) => evaluateLengthExpression(text, isInch)}
                  aria-describedby={active ? 'path-node-feedback' : undefined}
                  aria-invalid={active && !moves}
                  keyboard={false}
                  onBlur={() => setDraft(null)}
                  onInput={(text) => setDraft({ axis, mm: evaluateLengthExpression(text, isInch) })}
                  onKeyDown={onKeyDown}
                  placeholder={position[axis] === null ? lang.mixed : undefined}
                  status={active && !moves ? 'error' : undefined}
                />
              )}
            </div>
          );
        })}
      </div>
      {feedback && (
        <div className={classNames(styles.feedback, { [styles.error]: !moves })} id="path-node-feedback" role="status">
          {feedback}
        </div>
      )}
      {host &&
        moves &&
        moves.size > 0 &&
        createPortal(
          <g
            aria-hidden="true"
            fill="none"
            id="path-node-preview"
            pointerEvents="none"
            stroke={SELECTION_COLOR}
            strokeWidth={2}
          >
            {Array.from(moves.keys(), (point) => {
              const { x, y } = point.getDisplayPosition();

              return <circle cx={x} cy={y} data-index={point.index} key={point.index} r={11} />;
            })}
          </g>,
          host,
        )}
    </div>
  );
}
