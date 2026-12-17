import constant from '@core/app/actions/beambox/constant';
import { CanvasElements } from '@core/app/constants/canvasElements';
import { ORIGINAL_LAYER_ATTR } from '@core/app/svgedit/layer/layerNames';

// All new layers contain a title and a colour filter. Neither the filter nor its primitives
// draw artwork or implement getScreenCTM / getBBox.
const definitions = CanvasElements.defElems.join(',');
const children = (node: Element) => Array.from(node.children).filter((child) => !child.matches(definitions));

export const artworkNodes = (group: SVGGElement): SVGElement[] =>
  Array.from(group.querySelectorAll<SVGElement>('*')).filter((node) => !node.closest(definitions));

// Layer activation changes pointer-events. Compare paint and geometry independently of that, zoom and pan.
const paint = [
  'clip-path',
  'mask',
  'display',
  'visibility',
  'opacity',
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-opacity',
  'stroke-width',
  'stroke-dasharray',
  'stroke-dashoffset',
];
const appearance = (element: SVGElement) =>
  JSON.stringify(
    [...paint, 'rx', 'ry', 'font-size', 'font-family', 'transform-origin'].map((key) => [
      key === 'opacity' ? (element.getAttribute(key) ?? '1') : element.getAttribute(key),
      key === 'opacity' ? element.style.opacity || '1' : element.style.getPropertyValue(key),
    ]),
  );

// The editor can bake a translation into x and y or leave it in a transform. Use the local bounds
// and map the origin and two edge vectors into document space, including rotations on the labels.
const geometry = (element: SVGGraphicsElement, inverse: DOMMatrix) => {
  const matrix = inverse.multiply(element.getScreenCTM()!);
  const { height, width, x, y } = element.getBBox();

  return [
    matrix.a * x + matrix.c * y + matrix.e,
    matrix.b * x + matrix.d * y + matrix.f,
    matrix.a * width,
    matrix.b * width,
    matrix.c * height,
    matrix.d * height,
  ];
};

// Preparing a job derives data-dpmm from DPI. Ungrouping a selection leaves the original layer hint
// behind. The target's actual parents, order and DPI are checked independently.
const transient = new Set(['cursor', 'data-dpmm', 'opacity', 'pointer-events', 'style', ORIGINAL_LAYER_ATTR]);

export const layerSignature = (layer: SVGGElement): string =>
  JSON.stringify([
    appearance(layer),
    ...layer
      .getAttributeNames()
      .filter((key) => key.startsWith('data-') && !transient.has(key))
      .sort()
      .map((key) => [key, layer.getAttribute(key)]),
  ]);

// A target can contain nested groups and text spans. Retain both identity and contents. Layer
// hovering resets opacity to 1 and selecting a layer rewrites cursor and pointer-events.
const describe = (node: SVGElement): string =>
  JSON.stringify([
    node.getAttribute('opacity') ?? '1',
    node.style.opacity || '1',
    node.localName === 'g' ? null : node.textContent,
    node
      .getAttributeNames()
      .filter((key) => !transient.has(key))
      .sort()
      .map((key) => [key, node.getAttribute(key)]),
    Array.from(node.style)
      .filter((key) => !transient.has(key))
      .sort()
      .map((key) => [key, node.style.getPropertyValue(key)]),
  ]);

export const captureArtwork = (group: SVGGElement): (() => boolean) => {
  const before = [group, ...artworkNodes(group)].map((node) => ({
    node,
    parent: node.parentNode,
    signature: describe(node),
  }));

  return () => {
    const current = [group, ...artworkNodes(group)];

    return (
      current.length === before.length &&
      before.every(
        ({ node, parent, signature }, index) =>
          current[index] === node && node.parentNode === parent && describe(node) === signature,
      )
    );
  };
};

export const captureGeometry = (root: SVGSVGElement, layers: SVGGElement[]): (() => boolean) => {
  const inverse = root.getScreenCTM()!.inverse();
  const snapshots = layers.map((layer) => ({
    layer,
    shapes: children(layer).map((child) => ({
      appearance: appearance(child as SVGElement),
      bounds: geometry(child as SVGGraphicsElement, inverse),
      child,
      text: child.textContent,
      textStyles: Array.from(child.querySelectorAll('tspan'), appearance),
    })),
    signature: layerSignature(layer),
  }));

  return () => {
    const current = root.getScreenCTM()?.inverse();

    if (!current) return false;

    let shift: number[] | undefined;

    return snapshots.every(({ layer, shapes, signature }) => {
      if (
        layer.parentNode !== root ||
        children(layer).length !== shapes.length ||
        signature !== layerSignature(layer)
      ) {
        return false;
      }

      return shapes.every(({ appearance: original, bounds, child, text, textStyles }) => {
        if (child.parentNode !== layer || child.textContent !== text || appearance(child as SVGElement) !== original) {
          return false;
        }

        const spans = child.querySelectorAll('tspan');

        if (spans.length !== textStyles.length || textStyles.some((style, i) => appearance(spans[i]) !== style)) {
          return false;
        }

        const next = geometry(child as SVGGraphicsElement, current);
        const delta = next.map((value, i) => value - bounds[i]);

        shift ??= [delta[0], delta[1], 0, 0, 0, 0];

        return delta.every((value, i) => Math.abs(value - shift![i]) <= constant.dpmm * 0.01);
      });
    });
  };
};
