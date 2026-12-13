/** Score semantics belong to the project, independent of optional 3D layout data. */
export const prepareTemplateLayers = (scene: string) => {
  const root = new DOMParser().parseFromString(scene, 'image/svg+xml').documentElement;
  const layers = Array.from(root.querySelectorAll<SVGGElement>(':scope > g.layer'));
  const operation = (layer: SVGGElement) => layer.querySelector(':scope > title')?.textContent?.split('@@')[0].trim();

  for (const layer of layers) {
    if (operation(layer)?.toLowerCase() === 'score') layer.setAttribute('data-template-score', '1');
  }

  return { layers, operation, root };
};
