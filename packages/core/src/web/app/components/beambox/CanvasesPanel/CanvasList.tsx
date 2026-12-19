import type { DragEvent, KeyboardEvent, ReactNode } from 'react';
import React, { useEffect, useRef, useState } from 'react';

import classNames from 'classnames';
import { match } from 'ts-pattern';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { moveCanvas } from '@core/app/svgedit/canvases/canvasManager';
import { useIsSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import workareaManager from '@core/app/svgedit/workarea';
import useWorkarea from '@core/helpers/hooks/useWorkarea';

import styles from './CanvasesPanel.module.scss';
import CanvasRow from './CanvasRow';
import { startCanvasThumbnails } from './thumbnails/thumbnailService';
import useCanvasMenuItems from './useCanvasMenuItems';
import { renameCanvasWithFeedback, switchCanvasWithFeedback } from './utils';

/** The bed fills at most 48 × 48 px of the 56 px tile, keeping its proportions */
const BED_BOX = 48;

const getBedSize = (width: number, height: number): { height: number; width: number } => {
  const ratio = width > 0 && height > 0 ? width / height : 1;

  return {
    height: Math.round(BED_BOX * Math.min(1, 1 / ratio)),
    width: Math.round(BED_BOX * Math.min(1, ratio)),
  };
};

export interface CanvasListProps {
  className?: string;
  /** after a row was activated (the compact chooser closes itself) */
  onActivated?: (canvasId: string) => void;
}

/**
 * The document's canvases in pane order. Arrow keys move between rows, Home/End jump to either end,
 * Enter/Space shows the focused canvas; the list is a single Tab stop.
 */
const CanvasList = ({ className, onActivated }: CanvasListProps): ReactNode => {
  const editingSymbol = useIsSymbolEditing();
  const canvases = useCanvasesStore((state) => state.canvases);
  const activeCanvasId = useCanvasesStore((state) => state.activeCanvasId);
  const [focusedId, setFocusedId] = useState<null | string>(null);
  const [renamingId, setRenamingId] = useState<null | string>(null);
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const workarea = useWorkarea();
  const bedSize = getBedSize(workareaManager.width, workareaManager.height);
  // where a dragged row would land: the index it would take in the list
  const [drag, setDrag] = useState<null | { dropIndex: null | number; id: string }>(null);
  const getMenuItems = useCanvasMenuItems({
    onDeleted: (successorId) => requestAnimationFrame(() => focusRow(successorId)),
    onRename: setRenamingId,
  });

  useEffect(() => startCanvasThumbnails(), []);

  // the Tab stop follows the active canvas until the user moves it, and never points at a removed row
  const focusTarget = canvases.some(({ id }) => id === focusedId) ? focusedId : activeCanvasId;

  const focusRow = (canvasId: string) => {
    setFocusedId(canvasId);
    buttonRefs.current.get(canvasId)?.focus();
  };

  const activate = (canvasId: string) => {
    if (switchCanvasWithFeedback(canvasId)) onActivated?.(canvasId);
  };

  const handleRowKeyDown = (e: KeyboardEvent<HTMLButtonElement>, canvasId: string) => {
    const index = canvases.findIndex(({ id }) => id === canvasId);
    const target = match(e.key)
      .with('ArrowDown', () => canvases[Math.min(index + 1, canvases.length - 1)])
      .with('ArrowUp', () => canvases[Math.max(index - 1, 0)])
      .with('End', () => canvases.at(-1))
      .with('Home', () => canvases[0])
      .otherwise(() => undefined);

    if (e.key === 'F2') {
      e.preventDefault();
      e.stopPropagation();

      if (!editingSymbol) setRenamingId(canvasId);

      return;
    }

    // Alt + Up/Down moves the canvas itself, the keyboard's drag
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      e.stopPropagation();
      moveCanvas(canvasId, index + (e.key === 'ArrowUp' ? -1 : 1));
      requestAnimationFrame(() => buttonRefs.current.get(canvasId)?.focus());

      return;
    }

    if (!target) return;

    e.preventDefault();
    e.stopPropagation();
    focusRow(target.id);
  };

  const getDropProps = (canvasId: string, index: number) => ({
    onDragEnd: () => setDrag(null),
    onDragOver: (e: DragEvent<HTMLLIElement>) => {
      if (!drag) return;

      e.preventDefault();

      const { height, top } = e.currentTarget.getBoundingClientRect();
      const dropIndex = e.clientY < top + height / 2 ? index : index + 1;

      if (dropIndex !== drag.dropIndex) setDrag({ ...drag, dropIndex });
    },
    onDragStart: (e: DragEvent<HTMLLIElement>) => {
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';

      setDrag({ dropIndex: null, id: canvasId });
    },
    onDrop: (e: DragEvent<HTMLLIElement>) => {
      e.preventDefault();

      if (drag?.dropIndex !== null && drag?.dropIndex !== undefined) {
        const from = canvases.findIndex(({ id }) => id === drag.id);

        // the list closes up behind the row taken out
        moveCanvas(drag.id, drag.dropIndex > from ? drag.dropIndex - 1 : drag.dropIndex);
      }

      setDrag(null);
    },
  });

  const getDropEdge = (index: number): 'after' | 'before' | null => {
    if (drag?.dropIndex === index) return 'before';

    return drag?.dropIndex === index + 1 && index === canvases.length - 1 ? 'after' : null;
  };

  return (
    <ul className={classNames(styles.list, className)} data-workarea={workarea}>
      {canvases.map((canvas, index) => (
        <CanvasRow
          bedSize={bedSize}
          canvas={canvas}
          dropEdge={getDropEdge(index)}
          dropProps={getDropProps(canvas.id, index)}
          getMenuItems={getMenuItems}
          isActive={canvas.id === activeCanvasId}
          isFocusTarget={canvas.id === focusTarget}
          isRenaming={!editingSymbol && canvas.id === renamingId}
          key={canvas.id}
          onActivate={activate}
          onFocus={setFocusedId}
          onRenameCancel={() => {
            setRenamingId(null);
            buttonRefs.current.get(canvas.id)?.focus();
          }}
          onRenameCommit={(canvasId, name) => {
            const error = renameCanvasWithFeedback(canvasId, name);

            if (!error) {
              setRenamingId(null);
              buttonRefs.current.get(canvasId)?.focus();
            }

            return error;
          }}
          onRowKeyDown={handleRowKeyDown}
          ref={(button) => {
            if (button) buttonRefs.current.set(canvas.id, button);
            else buttonRefs.current.delete(canvas.id);
          }}
        />
      ))}
    </ul>
  );
};

export default CanvasList;
