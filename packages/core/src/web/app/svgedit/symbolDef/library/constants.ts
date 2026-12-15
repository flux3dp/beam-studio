/**
 * The URL parameter a web page is opened with to edit a library symbol
 * (`#/studio/beambox?symbolLibraryId=<id>`, docs/prd/symbol.md §5.6)
 */
export const LIBRARY_EDIT_PARAM = 'symbolLibraryId';

/** The library symbol a page was opened to edit, from its URL */
export const getLibraryEditId = (hash = window.location.hash): null | string =>
  new URLSearchParams(hash.split('?')[1] ?? '').get(LIBRARY_EDIT_PARAM);
