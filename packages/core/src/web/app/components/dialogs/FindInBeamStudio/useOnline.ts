import { useEffect, useState } from 'react';

const isNavigatorOnline = (): boolean => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);

/**
 * False only when the browser knows it is offline; a LAN without internet may still report online,
 * in which case the destination page handles the failure.
 */
export const useOnline = (): boolean => {
  const [isOnline, setIsOnline] = useState(isNavigatorOnline);

  useEffect(() => {
    const update = () => setIsOnline(isNavigatorOnline());

    window.addEventListener('online', update);
    window.addEventListener('offline', update);

    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  return isOnline;
};
