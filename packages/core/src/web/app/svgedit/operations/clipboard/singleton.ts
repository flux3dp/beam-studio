import type { ClipboardCore } from '@core/interfaces/Clipboard';

import { MemoryClipboard } from './class/MemoryClipboard';
import { checkNativeClipboardSupport, NativeClipboard } from './class/NativeClipboard';
import { useClipboardStore } from './useClipboardStore';

// Initialize with the default clipboard implementation.
export let clipboardCore: ClipboardCore = new MemoryClipboard();

// Asynchronously check for native clipboard support and switch the implementation if supported.
checkNativeClipboardSupport().then((isNativeClipboardSupported) => {
  console.log('🚀 ~ clipboard/singleton.ts:11 ~ isNativeClipboardSupported:', isNativeClipboardSupported);

  // A Cut may already have stored its only copy in memory while the permission check was open.
  if (isNativeClipboardSupported && useClipboardStore.getState().writeRequest === 0) {
    clipboardCore = new NativeClipboard();
    useClipboardStore.setState((state) => ({
      writeRequest: state.writeRequest + 1,
      writeVersion: state.writeVersion + 1,
    }));
  }
});
