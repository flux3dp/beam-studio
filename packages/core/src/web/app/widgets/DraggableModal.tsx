import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { ModalProps } from 'antd';
import { Modal } from 'antd';
import classNames from 'classnames';
import Draggable from 'react-draggable';
import type { ControlPosition, DraggableData, DraggableEvent } from 'react-draggable';
import { match } from 'ts-pattern';

import layoutConstants from '@core/app/constants/layout-constants';
import { useIsMobile } from '@core/app/stores/screenStore';

import styles from './DraggableModal.module.scss';

interface Props extends Omit<ModalProps, 'centered'> {
  centered?: boolean;
  defaultPosition?: ControlPosition;
  disableMobileDrag?: boolean;
  /** For centered dialogs that can grow into the top-bar area on small screens. */
  recenterOnResize?: boolean;
  scrollableContent?: boolean;
  width?: number | string;
  xRef?: 'center' | 'left' | 'right';
  yRef?: 'bottom' | 'center' | 'top';
}

const DraggableModal = (props: Props): React.JSX.Element => {
  const {
    children,
    defaultPosition = { x: 0, y: 0 },
    disableMobileDrag,
    modalRender = (modal) => modal,
    recenterOnResize,
    scrollableContent,
    title,
    width = 520,
    xRef = 'center',
    yRef = 'center',
    ...restProps
  } = props;
  const isMobile = useIsMobile();
  const [bounds, setBounds] = useState({ bottom: 0, left: 0, right: 0, top: 0 });
  const [draggableHeight, setDraggableHeight] = useState(0);
  const [draggableWidth, setDraggableWidth] = useState(0);
  const draggableRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<null | { height: number; width: number }>(null);
  const [position, setPosition] = useState<ControlPosition>(defaultPosition);
  const isDragDisabled = Boolean(disableMobileDrag && isMobile);

  // Measure on every size change, not on re-render: content that loads later (e.g. the Monitor
  // task image) resizes the modal without re-rendering it, leaving the centering offset stale.
  const setDraggableNode = useCallback((node: HTMLDivElement | null) => {
    draggableRef.current = node;

    if (!node) return undefined;

    const measure = () => {
      setDraggableHeight(node.clientHeight);
      setDraggableWidth(node.clientWidth);
    };

    measure();

    if (typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(measure);

    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  const setBoundsAccordingToPosition = useCallback(
    (data: ControlPosition) => {
      const { clientHeight, clientWidth } = window.document.documentElement;
      const targetRect = draggableRef.current?.getBoundingClientRect();

      if (!targetRect) return;

      setBounds({
        bottom: clientHeight - (targetRect.bottom - data.y),
        left: -targetRect.left + data.x,
        right: clientWidth - (targetRect.right - data.x),
        top: -targetRect.top + data.y + (recenterOnResize ? 0 : layoutConstants.topBarHeight),
      });
    },
    [recenterOnResize],
  );

  useEffect(() => {
    const handleResize = () => {
      setViewport({ height: window.innerHeight, width: window.innerWidth });

      if (recenterOnResize) setPosition({ x: 0, y: 0 });
    };

    window.addEventListener('resize', handleResize);

    return () => window.removeEventListener('resize', handleResize);
  }, [recenterOnResize]);

  const onStart = (_event: DraggableEvent, uiData: DraggableData) => {
    setBoundsAccordingToPosition(uiData);
  };

  const onStop = (_event: DraggableEvent, uiData: DraggableData) => {
    setPosition({ x: uiData.x, y: uiData.y });
  };

  const positionOffset = useMemo(() => {
    const width = viewport?.width ?? window.innerWidth;
    const height = viewport?.height ?? window.innerHeight;
    const x = match(xRef)
      .with('left', () => {
        return -width / 2;
      })
      .with('right', () => {
        return -draggableWidth + width / 2;
      })
      .otherwise(() => {
        return -draggableWidth / 2;
      });
    const y = match(yRef)
      .with('top', () => {
        return layoutConstants.topBarHeight - height / 2;
      })
      .with('bottom', () => {
        return -draggableHeight + height / 2;
      })
      .otherwise(() => {
        return -draggableHeight / 2;
      });

    return { x, y };
  }, [xRef, yRef, draggableWidth, draggableHeight, viewport]);

  // Clamp after the responsive anchor and modal size have both changed.
  // React Draggable's bounds only affect the next pointer movement.
  useLayoutEffect(() => {
    if (recenterOnResize || !viewport || !draggableHeight || !draggableWidth) return;

    const left = -viewport.width / 2 - Number(positionOffset.x);
    const top = -viewport.height / 2 - Number(positionOffset.y);

    setPosition((old) => {
      const x = Math.max(left, Math.min(old.x, left + viewport.width - draggableWidth));
      const y = Math.max(top + layoutConstants.topBarHeight, Math.min(old.y, top + viewport.height - draggableHeight));

      return old.x === x && old.y === y ? old : { x, y };
    });
  }, [viewport, draggableWidth, draggableHeight, positionOffset, recenterOnResize]);

  return (
    <Modal
      centered
      modalRender={(modal) => (
        <Draggable
          bounds={bounds}
          disabled={isDragDisabled}
          handle="[data-draggable-modal-handle]"
          nodeRef={draggableRef as React.RefObject<HTMLDivElement>}
          onStart={onStart}
          onStop={onStop}
          position={position}
          positionOffset={positionOffset}
        >
          <div
            className={classNames(styles.container, {
              [styles.mobileScrollable]: isDragDisabled,
              [styles.scrollable]: scrollableContent,
            })}
            ref={setDraggableNode}
            style={{ minWidth: `min(${typeof width === 'string' ? width : `${width}px`}, calc(100vw - 32px))` }}
          >
            {modalRender(modal)}
          </div>
        </Draggable>
      )}
      title={
        <div
          className={classNames(styles.dragHandle, { [styles.disabled]: isDragDisabled })}
          data-draggable-modal-handle
        >
          {title}
        </div>
      }
      width={0}
      {...restProps}
    >
      {children}
    </Modal>
  );
};

export default DraggableModal;
