import { useLayoutEffect, useReducer, useState } from 'react';

import { bitmapSource, originalUrl } from '@core/app/svgedit/bitmapInstances/model';

import { frameSize, layerDpi, resolution, type Size } from './resolution';

const attributes = [
  'data-dpi',
  'data-module',
  'data-original-path',
  'height',
  'href',
  'origImage',
  'style',
  'transform',
  'transform-origin',
  'width',
  'xlink:href',
];

// The same SVG node survives resizing, layer moves, Replace Image, undo and redo.
// Watch just the placement, its current ancestors and its shared pixel definition.
export default function useImageInformation(elem: Element) {
  const [, refresh] = useReducer((revision: number) => revision + 1, 0);
  const [loaded, setLoaded] = useState<null | (Size & { src: string })>(null);
  const url = originalUrl(elem);
  const src = /^(blob:|data:image\/)/i.test(url) ? url : '';
  const pixels = loaded?.src === src ? loaded : null;
  const source = bitmapSource(elem);

  useLayoutEffect(() => {
    const watch = () => {
      observer.disconnect();
      for (let node: Element | null = elem; node && node.id !== 'svgcontent'; node = node.parentElement) {
        observer.observe(node, { attributeFilter: attributes, childList: node !== elem });
      }

      if (source && source !== elem) observer.observe(source, { attributeFilter: attributes });
    };
    const observer = new MutationObserver((records) => {
      if (records.some(({ type }) => type === 'childList')) watch();

      refresh();
    });

    watch();

    return () => observer.disconnect();
  }, [elem, source]);

  useLayoutEffect(() => {
    if (!src) return;

    const image = new Image();

    image.onload = () => setLoaded({ height: image.naturalHeight, src, width: image.naturalWidth });
    image.src = src;

    return () => {
      image.onload = null;
    };
  }, [src]);

  const layer = elem.closest('g.layer');
  const target = layerDpi(layer);
  const frame = pixels ? frameSize(elem as SVGGraphicsElement) : null;
  const dpi = pixels && frame ? resolution(pixels, frame, target) : null;
  const path = elem.getAttribute('data-original-path');

  return { dpi, frame, path, pixels, src, target };
}
