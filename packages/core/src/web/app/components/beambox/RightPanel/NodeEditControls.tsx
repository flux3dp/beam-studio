import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { Button, Input } from 'antd';
import { createPortal } from 'react-dom';

import { useStorageStore } from '@core/app/stores/storageStore';
import { type CutTarget, type PositionTarget, sameFrame } from '@core/app/svgedit/path/straightEdits';
import { cssVariable } from '@core/helpers/designTokens';
import { evaluateLengthExpression } from '@core/helpers/evaluateExpression';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import styles from './PathEditPanel.module.scss';
import { focusCanvas } from './utils/focusCanvas';

const subscribeZoom = (refresh: () => void) => {
  const events = eventEmitterFactory.createEventEmitter('canvas');

  events.on('zoom-changed', refresh);

  return () => {
    events.off('zoom-changed', refresh);
  };
};

interface CutProps {
  canvas: ISVGCanvas;
  target: CutTarget;
}

function CutPreview({ canvas, highlight, target }: CutProps & { highlight?: boolean }) {
  const zoom = useSyncExternalStore(subscribeZoom, canvas.getCurrentZoom);
  const overlay = document.getElementById('selectorParentGroup');

  if (!overlay) return null;

  const { end, start } = target;
  const line = { x1: start.x * zoom, x2: end.x * zoom, y1: start.y * zoom, y2: end.y * zoom };

  if (highlight) {
    return createPortal(
      <line
        {...line}
        aria-hidden
        className={styles.preview}
        id="segment-removal-preview"
        pointerEvents="none"
        stroke="currentColor"
        strokeWidth={4}
      />,
      overlay,
    );
  }

  return createPortal(
    <g aria-hidden fill="none" id="cut-segment-preview" pointerEvents="none" stroke={cssVariable('danger')}>
      <line {...line} stroke={cssVariable('canvas-bed')} strokeWidth={5} />
      <line {...line} strokeDasharray="7 4" strokeWidth={3} />
      <circle cx={line.x1} cy={line.y1} r={8} strokeWidth={2} />
      <circle cx={line.x2} cy={line.y2} r={8} strokeWidth={2} />
    </g>,
    overlay,
  );
}

interface ConfirmationProps {
  cancelRef?: React.Ref<HTMLButtonElement>;
  disabled?: boolean;
  label: string;
  onCancel: () => void;
  onConfirm: () => void;
}

function Confirmation({ cancelRef, disabled, label, onCancel, onConfirm }: ConfirmationProps) {
  const cancel = useI18n().alert.cancel;

  useEffect(() => {
    // Consume Escape before the editor shortcut ends node editing.
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;

      event.preventDefault();
      event.stopPropagation();
      onCancel();
    };

    window.addEventListener('keydown', handleEscape, true);

    return () => window.removeEventListener('keydown', handleEscape, true);
  }, [onCancel]);

  return (
    <div className={styles.confirmation}>
      <Button aria-keyshortcuts="Escape" onClick={onCancel} ref={cancelRef}>
        {cancel}
      </Button>
      <Button disabled={disabled} onClick={onConfirm} type="primary">
        {label}
      </Button>
    </div>
  );
}

export function CutSegment({ canvas, target }: CutProps) {
  const lang = useI18n().beambox.right_panel.object_panel.path_edit_panel.straight;
  const [preview, setPreview] = useState<CutTarget | null>(null);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (preview) cancelButton.current?.focus();
  }, [preview]);

  if (preview && (preview.segment !== target.segment || !sameFrame(preview, target))) {
    setPreview(null);
  }

  return preview ? (
    <>
      <CutPreview canvas={canvas} target={preview} />
      <span className={styles.hint} role="status">
        {lang.preview}
      </span>
      <Confirmation
        cancelRef={cancelButton}
        label={lang.cut}
        onCancel={() => {
          setPreview(null);
          requestAnimationFrame(() => {
            button.current?.focus();
            setFocus(false);
          });
        }}
        onConfirm={() => {
          setPreview(null);
          canvas.pathActions.cutSegment(preview);
          focusCanvas();
        }}
      />
    </>
  ) : (
    <>
      <Button
        block
        className={styles.button}
        disabled={!document.getElementById('selectorParentGroup')}
        id="remove-path-segment"
        onBlur={() => setFocus(false)}
        onClick={() => {
          setHover(false);
          setFocus(false);
          setPreview(target);
        }}
        onFocus={() => setFocus(true)}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        ref={button}
      >
        <span className={styles.label}>{lang.cut_segment}</span>
      </Button>
      {(hover || focus) && <CutPreview canvas={canvas} highlight target={target} />}
    </>
  );
}

