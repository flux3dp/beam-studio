// ref: http://blog.ivank.net/interpolation-with-cubic-splines.html
import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';

import { MinusOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, InputNumber, Tooltip } from 'antd';

import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import shortcuts from '@core/helpers/shortcuts';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './Curve-Control.module.scss';

let svgEditor: ISVGEditor;

getSVGAsync((globalSVG) => {
  svgEditor = globalSVG.Editor;
});

export interface IPoint {
  x: number;
  y: number;
}

export interface CurveControlHandle {
  /** Restore the straight diagonal and clear the selection; the curve function becomes the identity at once */
  reset: () => void;
}

interface CurveControlProps {
  histogram: string;
  /** Called with the control points whenever they change */
  onPointsChange?: (points: IPoint[]) => void;
  ref?: React.Ref<CurveControlHandle>;
  updateCurveFunction: (curveFunction: (x: number) => number) => void;
  updateImage: () => void;
}

const generateSafePoints = (points: IPoint[]) => {
  const newPoints = points.map((point) => ({ ...point }));

  for (let i = 1; i < newPoints.length; i += 1) {
    if (newPoints[i].x - newPoints[i - 1].x <= 0) {
      newPoints[i].x = newPoints[i - 1].x + 0.001; // Avoid singularity caused by same x value
    }
  }

  return newPoints;
};

const solveX = (matrixA: number[][], matrixB: number[]): number[] => {
  // AX = B given A, B solve X using Ｇaussian Elimination
  const n = matrixB.length;

  for (let i = 0; i < n; i += 1) {
    let iMax = i;
    let vali = Number.NEGATIVE_INFINITY;

    for (let j = i; j < n; j += 1) {
      if (Math.abs(matrixA[j][i]) > vali) {
        iMax = j;
        vali = Math.abs(matrixA[j][i]);
      }
    }

    const swapA = matrixA[i];

    matrixA[i] = matrixA[iMax];
    matrixA[iMax] = swapA;

    const swapB = matrixB[i];

    matrixB[i] = matrixB[iMax];
    matrixB[iMax] = swapB;

    if (matrixA[i][i] === 0) {
      console.log('matrix is singular!');
    }

    for (let j = i + 1; j < n; j += 1) {
      const cf = matrixA[j][i] / matrixA[i][i];

      for (let k = i; k < n; k += 1) {
        matrixA[j][k] -= matrixA[i][k] * cf;
      }
      matrixB[j] -= matrixB[i] * cf;
    }
  }

  const matrixX = Array(n).fill(0);

  for (let i = n - 1; i >= 0; i -= 1) {
    const v = matrixB[i] / matrixA[i][i];

    matrixX[i] = v;
    for (let j = i - 1; j >= 0; j -= 1) {
      matrixB[j] -= matrixA[j][i] * v;
      matrixA[j][i] = 0;
    }
  }

  return matrixX;
};

const generateCubicSplineFromPoints = (points: IPoint[]) => {
  const ps = generateSafePoints(points);
  const n = ps.length;
  const A = Array.from(Array(n), () => Array(n).fill(0));
  const B = Array(n).fill(0);

  for (let i = 1; i < n - 1; i += 1) {
    A[i][i - 1] = 1 / (ps[i].x - ps[i - 1].x);
    A[i][i] = 2 * (1 / (ps[i].x - ps[i - 1].x) + 1 / (ps[i + 1].x - ps[i].x));
    A[i][i + 1] = 1 / (ps[i + 1].x - ps[i].x);

    B[i] =
      3 *
      ((ps[i].y - ps[i - 1].y) / ((ps[i].x - ps[i - 1].x) * (ps[i].x - ps[i - 1].x)) +
        (ps[i + 1].y - ps[i].y) / ((ps[i + 1].x - ps[i].x) * (ps[i + 1].x - ps[i].x)));
  }

  A[0][0] = 2 / (ps[1].x - ps[0].x);
  A[0][1] = 1 / (ps[1].x - ps[0].x);
  B[0] = 3 * ((ps[1].y - ps[0].y) / ((ps[1].x - ps[0].x) * (ps[1].x - ps[0].x)));

  A[n - 1][n - 2] = 1 / (ps[n - 1].x - ps[n - 2].x);
  A[n - 1][n - 1] = 2 / (ps[n - 1].x - ps[n - 2].x);
  B[n - 1] = 3 * ((ps[n - 1].y - ps[n - 2].y) / ((ps[n - 1].x - ps[n - 2].x) * (ps[n - 1].x - ps[n - 2].x)));

  return solveX(A, B);
};

