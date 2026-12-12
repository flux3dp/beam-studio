/** Keep layout tables and geometry validation off the startup path. */
export const loadAssembly = () => import('./assembly');
