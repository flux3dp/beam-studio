import { createContext, use } from 'react';

import type { IDeviceInfo } from '@core/interfaces/IDevice';

/**
 * Setup opened over the editor (Machines → Add Machine…). The pages are the ones of the full-page setup;
 * this tells them to move between steps inside the overlay, to leave through it, and to hand the verified
 * machine to it instead of storing it and leaving setup. Without it (the routed first-run flow) the pages
 * change the hash and finish setup as they always did.
 */
export interface EditorSetupFlow {
  /** Close the overlay: the editor keeps its machine */
  cancel: () => void;
  /** A model the overlay does not set up yet (Promark): close it and continue in the full-page setup */
  continueInRoutedSetup: (hash: string) => void;
  /** Go to the setup step named by its routed hash. A step taken earlier in this attempt is gone back to. */
  navigate: (hash: string) => void;
  /** Ask the user to confirm the verified machine before it becomes this tab's machine */
  review: (device: IDeviceInfo) => void;
  /** Query string of the current step, without the leading "?" */
  search: string;
  setTypedIp: (ip: string) => void;
  /** Address typed on the test step; survives going Back within one attempt */
  typedIp: string;
}

export const SetupFlowContext = createContext<EditorSetupFlow | null>(null);

/** The editor overlay the page is shown in, or null on the full-page setup */
export const useEditorSetupFlow = (): EditorSetupFlow | null => use(SetupFlowContext);

export const navigateByHash = (hash: string): void => {
  window.location.hash = hash;
};

/** Move to another setup page: the full-page setup changes the hash, the editor overlay changes its step */
export const useSetupNavigate = (): ((hash: string) => void) => use(SetupFlowContext)?.navigate ?? navigateByHash;

/** Query parameters of the setup page being shown: from the overlay's step, else from the hash */
export const getSetupQuery = (flow: EditorSetupFlow | null): URLSearchParams =>
  new URLSearchParams(flow ? flow.search : window.location.hash.split('?')[1] || '');
