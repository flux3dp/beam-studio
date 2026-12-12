import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { sprintf } from 'sprintf-js';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import type { Scene } from '@core/app/svgedit/warp/scene';
import type { Field, Point } from '@core/app/svgedit/warp/utils/field';
import type { Matrix } from '@core/app/svgedit/warp/utils/shear';

import BitmapPreview from './BitmapPreview';
import styles from './ShapeTransform.module.scss';
import type { BitmapResults } from './useBitmapPreview';

interface MeshProps {
  affine?: Matrix;
  editable: boolean;
  field?: Field;
  handleLabel: string;
  images?: BitmapResults;
  onDrag: (active: boolean) => void;
  onMove: (index: number, p: Point) => void;
  paths: string[];
  points: Point[];
  scene: Scene;
  showOriginal: boolean;
}

const list = (points: Point[]) => points.map(({ x, y }) => x + ',' + y).join(' ');
const directions: Record<string, Point> = {
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
};

// Keep the baked group's paint inheritance and compositing in the overlay. IDs and editor metadata
// belong to the originals. Cache the presentation tree across pointer frames.
const paintAttributes = [
  'display',
  'visibility',
  'opacity',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-miterlimit',
  'stroke-linecap',
  'stroke-linejoin',
  'vector-effect',
] as const;

interface ArtworkNode {
  children: ArtworkNode[];
  index?: number;
  paint: React.CSSProperties;
}

function previewTree(scene: Scene): ArtworkNode[] {
  const indices = new Map(scene.leaves.map((leaf, index) => [leaf.element, index]));
  const visit = (element: SVGElement): ArtworkNode => {
    const paint = Object.fromEntries(
      paintAttributes
        .filter((attr) => element.hasAttribute(attr))
        .map((attr) => [
          attr.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()),
          element.getAttribute(attr),
        ]),
    );

    return {
      children: Array.from(element.children)
        .filter((child) => child.localName !== 'title')
        .map((child) => visit(child as SVGElement)),
      index: indices.get(element),
      paint,
    };
  };

  return scene.templates.map(visit);
}

