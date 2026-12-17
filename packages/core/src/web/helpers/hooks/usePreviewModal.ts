import { useCallback, useRef, useState } from 'react';

import type { BatchCommand } from '@core/app/svgedit/history/history';
import { InsertElementCommand } from '@core/app/svgedit/history/history';
import selectionManager from '@core/app/svgedit/selection';

// In-memory storage for preview state per modal (persists across open/close, resets on page reload)
const previewStateStore: Record<string, boolean> = {};

/** Selection mode after committing preview */
type SelectionMode = 'all' | 'inserted' | 'none';

interface UsePreviewModalOptions {
  /** Function that generates the preview and returns a batch command */
  generatePreview: () => Promise<BatchCommand | null>;
  /** Unique key to persist preview state across modal open/close (e.g., 'array', 'offset') */
  key: string;
  /**
   * Selection mode after committing:
   * - 'all': Select original elements + newly inserted elements (for ArrayModal)
   * - 'inserted': Select only newly inserted elements (for OffsetModal)
   * - 'none': Don't change selection
   * @default 'none'
   */
  selectionMode?: SelectionMode;
}

interface UsePreviewModalReturn {
  /** The current batch command for the preview */
  batchCmd: React.MutableRefObject<BatchCommand | null>;
  /** Cancel the preview: unapply changes and restores original selection */
  cancelPreview: () => void;
  /** Commit the preview to history (generates if preview disabled, commits existing otherwise) */
  commitPreview: () => Promise<BatchCommand | null>;
  /** Trigger a preview generation */
  handlePreview: () => Promise<void>;
  /** Whether preview is currently enabled */
  previewEnabled: boolean;
  /** Set the preview enabled state */
  setPreviewEnabled: (enabled: boolean) => void;
}

/**
 * Custom hook that encapsulates preview modal logic including:
 * - Preview generation with queue management
 * - Focus preservation across async operations
 * - Undo/redo command management
 * - Independent preview enabled state per modal key (persists across open/close, resets on page reload)
 */
