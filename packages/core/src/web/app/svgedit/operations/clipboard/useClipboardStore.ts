import { create } from 'zustand';

import { subscribeDocumentSignals } from '@core/helpers/browserCopies/signals';
import type { ICommand } from '@core/interfaces/IHistory';

import { BaseHistoryCommand } from '../../history/history';

import type { LayerCopy } from './layers/capture';

type State = {
  counter: number;
  signature: null | string;
};

type Action = {
  /** Only an explicit, successful Copy can be used by Paste with Layers. */
  layerCopy?: LayerCopy;
  reset: (initialSignature?: null | string) => void;
  set: <K extends keyof State>(key: K, value: State[K]) => void;
  updateSignature: (newSignature: string) => void;
  /** A paste may wait for the write already in flight, but never follow a later request. */
  writeRequest: number;
  /** Changes after clipboard writes complete or the active clipboard backend changes. */
  writeVersion: number;
};

export const useClipboardStore = create<Action & State>((set, get) => ({
  counter: 0,
  reset: (initialSignature = null) => set({ counter: 0, layerCopy: undefined, signature: initialSignature }),
  set: (key, value) => set({ [key]: value }),
  signature: null,
  updateSignature: (newSignature) => {
    const { counter, signature } = get();

    set({ counter: newSignature === signature ? counter + 1 : 0, signature: newSignature });
  },
  writeRequest: 0,
  writeVersion: 0,
}));

subscribeDocumentSignals(({ type }) => {
  if (type === 'replaced') useClipboardStore.setState({ layerCopy: undefined });
});

export class updateSignatureClipboardCommand extends BaseHistoryCommand implements ICommand {
  private readonly writeVersion = useClipboardStore.getState().writeVersion;

  type = () => 'updateSignatureClipboardCommand';
  elements = () => [];
  oldState: State = { counter: 0, signature: null };

  constructor(private newSignature: string = '') {
    super();
    this.oldState = {
      counter: useClipboardStore.getState().counter,
      signature: useClipboardStore.getState().signature,
    };
  }

  doApply = (): void => {
    if (this.writeVersion !== useClipboardStore.getState().writeVersion) return;

    useClipboardStore.getState().updateSignature(this.newSignature);
  };

  doUnapply = (): void => {
    // Undoing a canvas insertion cannot restore a clipboard another Copy already replaced.
    if (this.writeVersion === useClipboardStore.getState().writeVersion) useClipboardStore.setState(this.oldState);
  };
}