export default function Mesh({
  affine,
  editable,
  field,
  handleLabel,
  images,
  onDrag,
  onMove,
  paths,
  points,
  scene,
  showOriginal,
}: MeshProps) {
  const { box } = scene;
  const artwork = useMemo(() => previewTree(scene), [scene]);
  const [scale, setScale] = useState(1);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<null | { id: number; index: number; offset: Point }>(null);
  const frame = useRef<number>(0);
  const pending = useRef<null | Point>(null);

  useLayoutEffect(() => {
    const content = document.getElementById('svgcontent');
    const overlay = svg.current;

    if (!content || !overlay) return;

    const sync = () => {
      for (const attr of ['x', 'y', 'width', 'height', 'viewBox', 'preserveAspectRatio', 'transform']) {
        const value = content.getAttribute(attr);

        if (value === null) overlay.removeAttribute(attr);
        else overlay.setAttribute(attr, value);
      }

      const m = overlay.getScreenCTM?.();

      if (m) setScale(Math.hypot(m.a, m.b) || 1);
    };

    sync();

    const observer = new MutationObserver(sync);

    observer.observe(content, {
      attributeFilter: ['x', 'y', 'width', 'height', 'viewBox', 'transform'],
      attributes: true,
    });
    window.addEventListener('resize', sync);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', sync);
    };
  }, []);

  const cell = 1 / scale;
  const side = Math.sqrt(points.length);
  const local = (event: React.PointerEvent) =>
    new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());

  useEffect(() => {
    const handOffToPinch = (event: TouchEvent) => {
      if (event.touches.length < 2 || !drag.current) return;

      cancelAnimationFrame(frame.current);
      frame.current = 0;
      pending.current = null;
      drag.current = null;
      onDrag(false);
    };

    window.addEventListener('touchstart', handOffToPinch, { capture: true, passive: true });

    return () => {
      cancelAnimationFrame(frame.current);
      window.removeEventListener('touchstart', handOffToPinch, true);
    };
  }, [onDrag]);

  const down = (e: React.PointerEvent<SVGElement>, index: number) => {
    if (!e.isPrimary || e.button !== 0 || drag.current || useCanvasStore.getState().spaceKey) return;

    const last = local(e);
    const point = points[index];

    drag.current = { id: e.pointerId, index, offset: { x: point.x - last.x, y: point.y - last.y } };
    e.currentTarget.setPointerCapture(e.pointerId);

    e.stopPropagation();
    e.currentTarget.focus();
    onDrag(true);
  };
  const flush = () => {
    frame.current = 0;

    if (pending.current && drag.current) onMove(drag.current.index, pending.current);

    pending.current = null;
  };
  const move = (e: React.PointerEvent) => {
    const active = drag.current;

    if (!active || active.id !== e.pointerId) return;

    const p = local(e);

    pending.current = { x: p.x + active.offset.x, y: p.y + active.offset.y };

    if (!frame.current) frame.current = requestAnimationFrame(flush);
  };
  const finish = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;

    if (e.type === 'pointerup') move(e);

    cancelAnimationFrame(frame.current);
    flush();
    drag.current = null;
    onDrag(false);
  };

  const net: Point[][] = [];

  for (let i = 0; i < side; i++) {
    net.push(
      points.slice(i * side, (i + 1) * side),
      points.filter((_, j) => j % side === i),
    );
  }

  const edges = field
    ? Array.from({ length: 4 }, (_, edge) =>
        Array.from({ length: 33 }, (_, i) => {
          const t = i / 32;

          return field.map(
            edge === 0 || edge === 2 ? t : edge === 1 ? 1 : 0,
            edge === 1 || edge === 3 ? t : edge === 2 ? 1 : 0,
          );
        }),
      )
    : [];

  function drawArtwork(node: ArtworkNode, key: number): React.ReactNode {
    if (node.index === undefined) {
      return (
        <g key={key} style={node.paint}>
          {node.children.map(drawArtwork)}
        </g>
      );
    }

    const leaf = scene.leaves[node.index];

    if (!leaf.image) {
      return (
        <path
          d={paths[node.index]}
          key={key}
          strokeDasharray={leaf.element.getAttribute('stroke-dasharray') ?? undefined}
          strokeDashoffset={leaf.element.getAttribute('stroke-dashoffset') ?? undefined}
          style={node.paint}
        />
      );
    }

    return (
      <g key={key} style={node.paint}>
        <BitmapPreview box={box} field={field} image={leaf.image} original={showOriginal} result={images?.get(leaf)} />
      </g>
    );
  }

  return (
    <svg
      className={styles.mesh}
      id="warp-overlay"
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onLostPointerCapture={finish}
      onPointerCancel={finish}
      onPointerMove={move}
      onPointerUp={finish}
      overflow="visible"
      pointerEvents="none"
      ref={svg}
    >
      <g transform={affine ? `matrix(${affine.join(' ')})` : undefined}>{artwork.map(drawArtwork)}</g>
      {net.map((line, i) => (
        <polyline className={styles.net} key={i} points={list(line)} />
      ))}
      {edges.map((line, i) => (
        <polyline className={styles.edge} key={i} points={list(line)} />
      ))}
      {editable &&
        points.map((p, i) => (
          <g
            aria-label={sprintf(handleLabel, i + 1, Math.floor(i / side) + 1, (i % side) + 1)}
            className={styles.handle}
            key={i}
            onKeyDown={(e) => {
              const direction = directions[e.key];

              if (!direction) return;

              e.preventDefault();
              e.stopPropagation();

              const step = e.shiftKey ? 10 : 1;

              onMove(i, { x: p.x + step * direction.x, y: p.y + step * direction.y });
            }}
            onPointerDown={(e) => down(e, i)}
            pointerEvents="all"
            role="button"
            tabIndex={0}
          >
            <circle
              cx={p.x}
              cy={p.y}
              fill="transparent"
              r={cell * (navigator.maxTouchPoints > 0 ? 22 : 10)}
              stroke="none"
              vectorEffect="non-scaling-stroke"
            />
            <circle className={styles.dot} cx={p.x} cy={p.y} r={cell * (navigator.maxTouchPoints > 0 ? 7 : 4)} />
          </g>
        ))}
    </svg>
  );
}
