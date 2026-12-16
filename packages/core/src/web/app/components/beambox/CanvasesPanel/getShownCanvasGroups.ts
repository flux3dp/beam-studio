import layerManager from '@core/app/svgedit/layer/layerManager';
import { withTempGroupsUngrouped } from '@core/app/svgedit/selection/tempGroupFreeScene';

/**
 * The user-shown layer groups of a canvas, bottom to top. Multi-selected objects (a cross-layer group
 * too) sit outside their layers while they are selected, which only happens on the active canvas: its
 * groups then come from a copy of the scene that has them back in their layers.
 */
export const getShownCanvasGroups = (canvasId: string): Element[] => {
  const layers = layerManager.getCanvasLayers(canvasId).filter((layer) => layer.isVisible());
  const groups = layers.map((layer) => layer.getGroup());
  const svgcontent = document.getElementById('svgcontent');

  if (!svgcontent || canvasId !== layerManager.getActiveCanvasId()) return groups;

  const scene = withTempGroupsUngrouped(svgcontent, layerManager.getCurrentLayerName());

  if (scene === svgcontent) return groups;

  // the copy keeps the layers in their order, so a layer is found by its place among them
  const liveLayers = Array.from(svgcontent.querySelectorAll(':scope > g.layer'));
  const copiedLayers = Array.from(scene.querySelectorAll(':scope > g.layer'));

  return groups.map((group) => copiedLayers[liveLayers.indexOf(group)] ?? group);
};
