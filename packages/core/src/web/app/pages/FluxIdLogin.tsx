import React, { useEffect } from 'react';

import dialog from '@core/app/actions/dialog-caller';
import { getHomePage, hashMap } from '@core/helpers/hashHelper';
import storage from '@core/implementations/storage';

import TopBarPlaceHolder from './InitializeMachine/Components/TopBarPlaceHolder';

// Empty page to show login dialog
function FluxIdLogin(): React.JSX.Element {
  useEffect(() => {
    // Effects run child-first: on a cold load of this route the dialog provider has not subscribed yet,
    // so showing the dialog right away would be lost and leave a blank page. Wait for the mount to finish.
    const timer = setTimeout(() => {
      dialog.clearAllDialogComponents();

      const isReady = storage.get('printer-is-ready');

      dialog.showLoginDialog(() => {
        // Replace this entry so the browser's Back from the next page does not reopen the dialog
        window.location.replace(isReady ? getHomePage() : hashMap.machineSetup);
      }, !isReady);
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  return <TopBarPlaceHolder />;
}

export default FluxIdLogin;
