import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import isWeb from '@core/helpers/is-web';

export const useLocalPreview = (): boolean => {
  const enabled = useGlobalPreferenceStore((state) => state['svg-preprocessing']);
  const inner = useInnerEngravingActive();

  return Boolean(enabled && !inner && isWeb() && typeof Worker === 'function' && typeof WebAssembly === 'object');
};
