import { useEffect, useState } from 'react';

// The editor works on unshaded RGB. Weight by coverage so transparent
// borders cannot invent a black peak or drown out the subject.
export function histogramPath(rgba: Uint8ClampedArray): string {
  const bins = new Uint32Array(256);

  for (let i = 0; i < rgba.length; i += 4) {
    const tone = Math.round((299 * rgba[i] + 587 * rgba[i + 1] + 114 * rgba[i + 2]) / 1000);

    bins[tone] += rgba[i + 3];
  }

  const peak = Math.max(...bins);

  if (!peak) return '';

  let path = '';

  for (let i = 0; i < bins.length; i++) {
    if (bins[i]) path += `M${i + 0.5} 256v-${Math.max(1, Math.round(240 * Math.sqrt(bins[i] / peak)))}`;
  }

  return path;
}

export default function useCurveHistogram(src: string, maxSide = Infinity) {
  const [histogram, setHistogram] = useState('');

  useEffect(() => {
    setHistogram('');

    if (!src) return;

    const image = new Image();
    let current = true;

    const read = async () => {
      image.src = src;
      await image.decode();

      if (!current) return;

      const canvas = document.createElement('canvas');

      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));

      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

      const ctx = canvas.getContext('2d');

      if (!ctx) return;

      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      setHistogram(histogramPath(ctx.getImageData(0, 0, canvas.width, canvas.height).data));
    };

    // The graph remains usable when the optional histogram cannot be read.
    read().catch(() => {});

    return () => {
      current = false;
    };
  }, [maxSide, src]);

  return histogram;
}
