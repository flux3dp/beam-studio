import type { ReactNode } from 'react';
import React, { useLayoutEffect, useRef, useState } from 'react';

import { Tooltip } from 'antd';
import type { TooltipRef } from 'antd/es/tooltip';

import type { getPanelHintGeometry, onDockLayoutChange } from '@core/app/widgets/dockable/utils';

export interface DockHintGeometry {
  measure: () => ReturnType<typeof getPanelHintGeometry>;
  subscribe: typeof onDockLayoutChange;
}

interface HintTooltipProps {
  children: ReactNode;
  /** Class of the wrapping element, which receives hover and keyboard focus from the control inside. */
  className?: string;
  dockGeometry?: DockHintGeometry;
  /** Use a `span` wrapper, for controls laid out inline or in a grid cell. */
  inline?: boolean;
  /** Place tool and action hints just outside the Objects panel. */
  panelEdge?: boolean;
  /** Mount extra content only while visible, including when the tooltip portal stays mounted. */
  preview?: ReactNode;
  title?: ReactNode;
}

/**
 * A tooltip that opens on hover and on keyboard focus of the control inside, and closes on Escape.
 *
 * The wrapper is not focusable itself: a disabled control inside stays out of the tab order but
 * still shows its tooltip on hover.
 */
const HintTooltip = ({
  children,
  className,
  dockGeometry,
  inline = false,
  panelEdge,
  preview,
  title,
}: HintTooltipProps): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  const Wrapper = inline ? 'span' : 'div';
  const hasPreview = Boolean(preview);

  useLayoutEffect(() => {
    if (!open || !hasPreview) return;

    // Hover does not move keyboard focus. Escape still belongs to this preview,
    // before the canvas shortcut has a chance to clear the selection.
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;

      event.stopPropagation();
      setOpen(false);
    };

    window.addEventListener('keydown', dismiss, true);

    return () => window.removeEventListener('keydown', dismiss, true);
  }, [hasPreview, open]);

  const tooltip = useRef<TooltipRef>(null);
  const [anchor, setAnchor] = useState<{ offset: [number, number]; side: 'left' | 'right' | 'top' }>();

  useLayoutEffect(() => {
    const button = tooltip.current?.nativeElement;
    const panel = button?.closest('.dv-groupview') ?? button?.closest('#object-panel');

    if (!open || !panelEdge || !panel || !button) return;

    const measure = () => {
      const geometry = dockGeometry?.measure();
      const bounds = geometry?.bounds ?? panel.getBoundingClientRect();
      const trigger = button.getBoundingClientRect();
      const canvas =
        geometry?.canvas ?? document.getElementById('workarea')?.closest('.dv-groupview')?.getBoundingClientRect();
      const canvasCenter = canvas ? (canvas.left + canvas.right) / 2 : window.innerWidth / 2;
      const drawer = document
        .querySelector('#drawer-container .ant-drawer-open .ant-drawer-content-wrapper')
        ?.getBoundingClientRect();
      const toLeft = geometry?.toLeft ?? (bounds.left + bounds.right) / 2 >= canvasCenter;
      const room = toLeft
        ? bounds.left - Math.max(canvas?.left ?? 0, drawer?.right ?? 0)
        : (canvas?.right ?? window.innerWidth) - Math.max(bounds.right, drawer?.right ?? 0);
      const overlapsDrawer = drawer && !toLeft && drawer.left < bounds.right + 8 && drawer.right > bounds.right;
      const popupId = button.getAttribute('aria-describedby');
      const hintWidth = popupId ? document.getElementById(popupId)?.getBoundingClientRect().width : undefined;

      if (
        (geometry ? geometry.location !== 'grid' : panel.closest('.dv-resize-container')) ||
        (drawer && (overlapsDrawer || room < (hintWidth ?? 250) + 8))
      ) {
        setAnchor({ offset: [0, -8], side: 'top' });
      } else {
        setAnchor({
          offset: [toLeft ? bounds.left - trigger.left - 8 : bounds.right - trigger.right + 8, 0],
          side: toLeft ? 'left' : 'right',
        });
      }
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);

    const subscription = dockGeometry?.subscribe(measure);

    observer?.observe(panel);
    observer?.observe(button);
    window.addEventListener('resize', measure);
    measure();

    return () => {
      subscription?.dispose();
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [dockGeometry, open, panelEdge]);

  return (
    <Tooltip
      ref={tooltip}
      {...(panelEdge &&
        anchor && { align: { offset: anchor.offset }, arrow: anchor.side === 'top', placement: anchor.side })}
      fresh={hasPreview}
      onOpenChange={setOpen}
      open={Boolean(title) && open}
      title={
        open && hasPreview ? (
          <>
            {title}
            {preview}
          </>
        ) : (
          title
        )
      }
      trigger={['hover', 'focus']}
    >
      <Wrapper
        className={className}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        {children}
      </Wrapper>
    </Tooltip>
  );
};

export default HintTooltip;
