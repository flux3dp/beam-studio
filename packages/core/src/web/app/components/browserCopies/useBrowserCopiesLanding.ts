import { useEffect, useRef } from 'react';

import { ensureBrowserCopiesLoaded } from '@core/helpers/browserCopies/service';
import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import isWeb from '@core/helpers/is-web';

/**
 * Web Welcome: Recent Files is the landing tab when there is a draft or copies are kept. The lists
 * arrive after the first render, so `onSelect` runs once they do (and only once per visit).
 */
const useBrowserCopiesLanding = (onSelect: () => void): void => {
  const isWebApp = isWeb();
  const hasLanded = useRef(false);
  const shouldLand = useBrowserCopiesStore(
    ({ drafts, retention, status }) => status === 'ready' && (drafts.length > 0 || retention === 'keep'),
  );

  useEffect(() => {
    if (isWebApp) void ensureBrowserCopiesLoaded();
  }, [isWebApp]);

  useEffect(() => {
    if (!isWebApp || !shouldLand || hasLanded.current) return;

    hasLanded.current = true;
    onSelect();
    // onSelect is a fresh closure on every render; landing happens once
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [isWebApp, shouldLand]);
};

export default useBrowserCopiesLanding;
