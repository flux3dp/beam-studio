// Keep artwork generation and the editor shell out of the initial drawer bundle.
export const loadSamples = () => import('./build');
export const loadDialog = () => import('./open');