const initialPoints: IPoint[] = [
  { x: 0, y: 0 },
  { x: 255, y: 255 },
];

const clamp = (value: number, min = 0, max = 255) => Math.max(min, Math.min(max, Math.round(value)));

const CurveControl = ({
  histogram,
  onPointsChange,
  ref,
  updateCurveFunction,
  updateImage,
}: CurveControlProps): React.JSX.Element => {
  const t = useI18n().beambox.photo_edit_panel;
  const [controlPoints, setControlPoints] = useState<IPoint[]>(initialPoints);
  const [splineKs, setSplineKs] = useState<number[]>(() => generateCubicSplineFromPoints(initialPoints));
  const [selectingIndex, setSelectingIndex] = useState<null | number>(null);
  const [draggingIndex, setDraggingIndex] = useState<null | number>(null);
  const drag = useRef<null | { original: IPoint; x: number; y: number }>(null);
  const preview = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latestUpdate = useRef(updateImage);
  const plot = useRef<SVGSVGElement>(null);
  const focusNewPoint = useRef(false);

  useLayoutEffect(() => {
    if (!focusNewPoint.current || selectingIndex === null) return;

    focusNewPoint.current = false;
    plot.current?.querySelectorAll<SVGGElement>('g[role="button"]')[selectingIndex]?.focus();
  }, [controlPoints, selectingIndex]);

  latestUpdate.current = updateImage;
  useEffect(() => () => clearTimeout(preview.current), []);

  const controlPointsRef = useRef(controlPoints);
  const splineKsRef = useRef(splineKs);
  const selectingIndexRef = useRef(selectingIndex);

  controlPointsRef.current = controlPoints;
  splineKsRef.current = splineKs;
  selectingIndexRef.current = selectingIndex;

  useEffect(() => {
    onPointsChange?.(controlPoints);
  }, [controlPoints, onPointsChange]);

  useImperativeHandle(
    ref,
    () => ({
      reset: () => {
        clearTimeout(preview.current);
        drag.current = null;

        const ks = generateCubicSplineFromPoints(initialPoints);

        // update the refs now so the curve function is the identity before the next render
        controlPointsRef.current = initialPoints;
        splineKsRef.current = ks;
        selectingIndexRef.current = null;
        setControlPoints(initialPoints);
        setSplineKs(ks);
        setSelectingIndex(null);
        setDraggingIndex(null);
      },
    }),
    [],
  );

  const cubicSplinesInterpolation = useCallback((x: number): number => {
    const ps = controlPointsRef.current;
    const ks = splineKsRef.current;
    let i = 0;

    while (i < ps.length) {
      if (ps[i].x >= x) {
        break;
      }

      i += 1;
    }

    let q: number;

    if (i === 0) {
      q = ps[0].y;
    } else if (i === ps.length) {
      q = ps[ps.length - 1].y;
    } else {
      const t = (x - ps[i - 1].x) / (ps[i].x - ps[i - 1].x);
      const a = ks[i - 1] * (ps[i].x - ps[i - 1].x) - (ps[i].y - ps[i - 1].y);
      const b = -ks[i] * (ps[i].x - ps[i - 1].x) + (ps[i].y - ps[i - 1].y);

      q = (1 - t) * ps[i - 1].y + t * ps[i].y + t * (1 - t) * (a * (1 - t) + b * t);
    }

    q = Math.min(255, Math.max(0, q));

    return q;
  }, []);

  const applyPoints = useCallback((points: IPoint[], index: null | number) => {
    const ks = generateCubicSplineFromPoints(points);

    // Both the final apply and the preview may read the mapping before a render.
    controlPointsRef.current = points;
    splineKsRef.current = ks;
    selectingIndexRef.current = index;
    setControlPoints(points);
    setSplineKs(ks);
    setSelectingIndex(index);
  }, []);

  const refresh = useCallback((defer = false) => {
    clearTimeout(preview.current);

    if (defer) preview.current = setTimeout(() => latestUpdate.current(), 90);
    else latestUpdate.current();
  }, []);

  const deleteControlPoint = useCallback(() => {
    const points = controlPointsRef.current;
    const index = selectingIndexRef.current;

    if (index === null || points.length <= 2) return;

    drag.current = null;
    setDraggingIndex(null);
    applyPoints(
      points.filter((_, i) => i !== index),
      null,
    );
    refresh();
  }, [applyPoints, refresh]);

  useEffect(() => {
    updateCurveFunction(cubicSplinesInterpolation);
  }, [updateCurveFunction, cubicSplinesInterpolation]);

  useEffect(() => {
    shortcuts.off(['Delete', 'Backspace']);
    shortcuts.on(['Delete', 'Backspace'], deleteControlPoint);

    return () => {
      shortcuts.off(['Delete', 'Backspace']);
      shortcuts.on(['Delete', 'Backspace'], () => svgEditor.deleteSelected());
    };
  }, [deleteControlPoint]);

  const selected = selectingIndex === null ? undefined : controlPoints[selectingIndex];
  const minimum = selectingIndex !== null && selectingIndex > 0 ? controlPoints[selectingIndex - 1].x + 1 : 0;
  const maximum =
    selectingIndex !== null && selectingIndex < controlPoints.length - 1
      ? controlPoints[selectingIndex + 1].x - 1
      : 255;

  const move = (index: number, x: number, y: number) => {
    const points = [...controlPoints];
    const next = { x, y };

    points[index] = next;
    points.sort((a, b) => a.x - b.x);

    const position = points.indexOf(next);

    applyPoints(points, position);
    refresh(true);

    return position;
  };

  const adjust = (axis: 'x' | 'y', value: null | number) => {
    if (selectingIndex === null || !selected || value === null) return;

    if (axis === 'x') move(selectingIndex, clamp(value, minimum, maximum), selected.y);
    else move(selectingIndex, selected.x, clamp(value));
  };

  const onKeyDown = (event: React.KeyboardEvent<SVGGElement>, index: number) => {
    const step = event.shiftKey ? 10 : 1;
    const { key } = event;

    if (key === 'Delete' || key === 'Backspace') {
      event.stopPropagation();
      event.preventDefault();
      deleteControlPoint();

      return;
    }

    if (!['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp'].includes(key)) return;

    event.stopPropagation();
    event.preventDefault();

    const point = controlPoints[index];

    if (key === 'ArrowLeft' || key === 'ArrowRight') adjust('x', point.x + (key === 'ArrowLeft' ? -step : step));
    else adjust('y', point.y + (key === 'ArrowDown' ? -step : step));
  };

  const onMouseDown = (event: React.MouseEvent<SVGGElement>, index: number) => {
    event.currentTarget.focus();
    drag.current = { original: controlPoints[index], x: event.clientX, y: event.clientY };
    setDraggingIndex(index);
    setSelectingIndex(index);
  };

  const onMouseUp = () => {
    if (!drag.current) return;

    drag.current = null;
    setDraggingIndex(null);
    refresh();
  };

  const onMouseMove = (event: React.MouseEvent) => {
    if (draggingIndex === null || !drag.current) return;

    const { original, x, y } = drag.current;
    const target = clamp(original.x + event.clientX - x);
    // A drag can cross several anchors in one frame, but must not duplicate an input.
    const occupied = controlPoints.some((point, i) => i !== draggingIndex && point.x === target);

    setDraggingIndex(
      move(draggingIndex, occupied ? controlPoints[draggingIndex].x : target, clamp(original.y + y - event.clientY)),
    );
  };

  const addPoint = (x: number) => {
    const existing = controlPoints.findIndex((point) => point.x === x);

    if (existing >= 0) {
      setSelectingIndex(existing);

      return;
    }

    const point = { x, y: cubicSplinesInterpolation(x) };
    const points = [...controlPoints, point].sort((a, b) => a.x - b.x);

    focusNewPoint.current = true;
    applyPoints(points, points.indexOf(point));

    // Adding a point inside a spline preserves the curve. Outside the existing
    // endpoint range it can change the interpolation.
    if (x < controlPoints[0].x || x > controlPoints.at(-1)!.x) refresh();
  };

  const addOnCurve = (event: React.MouseEvent<SVGPathElement>) => {
    const bounds = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const mouseX = clamp(event.clientX - bounds.left);
    const mouseY = clamp(255 - event.clientY + bounds.top);
    let nearest = mouseX;
    let distance = Math.abs(cubicSplinesInterpolation(mouseX) - mouseY);
    const end = Math.min(255, Math.floor(mouseX + distance));

    for (let x = Math.max(0, Math.ceil(mouseX - distance)); x <= end; ++x) {
      const next = Math.hypot(x - mouseX, cubicSplinesInterpolation(x) - mouseY);

      if (next < distance) {
        distance = next;
        nearest = x;
      }
    }

    addPoint(nearest);
  };

  const addInGap = () => {
    const inputs = [-1, ...controlPoints.map((point) => point.x), 256];
    let start = 0;
    let widest = 1;

    for (let i = 1; i < inputs.length; ++i) {
      const gap = inputs[i] - inputs[i - 1];

      if (gap > widest) {
        widest = gap;
        start = inputs[i - 1];
      }
    }

    if (widest > 1) addPoint(Math.round(start + widest / 2));
  };

  let line = `M 0,${255 - controlPoints[0].y}`;

  for (let x = controlPoints[0].x; x < controlPoints.at(-1)!.x; x += 0.5) {
    line += ` L ${x},${255 - cubicSplinesInterpolation(x)}`;
  }
  line += ` L ${controlPoints.at(-1)!.x},${255 - controlPoints.at(-1)!.y} L 256,${255 - controlPoints.at(-1)!.y}`;

  return (
    <div className={styles.editor}>
      <svg
        aria-label={t.curve_histogram}
        className={`curve-control-svg ${styles.plot}`}
        height={256}
        onMouseLeave={onMouseUp}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        ref={plot}
        width={256}
      >
        <path className={styles.grid} d="M64 0v256 M128 0v256 M192 0v256 M0 64h256 M0 128h256 M0 192h256" />
        <path className={styles.histogram} d={histogram} />
        <path className={styles.reference} d="M0 255L255 0" />
        {selected && <path className={styles.guides} d={`M${selected.x} 256V${255 - selected.y}H0`} />}
        <path className={styles.line} d={line} fill="none" />
        <path
          className={styles.target}
          d={line}
          fill="none"
          onClick={addOnCurve}
          stroke="transparent"
          strokeWidth="14"
        />
        {controlPoints.map((point, index) => (
          <g
            aria-label={`${t.curve_input} ${point.x}, ${t.curve_output} ${Math.round(point.y)}`}
            aria-pressed={index === selectingIndex}
            className={styles.node}
            key={index}
            onFocus={() => setSelectingIndex(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
            onMouseDown={(event) => onMouseDown(event, index)}
            role="button"
            tabIndex={0}
          >
            <circle cx={point.x} cy={255 - point.y} r={10} />
            <rect
              fillOpacity={index === selectingIndex ? 1 : 0}
              height={6}
              id={index.toString()}
              rx={3}
              width={6}
              x={point.x - 3}
              y={255 - point.y - 3}
            />
          </g>
        ))}
      </svg>
      <div aria-hidden className={styles.tones}>
        <span>0</span>
        <span>128</span>
        <span>255</span>
      </div>
      <div className={styles.values}>
        {(['x', 'y'] as const).map((axis) => {
          const label = axis === 'x' ? t.curve_input : t.curve_output;

          return (
            <label key={axis}>
              {label}
              <InputNumber
                aria-label={label}
                controls={false}
                disabled={!selected}
                max={axis === 'x' ? maximum : 255}
                min={axis === 'x' ? minimum : 0}
                onChange={(value) => adjust(axis, value)}
                placeholder="—"
                precision={0}
                value={selected ? Math.round(selected[axis]) : null}
              />
            </label>
          );
        })}
        <Tooltip title={t.curve_add_point}>
          <Button
            aria-label={t.curve_add_point}
            disabled={controlPoints.length === 256}
            icon={<PlusOutlined />}
            onClick={addInGap}
          />
        </Tooltip>
        <Tooltip title={t.curve_remove_point}>
          <Button
            aria-label={t.curve_remove_point}
            disabled={!selected || controlPoints.length <= 2}
            icon={<MinusOutlined />}
            onClick={deleteControlPoint}
          />
        </Tooltip>
      </div>
    </div>
  );
};

export default CurveControl;