export function InactivePosition({ hint, isInch }: { hint: string; isInch: boolean }) {
  const lang = useI18n().beambox.right_panel.object_panel.path_edit_panel;
  const unit = isInch ? 'in' : 'mm';

  return (
    <>
      <div className={styles.coordinates}>
        {(['x', 'y'] as const).map((axis) => (
          <Input
            aria-describedby="path-node-hint"
            aria-label={`${lang.node_position} ${axis.toUpperCase()} (${unit})`}
            disabled
            id={'path-node-' + axis}
            key={axis}
            placeholder="—"
            prefix={axis.toUpperCase()}
          />
        ))}
      </div>
      <span className={styles.hint} id="path-node-hint" role="status">
        {hint}
      </span>
    </>
  );
}

interface NodePositionProps {
  canvas: ISVGCanvas;
  formId: string;
  isInch: boolean;
  onDone: () => void;
  target: PositionTarget;
}

export function NodePosition({ canvas, formId, isInch, onDone, target }: NodePositionProps) {
  const i18n = useI18n();
  const lang = i18n.beambox.right_panel.object_panel.path_edit_panel;
  const [draft, setDraft] = useState<null | { target: PositionTarget; x: string; y: string }>(null);

  if (draft && (draft.target.node !== target.node || !sameFrame(draft.target, target))) {
    setDraft(null);
  }

  const unit = isInch ? 'in' : 'mm';
  const format = (mm: number) => (isInch ? (mm / 25.4).toFixed(4) : mm.toFixed(2));
  const initial = { target, x: format(target.position.x), y: format(target.position.y) };
  const fields = draft ?? initial;
  const parse = (axis: 'x' | 'y') =>
    fields[axis] === initial[axis] ? target.position[axis] : evaluateLengthExpression(fields[axis], isInch);
  const mm = { x: parse('x'), y: parse('y') };
  const invalid = !Number.isFinite(mm.x) || !Number.isFinite(mm.y);
  const cancel = () => {
    setDraft(null);
    focusCanvas();
  };
  const apply = () => {
    if (invalid || useStorageStore.getState().isInch !== isInch) return false;

    if (draft) canvas.pathActions.positionNode(fields.target, mm);

    cancel();

    return true;
  };

  return (
    <form
      id={formId}
      onSubmit={(event) => {
        event.preventDefault();

        // The desktop Done button submits this form. Enter in a field only moves the node.
        if (apply()) onDone();
        else event.currentTarget.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
      }}
    >
      <div className={styles.coordinates}>
        {(['x', 'y'] as const).map((axis) => (
          <Input
            aria-describedby={Number.isFinite(mm[axis]) ? undefined : 'path-node-error'}
            aria-invalid={!Number.isFinite(mm[axis])}
            aria-label={`${lang.node_position} ${axis.toUpperCase()} (${unit})`}
            id={'path-node-' + axis}
            inputMode="decimal"
            key={axis}
            onChange={(event) => setDraft({ ...fields, [axis]: event.target.value })}
            onFocus={(event) => event.target.select()}
            onKeyDown={(event) => {
              event.stopPropagation();

              if (event.nativeEvent.isComposing) return;

              if (event.key === 'Enter') {
                event.preventDefault();
                apply();
              } else if (event.key === 'Escape') {
                cancel();
              }
            }}
            prefix={axis.toUpperCase()}
            status={Number.isFinite(mm[axis]) ? undefined : 'error'}
            value={fields[axis]}
          />
        ))}
      </div>
      {invalid && (
        <span className={styles.error} id="path-node-error" role="alert">
          {i18n.unit_input.invalid_length}
        </span>
      )}
      {draft && <Confirmation disabled={invalid} label={lang.straight.move} onCancel={cancel} onConfirm={apply} />}
    </form>
  );
}
