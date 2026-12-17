import React, { useLayoutEffect, useRef } from 'react';

import { createPortal } from 'react-dom';

import { getCanvasViewport } from '@core/app/svgedit/workarea';

import styles from './OutputReview.module.scss';

/** Pan only the drawing surface. A short-lived HTML marker also works on locked objects. */
const Marker = ({ request }: { request: { target: Element } }) => {
  const { target } = request;
  const container = document.getElementById('workarea-container');
  const marker = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const area = document.getElementById('workarea');
    const box = marker.current;

    if (!area || !container || !box) return undefined;

    const viewport = getCanvasViewport(container);
    const rect = target.getBoundingClientRect();

    area.scrollLeft += rect.left + rect.width / 2 - (viewport.left + viewport.right) / 2;
    area.scrollTop += rect.top + rect.height / 2 - (viewport.top + viewport.bottom) / 2;

    const position = () => {
      const bounds = container.getBoundingClientRect();
      const { bottom, left, right, top } = target.getBoundingClientRect();
      const view = getCanvasViewport(container);
      // The scroll range can end before the artwork. Leave an indicator on the nearest edge.
      const x = Math.max(view.left + 4, Math.min(left - 4, view.right - 16));
      const y = Math.max(view.top + 4, Math.min(top - 4, view.bottom - 16));

      Object.assign(box.style, {
        height: `${Math.max(12, Math.min(view.bottom - 4, bottom + 4) - y)}px`,
        left: `${x - bounds.left}px`,
        top: `${y - bounds.top}px`,
        width: `${Math.max(12, Math.min(view.right - 4, right + 4) - x)}px`,
      });
    };

    position();
    area.addEventListener('scroll', position);
    window.addEventListener('resize', position);

    return () => {
      area.removeEventListener('scroll', position);
      window.removeEventListener('resize', position);
    };
  }, [container, request, target]);

  return container
    ? createPortal(
        <div aria-hidden className={styles.marker} data-testid="output-review-marker" ref={marker} />,
        container,
      )
    : null;
};

export default Marker;
