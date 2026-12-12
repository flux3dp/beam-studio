import type { CSSProperties } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';

import { allocateToolbar, fitMachineName, fitName, needsCompactRow, titlePosition } from './allocateToolbar';
import { getFileEditGroups, type ToolbarLayout } from './layout';

interface RowLayout {
  compact: boolean;
  fitted?: { full: string; visible: string };
  level: number;
  machineWidth?: number;
  x?: number;
}

const initial: RowLayout = { compact: false, level: 0 };

// Measure other levels and normal density independently of what is on screen. The inert copy
// contains no live components, IDs, menu callbacks or focus targets and is removed before paint.
function measureRow(row: HTMLElement, isWeb: boolean, phone: boolean, standard: boolean, previous: RowLayout) {
  const width = row.getBoundingClientRect().width;

  if (!width) return previous;

  const probe = row.cloneNode(true) as HTMLElement;
  const [left, right] = [probe.firstElementChild, probe.lastElementChild] as HTMLElement[];
  const firstAction = right.querySelector('button');

  if (!firstAction) return previous;

  probe.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
  probe.inert = true;
  probe.setAttribute('aria-hidden', 'true');
  Object.assign(probe.style, { left: '0', position: 'absolute', top: '0', visibility: 'hidden', width: `${width}px` });
  probe.style.removeProperty('--machine-name-width');
  // Keep the machine anchored on the right even when testing a candidate left group that cannot fit.
  Object.assign(left.style, { left: isWeb ? 'var(--edge)' : '0', position: 'absolute' });
  row.after(probe);

  try {
    const origin = probe.getBoundingClientRect().left;
    const title = probe.querySelector<HTMLElement>('[data-document-name]');
    const text = title?.querySelector<HTMLElement>('[data-title-text]');
    const full = title?.dataset.documentName ?? '';
    const measure = (value: string) => {
      if (!text) return 0;

      text.textContent = value;

      return text.getBoundingClientRect().width;
    };
    const naturalText = measure(full);
    const documentWidth = title?.getBoundingClientRect().width ?? 0;
    const fixedWidth = documentWidth - naturalText;
    const markerWidth = fixedWidth + measure('…');

    if (phone) {
      return {
        ...initial,
        fitted: { full, visible: fitName(full, width - 24 - fixedWidth, measure) },
        machineWidth: 0,
      };
    }

    probe.dataset.compact = 'false';
    probe.dataset.machineIcon = 'false';

    const machineNameWidth = right.querySelector('[data-machine-name]')?.getBoundingClientRect().width ?? 0;
    // Reserve the entire action group, including the modes and document settings before the machine.
    const machineLeft = () => firstAction.getBoundingClientRect().left - origin;

    if (!isWeb) {
      // Home, one readable active document, Add and the native safe area have priority over the name.
      const home = left.querySelector('[data-home-tab]')?.getBoundingClientRect().width ?? 0;
      const add = left.querySelector('[data-add-tab]')?.getBoundingClientRect().width ?? 0;
      const reserve = Number(left.querySelector<HTMLElement>('[data-active-tab-min]')?.dataset.activeTabMin ?? 96);
      // Two 8 px curved corners, two 4 px tab margins and a 4 px gap before Add.
      const required = left.getBoundingClientRect().left - origin + home + reserve + add + 28;

      return { ...initial, machineWidth: fitMachineName(machineNameWidth, required - machineLeft()) };
    }

    const groups = Array.from(left.querySelectorAll<HTMLElement>('[data-toolbar-group]'));
    const key = left.querySelector('[data-tool]');
    const levels = standard && key && groups.length === 4 ? [0, 1, 2] : [0];
    const geometry = (compact: boolean) => {
      probe.dataset.compact = String(compact);
      probe.dataset.machineIcon = 'false';

      const rightWithLabel = machineLeft();

      probe.dataset.machineIcon = 'true';

      const rightIconOnly = machineLeft();
      const leftEdges = levels.map((level) => {
        if (standard && key) {
          // These groups contain equal-sized Web keys. Reuse their real boxes, gaps and dividers.
          getFileEditGroups(true, level).forEach((tools, index) => {
            groups[index]?.replaceChildren(...tools.map(() => key.cloneNode(false)));
          });
        }

        const keys = left.querySelectorAll('button');
        const last = keys[keys.length - 1];

        return (last ?? left).getBoundingClientRect().right - origin;
      });

      return { leftEdges, rightIconOnly, rightWithLabel };
    };

    const normal = geometry(false);
    const needCompact = needsCompactRow(normal, documentWidth, markerWidth, previous.compact);
    const allocation = allocateToolbar({
      compact: needCompact ? geometry(true) : normal,
      documentWidth,
      machineNameWidth,
      markerWidth,
      normal,
      previous,
    });
    const visible = fitName(full, allocation.documentBudget - fixedWidth, measure);
    const x = titlePosition(width, allocation.left, allocation.right, measure(visible) + fixedWidth);

    return {
      compact: allocation.compact,
      fitted: { full, visible },
      level: allocation.level,
      machineWidth: allocation.machineWidth,
      x,
    };
  } finally {
    probe.remove();
  }
}

export function useWebToolbarLayout(isWeb: boolean, phone: boolean, layout: null | ToolbarLayout) {
  const bar = useRef<HTMLDivElement>(null);
  const left = useRef<HTMLDivElement>(null);
  const machines = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<RowLayout>(initial);

  useLayoutEffect(() => {
    const row = bar.current;

    if (!row) return;

    let previous = initial;
    let frame = 0;
    let mounted = true;
    const measure = () => {
      frame = 0;

      const next = measureRow(row, isWeb, phone, layout === 'web', previous);

      if (
        next.level === previous.level &&
        next.compact === previous.compact &&
        next.machineWidth === previous.machineWidth &&
        next.x === previous.x &&
        next.fitted?.full === previous.fitted?.full &&
        next.fitted?.visible === previous.fitted?.visible
      ) {
        return;
      }

      previous = next;
      setResult(next);
    };
    const schedule = () => {
      if (mounted && !frame) frame = requestAnimationFrame(measure);
    };

    measure();

    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);

    [row, left.current, machines.current].forEach((element) => element && observer?.observe(element));

    const changes = new MutationObserver(schedule);

    changes.observe(row, {
      attributeFilter: ['class', 'data-document-name', 'data-active-tab-min'],
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    void document.fonts?.ready.then(schedule);

    return () => {
      mounted = false;
      observer?.disconnect();
      changes.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [isWeb, phone, layout]);

  const style = {
    '--machine-name-width': result.machineWidth === undefined ? undefined : `${result.machineWidth}px`,
    '--title-x': `${result.x ?? 0}px`,
  } as CSSProperties;

  return { ...result, bar, left, machines, style };
}
