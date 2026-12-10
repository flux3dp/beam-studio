import { laserModules } from '@core/app/constants/layer-module/layer-modules';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { getDefaultModule } from '@core/helpers/layer-module/layer-module-helper';

/**
 * Whether the editor shows the layer colour bar: the preference is on (unset counts as on), the
 * window is wider than a phone, and the document has laser layers to offer — not an inner
 * engraving document, and not a work area whose layers are all printing layers.
 */
export const useLayerColorBarVisible = (): boolean => {
  const enabled = useGlobalPreferenceStore((state) => state.layer_color_bar);
  const isMobile = useIsMobile();
  const innerEngraving = useInnerEngravingActive();
  const workarea = useWorkarea();

  return enabled !== false && !isMobile && !innerEngraving && laserModules.has(getDefaultModule(workarea));
};
