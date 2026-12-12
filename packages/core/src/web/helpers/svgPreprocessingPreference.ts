import storage from '@core/implementations/storage';

/** Read once per operation, including before editor startup or after another tab saves a change. */
export const isSvgPreprocessingEnabled = (): boolean => {
  try {
    return storage.get('beambox-preference', false)?.['svg-preprocessing'] === true;
  } catch {
    return false;
  }
};
