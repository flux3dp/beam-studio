import tabController from '@core/app/actions/tabController';
import { TabConstants } from '@core/app/constants/ipcEvents';
import type { FileData } from '@core/helpers/fileImportHelper';
import { setFileInAnotherTab } from '@core/helpers/fileImportHelper';
import { hashMap } from '@core/helpers/hashHelper';
import isWeb from '@core/helpers/is-web';

import type { TemplateLaunchRequest } from './types';

/**
 * - `opened`: on its way to an editor (this browser tab from Welcome on web, otherwise a new tab)
 * - `blocked`: the browser refused a new tab
 * - `tab-limit`: the desktop app has as many tabs as it allows
 * - `busy`: a launch just happened; a double activation opens one project
 */
export type LaunchResult = 'blocked' | 'busy' | 'opened' | 'tab-limit';

const LAUNCH_GUARD_MS = 1500;

let lastLaunchAt = Number.NEGATIVE_INFINITY;

const params = {
  example: 'template-example',
  id: 'template-id',
  revision: 'template-revision',
  variant: 'template-variant',
  workarea: 'template-workarea',
} as const;

const toSearchParams = (request: TemplateLaunchRequest): URLSearchParams =>
  new URLSearchParams(
    request.kind === 'machine-example'
      ? { [params.example]: request.exampleKey, [params.workarea]: request.workarea }
      : { [params.id]: request.id, [params.revision]: String(request.revision), [params.variant]: request.variantId },
  );

/** The editor address a new browser tab opens with: the plain editor hash plus the request */
export const getLaunchUrl = (request: TemplateLaunchRequest): string => {
  const { origin, pathname, search } = window.location;

  return `${origin}${pathname}${search}${hashMap.editor}?${toSearchParams(request)}`;
};

const parseSearchParams = (search: URLSearchParams): null | TemplateLaunchRequest => {
  const exampleKey = search.get(params.example);
  const workarea = search.get(params.workarea);

  if (exampleKey && workarea) return { exampleKey, kind: 'machine-example', workarea };

  const id = search.get(params.id);
  const revision = Number(search.get(params.revision));
  const variantId = search.get(params.variant);

  if (id && variantId && Number.isInteger(revision)) return { id, kind: 'template', revision, variantId };

  return null;
};

/**
 * A browser tab opened for a template carries the request in its address. Takes it from there
 * once and puts the plain editor address back, so Reload opens no second copy and the
 * exact-hash editor checks keep working. Returns the file to import, or undefined.
 */
export const takeTemplateLaunchFromLocation = (): FileData | undefined => {
  const { hash, pathname, search } = window.location;

  if (!hash.startsWith(`${hashMap.editor}?`)) return undefined;

  const searchParams = new URLSearchParams(hash.slice(hashMap.editor.length + 1));

  if (!Object.values(params).some((key) => searchParams.has(key))) return undefined;

  window.history.replaceState(window.history.state, '', `${pathname}${search}${hashMap.editor}`);

  // a malformed request still arrives, so the editor says it could not open it
  return { request: parseSearchParams(searchParams), type: 'template' };
};

/**
 * Starts opening a catalog item. Must run in the click handler itself: the browser lets a page
 * open a tab only on the user's activation. Never replaces the document of the current editor.
 *
 * @param newTab true from the editor (the open project stays as it is); false from Welcome,
 * which on the web hands the project to the editor in the same browser tab
 */
export const launchTemplate = (request: TemplateLaunchRequest, { newTab }: { newTab: boolean }): LaunchResult => {
  const now = Date.now();

  if (now - lastLaunchAt < LAUNCH_GUARD_MS) return 'busy';

  const importingFile: FileData = { request, type: 'template' };

  if (isWeb()) {
    if (newTab) {
      const newWindow = window.open(getLaunchUrl(request), '_blank');

      if (!newWindow) return 'blocked';

      newWindow.opener = null;
    } else {
      void setFileInAnotherTab(importingFile);
    }
  } else {
    // the same limit setFileInAnotherTab checks, without its alert: the detail view says it instead
    if (tabController.getAllTabs().length >= TabConstants.maxTab) return 'tab-limit';

    void setFileInAnotherTab(importingFile);
  }

  lastLaunchAt = now;

  return 'opened';
};