const usePreviewModal = ({
  generatePreview,
  key,
  selectionMode = 'none',
}: UsePreviewModalOptions): UsePreviewModalReturn => {
  const batchCmd = useRef<BatchCommand | null>(null);
  // Unwrapping a temporary group changes the selection. Only do that on open, otherwise
  // a rerender after confirmation takes the newly selected array apart again.
  const [initialSelection] = useState(() => [...selectionManager.getSelectedElements(true)]);
  const processing = useRef(false);
  const creating = useRef(false);
  const cancelled = useRef(false);
  const previewRevision = useRef(0);
  const queueNext = useRef(false);
  const focusedInputRef = useRef<HTMLElement | null>(null);
  // A queued preview re-runs from the closure that was generating, so read the latest generator from a ref
  const generatePreviewRef = useRef(generatePreview);

  generatePreviewRef.current = generatePreview;

  // Get initial value from store, default to true if not set
  const [previewEnabled, setPreviewEnabledState] = useState(() => previewStateStore[key] ?? true);

  // Sync state changes to the store
  const setPreviewEnabled = useCallback(
    (enabled: boolean) => {
      if (!enabled) {
        previewRevision.current++;
        queueNext.current = false;
      }

      previewStateStore[key] = enabled;
      setPreviewEnabledState(enabled);
    },
    [key],
  );

  const restoreSelection = useCallback(() => {
    if (initialSelection.length > 0) {
      selectionManager.selectOnly(initialSelection, true);
    }
  }, [initialSelection]);

  const handlePreview = useCallback(async () => {
    if (cancelled.current || creating.current) return;

    // If preview is disabled, just unapply any existing preview
    if (!previewEnabled) {
      if (batchCmd.current) {
        batchCmd.current.unapply();
        batchCmd.current = null;
      }

      return;
    }

    // Capture focused element before any processing
    // Only update if we have a valid input (not BODY or other non-input elements)
    const currentActive = document.activeElement as HTMLElement | null;

    if (currentActive?.tagName === 'INPUT' && currentActive.closest('.ant-input-number')) {
      focusedInputRef.current = currentActive;
    } else if (currentActive?.closest('.ant-modal')) {
      // Focus moved to another control in the dialog (a select, the preview checkbox): don't pull it back
      focusedInputRef.current = null;
    }

    // If already generating, mark that we need another preview after current one finishes
    if (processing.current) {
      queueNext.current = true;

      return;
    }

    processing.current = true;

    const revision = previewRevision.current;

    try {
      batchCmd.current?.unapply();
      batchCmd.current = null;
      restoreSelection();

      const command = await generatePreviewRef.current();

      // A slow paste can complete after Cancel or after Preview was turned off.
      if (cancelled.current || revision !== previewRevision.current) command?.unapply();
      else batchCmd.current = command;
    } catch (error) {
      console.error('Failed to generate preview', error);
    } finally {
      processing.current = false;
    }

    if (cancelled.current) return;

    restoreSelection();

    // Process queued update if one occurred during generation
    if (queueNext.current) {
      queueNext.current = false;
      handlePreview();

      return; // Don't restore focus yet - let the queued call handle it
    }

    // Restore focus after React re-renders have settled (double RAF pattern)
    if (revision !== previewRevision.current) return;

    const elementToFocus = focusedInputRef.current;

    if (elementToFocus && document.body.contains(elementToFocus)) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (
            !cancelled.current &&
            document.activeElement === document.body &&
            document.body.contains(elementToFocus)
          ) {
            elementToFocus.focus();
          }
        });
      });
    }
  }, [previewEnabled, restoreSelection]);

  const cancelPreview = useCallback(() => {
    cancelled.current = true;
    queueNext.current = false;

    if (batchCmd.current) {
      batchCmd.current.unapply();
      batchCmd.current = null;
    }

    if (initialSelection.length > 0) {
      selectionManager.multiSelect(initialSelection);
    }
  }, [initialSelection]);

  /**
   * Commit the preview to history. If preview is disabled, generates the result first.
   * Returns the batch command if it should be added to history, null otherwise.
   * Selects elements based on the configured selectionMode.
   */
  const commitPreview = useCallback(async (): Promise<BatchCommand | null> => {
    // Wait for any in-progress preview to complete to avoid duplicate elements
    while (processing.current || queueNext.current) {
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    }

    if (cancelled.current || creating.current) return null;

    let cmd: BatchCommand | null;

    if (previewEnabled && batchCmd.current) {
      // Use the existing preview command
      cmd = batchCmd.current;
      batchCmd.current = null; // Clear ref since it's being committed
    } else {
      // Preview may be toggled while a slow clipboard write is in progress.
      // Do not leave a second, untracked copy behind after confirmation.
      creating.current = true;
      try {
        cmd = await generatePreview();
      } finally {
        creating.current = false;
      }
    }

    if (cancelled.current) {
      cmd?.unapply();

      return null;
    }

    // Select elements based on selectionMode
    if (cmd && selectionMode !== 'none') {
      // A copied vector can insert both its artwork and its definitions in the same batch.
      // Selecting a definition would move it out of <defs> into the temporary group.
      const insertedElements = cmd
        .elements((c) => c.type() === InsertElementCommand.type())
        .filter((element): element is SVGElement => element instanceof SVGElement && !element.closest('defs'));
      const elementsToSelect = selectionMode === 'all' ? [...initialSelection, ...insertedElements] : insertedElements;

      if (elementsToSelect.length > 0) {
        selectionManager.multiSelect(elementsToSelect);
      }
    }

    return cmd;
  }, [previewEnabled, generatePreview, selectionMode, initialSelection]);

  return {
    batchCmd,
    cancelPreview,
    commitPreview,
    handlePreview,
    previewEnabled,
    setPreviewEnabled,
  };
};

export default usePreviewModal;
