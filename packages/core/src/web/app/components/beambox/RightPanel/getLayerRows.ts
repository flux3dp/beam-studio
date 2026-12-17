import type { Layer } from '@core/app/svgedit/layer/layer';

// The store is bottom first. Keep the original indices for drag targets and IDs.
// Visibility can change in place, so read it on each render, even with the same Layer[].
export const getLayerRows = (layers: Layer[]) => {
  let visibleCount = 0;

  return layers.map((_, offset) => {
    const index = layers.length - offset - 1;
    const layer = layers[index];
    const visible = layer.isVisible();

    if (visible) visibleCount += 1;

    return { index, layer, position: visible ? visibleCount : null };
  });
};
