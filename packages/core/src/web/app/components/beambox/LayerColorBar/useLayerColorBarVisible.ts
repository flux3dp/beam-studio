import { laserModules } from '@core/app/constants/layer-module/layer-modules';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { getDefaultModule } from '@core/helpers/layer-module/layer-module-helper';

/**
 * Whether the editor shows the layer colour pill: the preference is on (unset counts as on) and the
 * document has laser layers to offer — not an inner engraving document, and not a work area whose
 * layers are all printing layers. Phones show it too: the pill is no taller than the zoom control.
 */
export const useLayerColorBarVisible = (): boolean => {
  const enabled = useGlobalPreferenceStore((state) => state.layer_color_bar);
  const innerEngraving = useInnerEngravingActive();
  const workarea = useWorkarea();

  return enabled !== false && !innerEngraving && laserModules.has(getDefaultModule(workarea));
};
