import type { PointerEvent } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import {
  AimOutlined,
  BlockOutlined,
  ColumnWidthOutlined,
  DragOutlined,
  ExpandOutlined,
  EyeOutlined,
  MinusOutlined,
  PlusOutlined,
  SafetyOutlined,
  SwapOutlined,
} from '@ant-design/icons';

import type { Geometry, Hole, Point, Polygon, Side } from '../types';

import { Board, Dimensions, Grid } from './Board';
import { colors, drillColor } from './colors';
import type { Pick } from './projection';
import { distance, initialView, pick, project, rectangle, zoomAt } from './projection';
import styles from './Viewport.module.scss';

interface ViewportProps {
  flip?: 'x' | 'y';
  geometry: Geometry;
  highlight: Point[];
  holes: Hole[];
  markers?: Array<Point & { label?: number }>;
  onAddZone: (zone: Polygon) => void;
  onSelectHole?: (index: number) => void;
  onSide: (side: Side) => void;
  opposite?: Geometry;
  output?: boolean;
  routes?: string[];
  side: Side;
  sides: Side[];
  zh: boolean;
  zones: Polygon[];
}

type Mode = 'copper' | 'keep' | 'removal';
type Tool = 'measure' | 'pan' | 'protect';

const noHoles: Hole[] = [];
const center = { x: 0, y: 0 };

