import { useDocumentStore } from '@core/app/stores/documentStore';
import { getWorkareaBoundary } from '@core/app/svgedit/workarea';

/**
 * Size of the current work area in scene units (10 per mm), including rotary, pass-through or
 * auto-feeder extensions. Follows document setting changes, so a check against it revalidates.
 */
const useWorkareaSize = (): { height: number; width: number } => {
  const documentState = useDocumentStore();
  const { maxX, maxY, minX, minY } = getWorkareaBoundary(documentState.workarea, documentState);

  return { height: maxY - minY, width: maxX - minX };
};

export default useWorkareaSize;
