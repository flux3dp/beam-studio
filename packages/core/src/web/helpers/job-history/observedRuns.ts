/**
 * Which runs this tab is following, apart from the observer itself so that reading history (and the
 * recovery of runs nobody follows) does not load machine discovery.
 */
const observedRunIds = new Set<string>();

export const markObserved = (id: string, isObserved: boolean): void => {
  if (isObserved) observedRunIds.add(id);
  else observedRunIds.delete(id);
};

export const isObservedHere = (id: string): boolean => observedRunIds.has(id);