export default function Viewport({
  flip,
  geometry,
  highlight,
  holes,
  markers,
  onAddZone,
  onSelectHole,
  onSide,
  opposite,
  output,
  routes,
  side,
  sides,
  zh,
  zones,
}: ViewportProps) {
  const t = (en: string, tw: string) => (zh ? tw : en);
  const { bounds } = geometry;
  const coordinates = useRef<HTMLSpanElement>(null);
  const stage = useRef<SVGSVGElement>(null);
  const drag = useRef<null | { origin: Point; pan: Point }>(null);
  const [size, setSize] = useState({ height: 400, width: 600 });
  const [view, setView] = useState(initialView);
  const [mode, setMode] = useState<Mode>(output ? 'removal' : 'keep');
  const [tool, setTool] = useState<Tool>('pan');
  const [showHoles, setShowHoles] = useState(true);
  const [overlay, setOverlay] = useState(false);
  const [physical, setPhysical] = useState(true);
  const [start, setStart] = useState<Pick>();
  const [end, setEnd] = useState<Pick>();
  const [cursor, setCursor] = useState<Pick>();
  const mirror = physical && side === 'bottom' ? flip : undefined;
  const { cad, cx, cy, scale, screen, transform } = project(bounds, size, view, mirror);
  const visibleHoles = showHoles ? holes : noHoles;
  const origin = screen(bounds);
  const other = side === 'top' ? 'bottom' : 'top';
  const labels = {
    bottom: t('Bottom', '底層'),
    copper: t('Source', '原始銅層'),
    edge: t('Edge', '邊緣'),
    free: t('Free', '自由'),
    hole: t('Hole center', '孔中心'),
    keep: t('Copper left', '保留銅'),
    removal: t('Removal', '移除區'),
    top: t('Top', '頂層'),
  };

  const clearCursor = () => {
    setCursor(undefined);

    if (coordinates.current) coordinates.current.textContent = '';
  };

  useLayoutEffect(() => {
    const svg = stage.current!;

    const resize = () => setSize({ height: svg.clientHeight, width: svg.clientWidth });
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY) return;

      event.preventDefault();

      const box = svg.getBoundingClientRect();
      const offset = { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };

      setView((prev) => zoomAt(prev, event.deltaY > 0 ? 0.88 : 1 / 0.88, offset));
      clearCursor();
    };

    const observer = new ResizeObserver(resize);

    resize();
    observer.observe(svg);
    svg.addEventListener('wheel', wheel, { passive: false });

    return () => {
      observer.disconnect();
      svg.removeEventListener('wheel', wheel);
    };
  }, []);

  const choose = (next: Tool) => {
    setStart(undefined);
    setEnd(undefined);
    setCursor(undefined);
    setTool(next);
  };

  useEffect(() => {
    choose('pan');
    setPhysical(true);
  }, [side, flip]);

  useEffect(() => {
    setView(initialView);
    choose('pan');
  }, [bounds.x, bounds.y, bounds.width, bounds.height]);

  // A changed drill offset can leave a snapped endpoint over empty space.
  // Preserve free measurements and points that are still on the same slot.
  useLayoutEffect(() => {
    if (tool !== 'measure') return;

    for (const point of [start, end]) {
      if (point?.hole === undefined) continue;

      const hole = holes[point.hole];

      if (!hole || pick(point, [hole], [], 1e-6).feature !== 'hole') {
        choose('measure');
        break;
      }
    }
  }, [holes, start, end, tool]);

  const position = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();

    return cad({ x: e.clientX - box.left, y: e.clientY - box.top });
  };

  const locate = (e: PointerEvent<SVGSVGElement>) => {
    const p = position(e);

    if (tool === 'protect') {
      p.x = Math.max(bounds.x, Math.min(bounds.x + bounds.width, p.x));
      p.y = Math.max(bounds.y, Math.min(bounds.y + bounds.height, p.y));
    }

    if (e.shiftKey || tool === 'protect') return { ...p, feature: 'free' as const };

    return pick(
      p,
      visibleHoles,
      tool === 'measure' ? [...geometry[mode], ...geometry.board] : [],
      8 / scale,
      tool === 'pan',
    );
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;

    if (tool === 'pan') {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { origin: { x: e.clientX, y: e.clientY }, pan: view.pan };

      return;
    }

    const point = locate(e);

    if (!start || end) {
      setStart(point);
      setEnd(undefined);
    } else if (tool === 'measure') {
      setEnd(point);
    } else if (Math.abs(start.x - point.x) >= 0.001 && Math.abs(start.y - point.y) >= 0.001) {
      onAddZone(rectangle(start, point));
      choose('pan');
    }
  };

  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (drag.current) {
      const { origin, pan } = drag.current;

      setView({ ...view, pan: { x: pan.x + e.clientX - origin.x, y: pan.y + e.clientY - origin.y } });

      return;
    }

    const snap = tool !== 'pan' && !end ? locate(e) : undefined;
    const point = snap ?? position(e);

    if (snap) setCursor(snap);

    // Avoid re-rendering the board and legend on every pan-tool hover.
    if (coordinates.current) {
      coordinates.current.textContent = `X ${point.x.toFixed(3)}   Y ${point.y.toFixed(3)} mm`;
    }
  };

  const up = (e: PointerEvent<SVGSVGElement>) => {
    const current = drag.current;

    drag.current = null;

    if (!current || distance(current.origin, { x: e.clientX, y: e.clientY }) > 3 || !onSelectHole) return;

    const { hole } = locate(e);

    if (hole !== undefined) onSelectHole(hole);
  };

  const finish = end ?? cursor;
  const a = start && screen(start);
  const b = finish && screen(finish);
  const guide = () => {
    if (tool === 'pan') return t('Drag to pan · Scroll to zoom', '拖曳平移 · 滾輪縮放');

    if (tool === 'protect') {
      return start ? t('Click the opposite corner', '點選對角') : t('Click the first corner', '點選第一個角');
    }

    if (!start || !finish) return t('Pick two points · Shift for free measurement', '點選兩點 · 按住 Shift 自由量測');

    const d = distance(start, finish);
    const first = start.hole !== undefined && holes[start.hole];
    const last = finish.hole !== undefined && holes[finish.hole];

    if (first && last && first !== last && !first.end && !last.end) {
      return `${t('Centers', '中心距')} ${d.toFixed(3)} mm · ${t('Clearance', '淨距')} ${(d - (first.diameter + last.diameter) / 2).toFixed(3)} mm`;
    }

    return `${labels[start.feature]} → ${labels[finish.feature]} · ${d.toFixed(3)} mm`;
  };

  const zoom = (factor: number) => setView((prev) => zoomAt(prev, factor, center));
  const canDraw = geometry.board.length > 0 && bounds.width > 0 && bounds.height > 0;
  const tools = [
    { icon: <DragOutlined />, label: t('Pan', '平移'), tool: 'pan' },
    { icon: <ColumnWidthOutlined />, label: t('Measure', '量測'), tool: 'measure' },
    { icon: <SafetyOutlined />, label: t('Protect', '保護區'), tool: 'protect' },
  ] as const;

  return (
    <section
      aria-label={t('PCB preview', '電路板預覽')}
      className={styles.viewport}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && tool !== 'pan') {
          e.stopPropagation();
          choose('pan');
        }
      }}
    >
      <header>
        <div className={styles.faces}>
          <div aria-label={t('Board side', '板面')} className={styles.segmented} role="group">
            {sides.map((name) => (
              <button aria-pressed={side === name} key={name} onClick={() => onSide(name)} type="button">
                <i style={{ background: colors[name] }} />
                {labels[name]}
              </button>
            ))}
          </div>
          {flip && side === 'bottom' && (
            <button
              aria-label={t('After flip', '翻板後')}
              aria-pressed={physical}
              className={styles.toggle}
              onClick={() => {
                choose('pan');
                setPhysical(!physical);
              }}
              title={t('After flip', '翻板後')}
              type="button"
            >
              <SwapOutlined rotate={flip === 'x' ? 0 : 90} />
              <span className={styles.caption}>{t('After flip', '翻板後')}</span>
            </button>
          )}
        </div>
        <div aria-label={t('Preview mode', '預覽模式')} className={styles.segmented} role="group">
          {(['copper', 'keep', 'removal'] as const).map((name) => (
            <button
              aria-pressed={mode === name}
              key={name}
              onClick={() => {
                choose('pan');
                setMode(name);
              }}
              type="button"
            >
              {labels[name]}
            </button>
          ))}
        </div>
      </header>
      <div className={styles.canvas}>
        <svg
          aria-label={`${labels[side]} · ${labels[mode]}`}
          className={tool === 'pan' ? styles.pan : undefined}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onPointerDown={canDraw ? down : undefined}
          onPointerLeave={clearCursor}
          onPointerMove={canDraw ? move : undefined}
          onPointerUp={up}
          ref={stage}
          role="img"
          tabIndex={-1}
        >
          {canDraw ? (
            <>
              <Grid origin={origin} scale={scale} />
              <Dimensions bounds={bounds} cx={cx} cy={cy} output={output} scale={scale} />
              <g transform={transform}>
                <Board
                  geometry={geometry}
                  holes={visibleHoles}
                  mode={mode}
                  overlay={overlay ? opposite : undefined}
                  routes={routes}
                  scale={scale}
                  side={side}
                  zones={zones}
                />
              </g>
              <g fill="none" stroke={colors.hole} transform={`translate(${origin.x},${origin.y})`}>
                <circle r={4} />
                <path d="M-11 0H11M0-11V11" />
              </g>
              {markers?.map((p, i) => (
                <g key={i} transform={`translate(${screen(p).x} ${screen(p).y})`}>
                  <circle fill="#14262c" r={14} />
                  <circle fill="none" r={12} stroke="#6fffd8" strokeWidth={2} />
                  <text fill="white" fontSize={11} fontWeight={600} textAnchor="middle" y={4}>
                    F{p.label ?? i + 1}
                  </text>
                </g>
              ))}
              {highlight.map((p, i) => (
                <circle
                  cx={screen(p).x}
                  cy={screen(p).y}
                  fill="none"
                  key={i}
                  r={13}
                  stroke="#ff466a"
                  strokeWidth={2.5}
                />
              ))}
              {a &&
                b &&
                (tool === 'protect' ? (
                  <rect
                    fill={colors.protected}
                    fillOpacity={0.24}
                    height={Math.abs(b.y - a.y)}
                    stroke={colors.protected}
                    width={Math.abs(b.x - a.x)}
                    x={Math.min(a.x, b.x)}
                    y={Math.min(a.y, b.y)}
                  />
                ) : (
                  <line stroke="#fff" strokeDasharray="4 3" strokeWidth={2} x1={a.x} x2={b.x} y1={a.y} y2={b.y} />
                ))}
              {a && <circle cx={a.x} cy={a.y} fill="#fff" r={4} stroke="#162d47" />}
              {tool !== 'pan' && b && (
                <circle
                  cx={b.x}
                  cy={b.y}
                  fill={finish?.feature === 'free' ? 'none' : colors.hole}
                  r={5}
                  stroke="white"
                />
              )}
            </>
          ) : (
            <text fill="#bccee0" textAnchor="middle" x="50%" y="50%">
              {t('No board geometry', '尚無板圖')}
            </text>
          )}
        </svg>
        <div className={styles.meta}>
          <span>
            <AimOutlined />
            {output ? t('Export frame · mm', '匯出範圍 · mm') : t('CAD coordinates · mm', 'CAD 座標 · mm')}
          </span>
          <span>
            {output
              ? side === 'bottom'
                ? t('Bottom · flip applied', '底層 · 已套用翻面')
                : t('Top · original', '頂層 · 原視角')
              : mirror
                ? mirror === 'x'
                  ? t('Flipped left to right', '左右翻面')
                  : t('Flipped top to bottom', '上下翻面')
                : t('Top-down · no mirror', '俯視 · 未鏡射')}
          </span>
        </div>
        {canDraw && (
          <div className={styles.readout}>
            <output>{guide()}</output>
            <span className={styles.coordinates} ref={coordinates} />
          </div>
        )}
      </div>
      <footer>
        <div className={styles.controls}>
          <div aria-label={t('Tools', '工具')} className={styles.segmented} role="group">
            {tools
              .filter((item) => !output || item.tool !== 'protect')
              .map(({ icon, label, tool: key }) => (
                <button
                  aria-label={label}
                  aria-pressed={tool === key}
                  disabled={!canDraw}
                  key={key}
                  onClick={() => {
                    if (key === 'protect' && mode === 'copper') setMode('keep');

                    choose(key);
                  }}
                  title={label}
                  type="button"
                >
                  {icon}
                  <span className={styles.caption}>{label}</span>
                </button>
              ))}
          </div>
          {(!!holes.length || opposite) && (
            <div aria-label={t('Visibility', '顯示')} className={styles.visibility} role="group">
              {!!holes.length && (
                <button
                  aria-label={t('Show holes', '顯示鑽孔')}
                  aria-pressed={showHoles}
                  className={styles.toggle}
                  onClick={() => setShowHoles(!showHoles)}
                  title={t('Show holes', '顯示鑽孔')}
                  type="button"
                >
                  <EyeOutlined />
                  <span className={styles.caption}>{t('Holes', '鑽孔')}</span>
                </button>
              )}
              {opposite && (
                <button
                  aria-label={t('Overlay', '疊圖')}
                  aria-pressed={overlay}
                  className={styles.toggle}
                  onClick={() => setOverlay(!overlay)}
                  title={t('Overlay opposite side', '疊加另一面的銅層')}
                  type="button"
                >
                  <BlockOutlined />
                  <span className={styles.caption}>{t('Overlay', '疊圖')}</span>
                </button>
              )}
            </div>
          )}
          <div className={styles.zoom}>
            <button
              aria-label={t('Zoom out', '縮小')}
              disabled={view.zoom <= 0.25}
              onClick={() => zoom(0.8)}
              title={t('Zoom out', '縮小')}
              type="button"
            >
              <MinusOutlined />
            </button>
            <span>{Math.round(view.zoom * 100)}%</span>
            <button
              aria-label={t('Zoom in', '放大')}
              disabled={view.zoom >= 64}
              onClick={() => zoom(1.25)}
              title={t('Zoom in', '放大')}
              type="button"
            >
              <PlusOutlined />
            </button>
            <button
              aria-label={t('Fit board', '符合視窗')}
              onClick={() => setView(initialView)}
              title={t('Fit board', '符合視窗')}
              type="button"
            >
              <ExpandOutlined />
            </button>
          </div>
        </div>
        <div className={styles.legend}>
          <span>
            <i style={{ background: mode === 'removal' ? colors.removal : colors[side] }} />
            {labels[mode]}
          </span>
          {mode === 'keep' && (
            <span>
              <i style={{ background: colors.foil[side] }} />
              {t('Extra foil', '額外留銅')}
            </span>
          )}
          {!!visibleHoles.length &&
            routes &&
            Array.from(new Set(routes)).map((route) => (
              <span key={route}>
                <i
                  className={styles.hole}
                  style={{ borderStyle: route === 'exclude' ? 'dashed' : 'solid', color: drillColor(route) }}
                />
                {route === 'uv'
                  ? t('UV proposal', 'UV 提案')
                  : route === 'existing'
                    ? t('Existing', '既有孔')
                    : route === 'exclude'
                      ? t('Excluded', '排除')
                      : t('External', '外部鑽孔')}
              </span>
            ))}
          {!!visibleHoles.length && !routes && (
            <span>
              <i className={styles.hole} style={{ color: colors.hole }} />
              {t('Holes', '鑽孔')}
            </span>
          )}
          {overlay && opposite && (
            <span>
              <i style={{ background: colors[other] }} />
              {labels[other]}
            </span>
          )}
          {mode !== 'copper' && !!zones.length && (
            <span>
              <i style={{ background: colors.protected }} />
              {t('Protected', '保護區')}
            </span>
          )}
        </div>
      </footer>
    </section>
  );
}
