import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

interface ITimeEstimationButtonContext {
  estimatedTime: null | number;
  /**
   * Counter increased every time the estimate is invalidated (set to null by an edit or a file switch);
   * a calculation compares it before and after so a result for an earlier design is dropped
   */
  getGeneration: () => number;
  setEstimatedTime: (estimatedTime: null | number) => void;
}

export const TimeEstimationButtonContext = React.createContext<ITimeEstimationButtonContext>({
  estimatedTime: null,
  getGeneration: () => 0,
  setEstimatedTime: () => {},
});

const timeEstimationButtonEventEmitter = eventEmitterFactory.createEventEmitter('time-estimation-button');

interface TimeEstimationButtonContextProviderProps {
  children: React.ReactNode;
}

export const TimeEstimationButtonContextProvider = ({
  children,
}: TimeEstimationButtonContextProviderProps): React.JSX.Element => {
  const [estimatedTime, setEstimatedTime] = useState<null | number>(null);
  const generationRef = useRef(0);
  const getGeneration = useCallback(() => generationRef.current, []);

  const handleSetEstimatedTime = useCallback((newTime: null | number) => {
    if (newTime === null) generationRef.current += 1;

    setEstimatedTime((prev) => (newTime !== prev ? newTime : prev));
  }, []);

  useEffect(() => {
    timeEstimationButtonEventEmitter.on('SET_ESTIMATED_TIME', handleSetEstimatedTime);

    return () => {
      timeEstimationButtonEventEmitter.removeListener('SET_ESTIMATED_TIME', handleSetEstimatedTime);
    };
  }, [handleSetEstimatedTime]);

  const value = useMemo(
    () => ({ estimatedTime, getGeneration, setEstimatedTime: handleSetEstimatedTime }),
    [estimatedTime, getGeneration, handleSetEstimatedTime],
  );

  return <TimeEstimationButtonContext value={value}>{children}</TimeEstimationButtonContext>;
};
