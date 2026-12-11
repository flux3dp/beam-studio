import React, { useEffect, useRef, useState } from 'react';

import { sprintf } from 'sprintf-js';

import type { Scene } from '@core/app/svgedit/warp/scene';
import type { Field, Point } from '@core/app/svgedit/warp/utils/field';

import BitmapPreview from './BitmapPreview';
import type { BitmapResults } from './useBitmapPreview';
import styles from './ShapeTransform.module.scss';

interface MeshProps {
  scene: Scene;
  points: Point[];
  field?: Field;
  paths: string[];
  handleLabel: string;
  editable: boolean;
  onMove: (index: number, p: Point) => void;
  onDrag: (active: boolean) => void;
  images?: BitmapResults;
  showOriginal: boolean;
}

const list = (points: Point[]) => points.map(({x,y}) => x + ',' + y).join(' ');
const directions: Record<string, Point> = { ArrowDown:{x:0,y:1},ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},ArrowUp:{x:0,y:-1} };

export default function Mesh({ images, showOriginal, scene, points, field, paths, handleLabel, editable, onMove, onDrag }: MeshProps) {
  const { box } = scene;
  const [view,setView] = useState({ zoom:1, x:0, y:0 });
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; index: number; last: Point; offset: Point } | null>(null);
  const frame = useRef<number>(0);
  const pending = useRef<Point | null>(null);
  const cell = Math.max(box.width/400,box.height/240) / view.zoom;
  const w = cell*520;
  const h = cell*340;
  const x = box.x + (box.width-w)/2 + view.x;
  const y = box.y + (box.height-h)/2 + view.y;
  const side = Math.sqrt(points.length);
  const local = (event: React.PointerEvent) => new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());

  useEffect(() => () => cancelAnimationFrame(frame.current),[]);

  const down = (e: React.PointerEvent<SVGElement>, index: number) => {
    if (!e.isPrimary || e.button !== 0 || drag.current) return;
    const last = local(e);
    const point = points[index] ?? last;

    drag.current = { id:e.pointerId, index, last, offset: {x:point.x-last.x,y:point.y-last.y} };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (index >= 0) {
      e.stopPropagation();
      e.currentTarget.focus();
      onDrag(true);
    }
  };
  const flush = () => {
    frame.current = 0;
    if (pending.current && drag.current) onMove(drag.current.index,pending.current);
    pending.current = null;
  };
  const move = (e: React.PointerEvent) => {
    const active = drag.current;
    if (!active || active.id !== e.pointerId) return;
    const p = local(e);
    if (active.index === -1) {
      setView({...view,x:view.x+active.last.x-p.x,y:view.y+active.last.y-p.y});
    } else {
      pending.current = {x:p.x+active.offset.x,y:p.y+active.offset.y};
      if (!frame.current) frame.current = requestAnimationFrame(flush);
    }
  };
  const finish = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    if (e.type === 'pointerup' && drag.current.index >= 0) move(e);
    cancelAnimationFrame(frame.current);
    flush();
    drag.current = null;
    onDrag(false);
  };

  const net: Point[][] = [];
  for (let i=0;i<side;i++) {
    net.push(points.slice(i*side,(i+1)*side),points.filter((_,j)=>j%side===i));
  }
  const edges = field ? Array.from({length:4},(_,edge) => Array.from({length:33},(_,i) => {
    const t=i/32;
    return field.map(edge===0 || edge===2 ? t : edge===1 ? 1 : 0,edge===1 || edge===3 ? t : edge===2 ? 1 : 0);
  })) : [];

  return <svg ref={svg} className={styles.mesh} viewBox={[x,y,w,h].join(' ')}
    onPointerDown={(e)=>down(e,-1)} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
    onWheel={(e)=>setView({...view,zoom:Math.max(0.125,Math.min(8,view.zoom*Math.exp(-0.002*e.deltaY)))})}>
    {scene.leaves.map((leaf,i) => leaf.image ? <BitmapPreview key={i} image={leaf.image} result={images?.get(leaf)} field={field} box={box} original={showOriginal}/> : <path key={i} d={paths[i]} vectorEffect="non-scaling-stroke"
      fill={leaf.element.getAttribute('fill') || 'none'} fillRule={leaf.element.getAttribute('fill-rule') === 'evenodd' ? 'evenodd' : 'nonzero'}
      fillOpacity={leaf.element.getAttribute('fill-opacity') ?? 1} stroke={leaf.element.getAttribute('stroke') || 'currentColor'} />)}
    {net.map((line,i) => <polyline key={i} className={styles.net} points={list(line)} />)}
    {edges.map((line,i) => <polyline key={i} className={styles.edge} points={list(line)} />)}
    {editable && points.map((p,i) => <g key={i} className={styles.handle} role="button" tabIndex={0}
      aria-label={sprintf(handleLabel,i+1,Math.floor(i/side)+1,i%side+1)}
      onPointerDown={(e)=>down(e,i)}
      onKeyDown={(e)=>{
        const direction = directions[e.key];
        if (!direction) return;
        e.preventDefault(); e.stopPropagation();
        const step = e.shiftKey ? 10 : 1;
        onMove(i,{x:p.x+step*direction.x,y:p.y+step*direction.y});
      }}>
      <circle cx={p.x} cy={p.y} r={cell*12} fill="transparent"/>
      <circle className={styles.dot} cx={p.x} cy={p.y} r={cell*4} />
    </g>)}
  </svg>;
}
