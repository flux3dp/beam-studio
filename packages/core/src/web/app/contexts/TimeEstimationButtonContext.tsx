import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import type { LayerTime } from '@core/helpers/fcode/layerTimes';

interface Estimate {
  estimatedTime: null | number;
  layerTimes?: LayerTime[];
}

interface ITimeEstimationButtonContext extends Estimate {
  /**
   * Counter increased every time the estimate is invalidated (set to null by an edit or a file switch);
   * a calculation compares it before and after so a result for an earlier design is dropped
   */
  getGeneration: () => number;
  setEstimatedTime: (estimatedTime: null | number, layerTimes?: LayerTime[]) => void;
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
  const [estimate, setEstimate] = useState<Estimate>({ estimatedTime: null });
  const generationRef = useRef(0);
  const getGeneration = useCallback(() => generationRef.current, []);

  const handleSetEstimatedTime = useCallback((newTime: null | number, layerTimes?: LayerTime[]) => {
    if (newTime === null) generationRef.current += 1;

    setEstimate((prev) =>
      prev.estimatedTime === newTime && prev.layerTimes === layerTimes ? prev : { estimatedTime: newTime, layerTimes },
    );
  }, []);

  // an estimate belongs to one canvas: showing another one clears it, and a result still on its way
  // is dropped (the generation moves on)
  useEffect(
    () =>
      useCanvasesStore.subscribe(
        (state) => state.activeCanvasId,
        () => handleSetEstimatedTime(null),
      ),
    [handleSetEstimatedTime],
  );

  useEffect(() => {
    timeEstimationButtonEventEmitter.on('SET_ESTIMATED_TIME', handleSetEstimatedTime);

    return () => {
      timeEstimationButtonEventEmitter.removeListener('SET_ESTIMATED_TIME', handleSetEstimatedTime);
    };
  }, [handleSetEstimatedTime]);

  const value = useMemo(
    () => ({ ...estimate, getGeneration, setEstimatedTime: handleSetEstimatedTime }),
    [estimate, getGeneration, handleSetEstimatedTime],
  );

  return <TimeEstimationButtonContext value={value}>{children}</TimeEstimationButtonContext>;
};
