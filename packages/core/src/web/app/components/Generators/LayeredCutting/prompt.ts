import type { GenerationRequest } from '@core/helpers/api/ai-image';

import { DEFAULT_STYLE } from '../../AiGenerate/constants';

const subjects = [
  'A solitary lighthouse on a rocky headland, receding cliffs and broad rolling ocean waves.',
  'A hillside garden of giant fern fronds and broad leaves framing a winding path.',
  'A hill village of terraced rooftops, a tall water tower and overlapping forested hills.',
];

export const promptFor = (theme: number, count: number) =>
  `${subjects[theme]} Original, full bleed square silhouette illustration. ` +
  `Use exactly ${count} flat evenly spaced gray values, from white sky to black foreground. ` +
  'Compose bold overlapping shapes, each touching a side or the bottom. Simple clean edges. ' +
  'No floating details, text, outlines, gradients, texture, shadows, frames or mockups.';

export const imageRequest = (description: string): GenerationRequest => ({
  aspect_ratio: '1:1',
  max_images: 1,
  prompt_data: { inputs: { description: description.trim(), image_counts: '1' }, style: DEFAULT_STYLE.id },
  size: '1K',
});
