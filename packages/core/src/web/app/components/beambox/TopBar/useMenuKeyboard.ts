import { useState } from 'react';

// The menu library uses the same hover class for pointer tracking and roving keyboard focus.
export function useMenuKeyboard() {
  const [keyboard, setKeyboard] = useState(true);
  const events = {
    onKeyDownCapture: () => setKeyboard(true),
    onPointerDownCapture: () => setKeyboard(false),
    onPointerMoveCapture: () => setKeyboard(false),
  };

  return { events, keyboard };
}
