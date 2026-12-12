import { createContext } from 'react';

/** Register before closing. A reopened or unmounted drawer cancels the handoff. */
export const DrawerExit = createContext<(() => Promise<boolean>) | null>(null);
