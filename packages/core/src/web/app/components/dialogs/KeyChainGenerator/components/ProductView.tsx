import React, { useEffect, useRef, useState } from 'react';

import { MinusOutlined, PlusOutlined, UndoOutlined } from '@ant-design/icons';
import { Spin } from 'antd';

import useI18n from '@core/helpers/useI18n';

import useKeychainShapeStore from '../useKeychainShapeStore';

import { createStage, disposeModel, type Finish, finishes, initialPose, makeModel } from './keychainModel';
import styles from './Preview.module.scss';

interface ProductViewProps {
  finish: Finish;
  onFinish: (value: Finish) => void;
}

export default function ProductView({ finish, onFinish }: ProductViewProps) {
  const {
    global: { editing },
    recipe_generator: { details, errors },
    support: { stamp },
  } = useI18n();
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<null | ReturnType<typeof createStage>>(null);
  const drag = useRef<null | { x: number; y: number }>(null);
  const shape = useKeychainShapeStore((s) => s.shape);
  const ratio = useKeychainShapeStore((s) => s.sizeRatio);
  const [pose, setPose] = useState(initialPose);
  const [status, setStatus] = useState<'error' | 'loading' | 'ready'>('loading');

  useEffect(() => {
    try {
      const view = createStage(canvas.current!);

      stage.current = view;

      return () => {
        stage.current = null;
        view.dispose();
      };
    } catch {
      setStatus('error');

      return;
    }
  }, []);

  useEffect(() => {
    const target = stage.current;

    if (!target || !shape) return;

    let active = true;

    const update = async () => {
      setStatus('loading');
      try {
        const model = await makeModel(shape, ratio, finish);

        if (!active) {
          disposeModel(model.body);

          return;
        }

        target.show(model);
        setStatus('ready');
      } catch (error) {
        if (active) {
          console.warn('3D preview unavailable', error);
          setStatus('error');
        }
      }
    };

    void update();

    return () => {
      active = false;
    };
  }, [finish, shape, ratio]);

  useEffect(() => stage.current?.move(pose), [pose]);

  const rotate = (x: number, y: number) => setPose((old) => ({ ...old, pitch: old.pitch + y, yaw: old.yaw + x }));
  const zoom = (factor: number) => setPose((old) => ({ ...old, zoom: Math.min(3, Math.max(0.65, old.zoom * factor)) }));

  return (
    <div className={styles.product} data-product-status={status}>
      <div className={styles.viewport}>
        <canvas
          aria-label={stamp.drag}
          onKeyDown={(e) => {
            const commands: Record<string, () => void> = {
              '+': () => zoom(1.22),
              '-': () => zoom(1 / 1.22),
              ArrowDown: () => rotate(0, 0.17),
              ArrowLeft: () => rotate(-0.17, 0),
              ArrowRight: () => rotate(0.17, 0),
              ArrowUp: () => rotate(0, -0.17),
              Home: () => setPose(initialPose),
            };

            if (Object.hasOwn(commands, e.key)) {
              e.preventDefault();
              e.stopPropagation();
              commands[e.key]();
            }
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onPointerDown={(e) => {
            if (!e.isPrimary) return;

            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;

            rotate((e.clientX - drag.current.x) * 0.012, (e.clientY - drag.current.y) * 0.012);
            drag.current = { x: e.clientX, y: e.clientY };
          }}
          ref={canvas}
          tabIndex={0}
          title={stamp.drag}
        />
        {status === 'loading' && <Spin delay={250} />}
        {status === 'error' && <span role="alert">{errors.build_failed}</span>}
      </div>
      <div className={styles.toolbar}>
        <div className={styles.tools}>
          <div aria-label={details.finish} className={styles.finishes} role="group">
            {(['blue', 'wood', 'green', 'black'] as const).map((key) => (
              <button
                aria-label={details[key]}
                aria-pressed={finish === key}
                key={key}
                onClick={() => onFinish(key)}
                title={details[key]}
                type="button"
              >
                <i style={{ backgroundColor: finishes[key] }} />
              </button>
            ))}
          </div>
          <button
            aria-label={editing.zoom_out}
            disabled={pose.zoom <= 0.65}
            onClick={() => zoom(1 / 1.22)}
            title={editing.zoom_out}
            type="button"
          >
            <MinusOutlined />
          </button>
          <button
            aria-label={editing.reset_view}
            onClick={() => setPose(initialPose)}
            title={editing.reset_view}
            type="button"
          >
            <UndoOutlined />
          </button>
          <button
            aria-label={editing.zoom_in}
            disabled={pose.zoom >= 3}
            onClick={() => zoom(1.22)}
            title={editing.zoom_in}
            type="button"
          >
            <PlusOutlined />
          </button>
        </div>
        <span className={styles.hint}>
          <strong>{details[finish]} · 3 mm</strong> · {stamp.drag}
          <br />
          {details.model_hint}
        </span>
      </div>
    </div>
  );
}
