import type { IDeviceInfo } from '@core/interfaces/IDevice';

/** The confirmation step, which only exists over the editor */
export const REVIEW_PATH = '/editor/review';

export interface SetupStepTarget {
  /** Route path of the setup page, e.g. `/initialize/connect/connect-wi-fi` */
  path: string;
  /** Its query string, without "?" */
  search: string;
}

export interface SetupStepEntry extends SetupStepTarget {
  /** The verified machine, on the review step */
  device?: IDeviceInfo;
  /** New for every visit, so a step shown again starts afresh like a page loaded again */
  key: number;
}

/** `#/initialize/connect/connect-wi-fi?model=fbb2` → path and query */
export const parseSetupHash = (hash: string): SetupStepTarget => {
  const [path, ...rest] = hash.replace(/^#/, '').split('?');

  return { path, search: rest.join('?') };
};

const normalizeSearch = (search: string): string => {
  const params = new URLSearchParams(search);

  params.sort();

  return params.toString();
};

const isSameStep = (a: SetupStepTarget, b: SetupStepTarget): boolean =>
  a.path === b.path && normalizeSearch(a.search) === normalizeSearch(b.search);

/**
 * The steps after moving to `target`. The setup pages name their "Back" by route; when that route was
 * already taken in this attempt, the user goes back to it and the steps after it are dropped, so the
 * next "Back" leads to the step actually seen before it.
 */
export const moveToStep = (stack: SetupStepEntry[], target: SetupStepTarget, key: number): SetupStepEntry[] => {
  const index = stack.findIndex((entry) => isSameStep(entry, target));

  if (index >= 0) return [...stack.slice(0, index), { ...stack[index], key }];

  return [...stack, { ...target, key }];
};
