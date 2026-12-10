// Defined by DefinePlugin in apps/web/webpack.config.js only; undefined in Electron and Jest
declare const __WEB_BUILD_DATE__: string | undefined;

/**
 * Build date (YYYY-MM-DD, UTC) of the web bundle, or undefined when not built by the web config
 */
export const getWebBuildDate = (): string | undefined =>
  typeof __WEB_BUILD_DATE__ === 'undefined' ? undefined : __WEB_BUILD_DATE__;

export default getWebBuildDate;
