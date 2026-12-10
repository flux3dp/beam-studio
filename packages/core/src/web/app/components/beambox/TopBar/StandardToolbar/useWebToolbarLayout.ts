import { useLayoutEffect, useRef, useState } from 'react';

const filenameReserve = 104;
// Includes the FLUX trigger and its 4 px gutter, Home, and three 17 px dividers.
const leftWidth = [471, 357, 319] as const;
const recoveryMargin = 16;

export function collapseLevel(rowWidth: number, machineWidth: number, previous: number) {
  const budget = rowWidth - machineWidth - filenameReserve;

  if (budget >= leftWidth[0] + (previous > 0 ? recoveryMargin : 0)) return 0;

  if (budget >= leftWidth[1] + (previous > 1 ? recoveryMargin : 0)) return 1;

  return 2;
}

export function useWebToolbarLayout(enabled: boolean) {
  const bar = useRef<HTMLDivElement>(null);
  const machines = useRef<HTMLDivElement>(null);
  const [level, setLevel] = useState(0);

  useLayoutEffect(() => {
    const row = bar.current;
    const right = machines.current;

    if (!enabled || !row || !right) return;

    let previous = 0;
    const measure = () => {
      const width = row.getBoundingClientRect().width;

      if (!width) return;

      const name = right.querySelector<HTMLElement>('[data-machine-name]');
      const visible = name && name.getClientRects().length > 0;
      const naturalName = visible ? Math.max(126, name.scrollWidth) : 0;
      const naturalRight = right.getBoundingClientRect().width + (visible ? naturalName - name.offsetWidth : 0);

      previous = collapseLevel(width, naturalRight, previous);
      setLevel(previous);

      const remaining = width - naturalRight - filenameReserve - leftWidth[2] + naturalName;

      if (visible && remaining < naturalName) {
        right.style.setProperty('--toolbar-machine-name', `${remaining >= 64 ? Math.min(80, remaining) : 0}px`);
      } else {
        right.style.removeProperty('--toolbar-machine-name');
      }
    };

    measure();

    const observer = new ResizeObserver(measure);

    observer.observe(row);
    observer.observe(right);

    // A shorter translation or a device rename can fit even when the text box is already clipped.
    const content = new MutationObserver(measure);

    content.observe(right, { characterData: true, childList: true, subtree: true });

    return () => {
      observer.disconnect();
      content.disconnect();
      right.style.removeProperty('--toolbar-machine-name');
    };
  }, [enabled]);

  return { bar, level, machines };
}
