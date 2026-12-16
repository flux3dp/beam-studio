import type React from 'react';

import { isMac } from '@core/helpers/system-helper';

import { useImageEditPanelStore } from '../../store';

// The global shortcut dispatcher skips all inputs, including these radios.
export const handleModeKey = (event: React.KeyboardEvent, onClose: () => void) => {
  const mac = isMac();

  if (event.altKey || event.nativeEvent.isComposing || (mac ? event.ctrlKey : event.metaKey)) return;

  const key = event.key.toLowerCase();
  const modified = mac ? event.metaKey : event.ctrlKey;
  const { redo, undo } = useImageEditPanelStore.getState();

  if (!modified && !event.shiftKey && key === 'escape') onClose();
  else if (modified && key === 'z') (event.shiftKey ? redo : undo)();
  else if (!mac && modified && !event.shiftKey && key === 'y') redo();
  else return;

  event.preventDefault();
  event.stopPropagation();
};
