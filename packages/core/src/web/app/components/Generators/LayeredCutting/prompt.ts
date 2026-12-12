import type { GenerationRequest } from '@core/helpers/api/ai-image';

import { DEFAULT_STYLE } from '../../AiGenerate/constants';

const subjects = [
  'A tall lighthouse rising from a solid cliff on the right third. On the left a setting sun meets the sea. Two sweeping curling waves overlap at the bottom, leaving a bright channel toward the horizon.',
  'A lush fern garden. A single broad frond arches in from the left, framing a distant bright clearing. Receding hills and a winding path between groups of large split leaves anchored at the lower corners.',
  'A village on a hillside with stepped rooftops and a tall bell tower on the right third. Distant rounded hills and sunset, a sturdy arched bridge below, close cypress silhouettes growing from both lower corners.',
];

export function promptFor(theme: number, count: number): string {
  const tones = Array.from({ length: count }, (_, i) => {
    const channel = Math.round(255 * (1 - i / (count - 1)))
      .toString(16)
      .padStart(2, '0');

    return '#' + channel.repeat(3);
  });
  const layout =
    count === 2
      ? 'Reduce to one continuous black silhouette against white, with broad white openings.'
      : 'Make each distance a distinct overlapping silhouette. Near shapes are always darker. Leave a generous visible area of every tone.';

  return [
    subjects[theme],
    'Original, full-bleed square papercut illustration, straight-on. Output a single flat grayscale depth map.',
    `Use exactly ${count} flat fills from distant sky to foreground: ${tones.join(', ')}.`,
    layout,
    'Keep the sky open. Every dark shape must connect to a picture edge or to a darker shape by a wide base.',
    'Bold smooth curves and clean cutouts. No floating details, hairlines, strokes, gradients, texture, shadows, borders, lettering or product mockups.',
  ].join(' ');
}

export const imageRequest = (description: string): GenerationRequest => ({
  aspect_ratio: '1:1',
  max_images: 1,
  prompt_data: { inputs: { description: description.trim(), image_counts: '1' }, style: DEFAULT_STYLE.id },
  size: '1K',
});
