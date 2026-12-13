import { v4 } from 'uuid';

import type { ClipboardCore, ClipboardData } from '@core/interfaces/Clipboard';

import { Clipboard } from './Clipboard';

export class MemoryClipboard extends Clipboard implements ClipboardCore {
  private clipboardData: Element[] = [];
  private id: string = '';

  protected writeDataToClipboard = async (elems: Element[]): Promise<string> => {
    try {
      // flush the clipboard to avoid svg-editor.ts 'paste' event keeping reading the system clipboard data
      await navigator.clipboard.writeText(
        `Beam Studio Elements: ${[...elems].map((elem) => elem.outerHTML).join('\n')}`,
      );
    } catch (err) {
      console.error('Failed to write to clipboard:', err);
    }

    this.id = v4();
    this.clipboardData = elems;

    return this.id;
  };

  getRawData = async (): Promise<ClipboardData | null> => {
    if (this.pendingWrite) await this.pendingWrite;

    // only provide id and source for paste check
    return this.clipboardData.length ? ({ id: this.id, source: 'web' } as ClipboardData) : null;
  };

  // Memory reads only carry an id. Never substitute a more recent copy for an earlier request.
  getData = async (snapshot?: ClipboardData): Promise<Element[]> => {
    if (this.pendingWrite) await this.pendingWrite;

    return snapshot && snapshot.id !== this.id ? [] : this.clipboardData;
  };

  hasData = async (): Promise<boolean> => this.clipboardData.length > 0;
}
