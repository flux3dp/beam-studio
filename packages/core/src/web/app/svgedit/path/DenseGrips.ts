import type { IPathNodePoint, ISVGPath } from '@core/interfaces/ISVGPath';

import { GRIP_SIZE } from './PathNodePoint';

// Only the SVG overlay is sampled. A bucket stores every anchor, including those without a circle.
const CELL = GRIP_SIZE * 2;
const HIT_RADIUS = GRIP_SIZE + 0.5; // include the stroke

export const DENSE_THRESHOLD = 2000;

export default class DenseGrips {
  private readonly layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  private readonly observer = new ResizeObserver(() => this.onViewportChange());
  private readonly buckets = new Map<number, IPathNodePoint[]>();
  private visible = new Set<IPathNodePoint>();
  private hover?: IPathNodePoint;
  private columns = 0;
  private rows = 0;
  private left = 0;
  private top = 0;

  constructor(
    private path: ISVGPath,
    private area: HTMLElement,
    container: SVGGElement,
  ) {
    // Handles stay above the anchors, even when panning brings new anchors into view.
    container.prepend(this.layer);
    area.addEventListener('scroll', this.onViewportChange);
    area.addEventListener('pointermove', this.onHover);
    this.observer.observe(area);
  }

  dispose() {
    this.observer.disconnect();
    this.area.removeEventListener('scroll', this.onViewportChange);
    this.area.removeEventListener('pointermove', this.onHover);
    this.layer.remove();
  }

  private show(point: IPathNodePoint) {
    if (!point.elem?.isConnected) point.show();
    else point.update();

    if (point.elem && point.elem.parentNode !== this.layer) this.layer.append(point.elem);
  }

  private drop(point: IPathNodePoint) {
    point.controlPoints.forEach((cp) => {
      if (cp.elem) cp.hide();
    });
    point.elem?.remove();
    point.elem = undefined;
  }

  private onViewportChange = () => this.render(false);

  render(force = true) {
    if (!this.layer.isConnected) return;

    // The selector translation follows svgcontent in a microtask after zoom. Use the new
    // content origin immediately, keeping a cell of overscan and a stable grid while panning.
    const origin = document.querySelector<SVGSVGElement>('#svgcontent')?.getScreenCTM();
    const { height, width, x, y } = this.area.getBoundingClientRect();
    const left = Math.floor((x - (origin?.e ?? 0)) / CELL) - 1;
    const top = Math.floor((y - (origin?.f ?? 0)) / CELL) - 1;
    const columns = Math.ceil(width / CELL) + 3;
    const rows = Math.ceil(height / CELL) + 3;

    if (!force && left === this.left && top === this.top && rows === this.rows && columns === this.columns) return;

    this.left = left;
    this.top = top;
    this.columns = columns;
    this.rows = rows;

    this.buckets.clear();

    for (const point of this.path.nodePoints) {
      const pos = point.getDisplayPosition();
      const col = Math.floor(pos.x / CELL) - left;
      const row = Math.floor(pos.y / CELL) - top;

      if (col < 0 || row < 0 || row >= rows || col >= columns) continue;

      const key = row * columns + col;
      const cell = this.buckets.get(key);

      if (cell) cell.push(point);
      else this.buckets.set(key, [point]);
    }

    this.refresh(force);
  }

  refresh(moved = false) {
    const next = new Set<IPathNodePoint>();

    for (const cell of this.buckets.values()) {
      next.add(cell.findLast((point) => point.isSelected) ?? cell[cell.length - 1]);
    }

    // Keep the active anchor, adjacent nodes and controls even across viewport boundaries.
    const selected = this.path.selected_pts.length === 1 && this.path.nodePoints[this.path.selected_pts[0]];

    if (selected) {
      if (selected.prev) next.add(selected.prev);

      if (selected.next) next.add(selected.next);

      next.add(selected);
    }

    if (this.hover) this.visible.add(this.hover);

    this.hover = undefined;

    for (const point of this.visible) {
      if (!next.has(point)) this.drop(point);
    }

    for (const point of next) {
      if (moved || !this.visible.has(point)) this.show(point);
    }

    if (selected && selected.elem && selected.elem !== this.layer.lastChild) this.layer.append(selected.elem);

    this.visible = next;
  }

  hit(event: MouseEvent | TouchEvent) {
    const { clientX, clientY } = 'touches' in event ? (event.touches[0] ?? event.changedTouches[0]) : event;
    const origin = this.layer.getScreenCTM();

    if (!origin) return;

    const x = clientX - origin.e;
    const y = clientY - origin.f;
    const col = Math.floor(x / CELL) - this.left;
    const row = Math.floor(y / CELL) - this.top;
    let hit: IPathNodePoint | undefined;

    // Test actual circles in the nine possible buckets. As with the full SVG, the last
    // anchor in path order wins when several grips cover the pointer.
    for (let j = row - 1; j <= row + 1; j++) {
      for (let i = col - 1; i <= col + 1; i++) {
        const cell = this.buckets.get(j * this.columns + i);
        const point = cell?.findLast((candidate) => {
          const pos = candidate.getDisplayPosition();

          return (pos.x - x) ** 2 + (pos.y - y) ** 2 <= HIT_RADIUS ** 2;
        });

        if (point && (!hit || point.index > hit.index)) hit = point;
      }
    }

    return hit;
  }

  private onHover = (event: PointerEvent) => {
    if (event.buttons || this.path.dragging) return;

    const point = this.hit(event);

    if (point === this.hover) return;

    if (this.hover && !this.visible.has(this.hover)) this.drop(this.hover);

    this.hover = point;

    if (point && !this.visible.has(point)) this.show(point);

    if (point?.elem && point.elem !== this.layer.lastChild) this.layer.append(point.elem);
  };
}
