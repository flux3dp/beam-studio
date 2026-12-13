import storage from '@core/implementations/storage';

export const resolveSvgPreprocessing = (value: unknown): boolean => value === undefined || value === true;

/** Read once per operation, including before editor startup or after another tab saves a change. */
export const isSvgPreprocessingEnabled = (): boolean => {
  try {
    return resolveSvgPreprocessing(storage.get('beambox-preference', false)?.['svg-preprocessing']);
  } catch {
    return false;
  }
};
