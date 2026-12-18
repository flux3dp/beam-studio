import React, { useLayoutEffect, useState } from 'react';

import { WarningFilled } from '@ant-design/icons';

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import useI18n from '@core/helpers/useI18n';

import { artworkCandidates, measurePlacement } from './measure';
import styles from './styles.module.scss';

type Guide = NonNullable<ReturnType<typeof measurePlacement>> & { viewport: DOMRect };

const TextPlacementGuide = () => {
  const t = useI18n().beambox.right_panel.object_panel.option_panel;
  const previewing = useCameraPreviewStore((state) => state.isPreviewMode || state.isStarting);
  const mode = useCanvasStore((state) => state.mouseMode);
  const selected = useSelectedElementStore((state) => (state.nodeType === 'text' ? state.selectedElement : null));
  const placing = !previewing && mode === 'text';
  const text =
    !previewing && ['resize', 'rotate', 'select', 'shear', 'textedit'].includes(mode)
      ? (selected as null | SVGTextElement)
      : null;
  const [guide, setGuide] = useState<Guide | null>(null);

  useLayoutEffect(() => {
    setGuide(null);

    if (!placing && !text) return;

    const area = document.getElementById('workarea');
    const content = area?.querySelector<SVGSVGElement>('#svgcontent');
    const bed = area?.querySelector('#canvasBackgroundRect');

    if (!area || !content || !bed) return;

    const candidates = artworkCandidates(content);
    let pointer: null | { x: number; y: number } = null;
    let pinned: null | SVGGraphicsElement = null;
    let pending = 0;
    const update = () => {
      pending = 0;

      const next = measurePlacement(content, bed, text, pointer, candidates, pinned);

      // Keep the original reference as lettering moves across its edge.
      if (text) pinned = next?.artwork ?? null;

      setGuide(next && { ...next, viewport: area.getBoundingClientRect() });
    };
    const schedule = () => {
      if (!pending) pending = requestAnimationFrame(update);
    };
    const move = (event: PointerEvent) => {
      pointer = event.type === 'pointerleave' ? null : { x: event.clientX, y: event.clientY };
      schedule();
    };

    // Canvas input, panel input, undo and transform handles all update the same SVG.
    const observer = new MutationObserver(schedule);
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);

    // Opening a document can replace #svgcontent itself.
    if (content.parentElement) observer.observe(content.parentElement, { childList: true });

    observer.observe(content, { attributes: true, childList: true });
    for (const candidate of candidates) {
      observer.observe(candidate, { attributes: true });

      if (candidate.parentElement) observer.observe(candidate.parentElement, { attributes: true, childList: true });
    }

    observer.observe(bed, { attributes: true });
    resize?.observe(area);

    if (text) {
      observer.observe(text, { attributes: true, characterData: true, childList: true, subtree: true });

      if (text.parentElement) observer.observe(text.parentElement, { attributes: true, childList: true });

      resize?.observe(text);
      update();
    } else {
      area.addEventListener('pointermove', move);
      area.addEventListener('pointerleave', move);
    }

    area.addEventListener('scroll', schedule);

    return () => {
      cancelAnimationFrame(pending);
      observer.disconnect();
      resize?.disconnect();
      area.removeEventListener('scroll', schedule);
      area.removeEventListener('pointermove', move);
      area.removeEventListener('pointerleave', move);
    };
  }, [placing, text]);

  if (!guide) return null;

  const { bounds, caret, end, frame, outsideBed, overflow, start, viewport } = guide;
  const anchor = frame ?? bounds;
  const label = outsideBed ? t.text_guide_workarea : overflow ? t.text_guide_overflow : t.text_guide_artwork;
  const below = Math.max(frame?.bottom ?? 0, bounds?.bottom ?? 0) - viewport.top + 12;
  const above = Math.min(frame?.top ?? Infinity, bounds?.top ?? Infinity) - viewport.top - 60;
  const top = below > viewport.height - 100 && above >= 24 ? above : below;

  return (
    <div className={styles.guide} data-overflow={overflow || undefined} data-text-placement-guide="">
      <svg
        aria-hidden
        height="100%"
        viewBox={`${viewport.x} ${viewport.y} ${viewport.width} ${viewport.height}`}
        width="100%"
      >
        {frame && <rect className={styles.frame} height={frame.height} width={frame.width} x={frame.x} y={frame.y} />}
        {bounds && <rect height={bounds.height} width={bounds.width} x={bounds.x} y={bounds.y} />}
        {caret && <line strokeWidth={2} x1={start.x} x2={caret.x} y1={start.y} y2={caret.y} />}
        <line strokeWidth={1.5} x1={start.x} x2={end.x} y1={start.y} y2={end.y} />
      </svg>
      {anchor && (frame || overflow) && (
        <div
          className={styles.label}
          role="status"
          style={{
            left: Math.max(24, Math.min(anchor.left - viewport.left, viewport.width - 280)),
            top: Math.max(24, Math.min(top, viewport.height - 100)),
          }}
        >
          {overflow && <WarningFilled aria-hidden />}
          {label}
        </div>
      )}
    </div>
  );
};

export default TextPlacementGuide;
