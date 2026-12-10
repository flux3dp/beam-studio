import type { BrowserCopyRequest } from '@core/helpers/browserCopies/openCopy';
import { setFileInAnotherTab } from '@core/helpers/fileImportHelper';

/** A Welcome action hands only the record id and the revision it showed to the new editor */
export const openCopyInEditor = (request: BrowserCopyRequest): void => {
  void setFileInAnotherTab({ ...request, type: 'browser-copy' });
};

export default openCopyInEditor;
