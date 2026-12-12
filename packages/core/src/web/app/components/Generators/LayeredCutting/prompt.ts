import type { GenerationRequest } from '@core/helpers/api/ai-image';

import { DEFAULT_STYLE } from '../../AiGenerate/constants';

import { sceneOrder } from './tones';

const themes = [
  {
    name: 'a lighthouse at sunset',
    planes: [
      'distant hills rising from the left with a large rounded sun half submerged in the same gray ridge',
      'ocean with one sweeping curved horizon',
      'a broad rolling wave rising from the left edge',
      'tall tapered lighthouse and its wide headland on the right as one solid shape, with a bold cap and one large white lantern opening',
      'foreground swell with a single elegant curling crest on the left',
    ],
  },
  {
    name: 'a fern garden',
    planes: [
      'distant rounded hills framing a bright clearing',
      'a lush sloping bank rising on the right',
      'a grove of broad leaves on wide stems rooted in the bank',
      'one majestic arching fern frond with five broad joined lobes growing from the lower left corner',
      'foreground of large overlapping split leaves rising from the bottom right',
    ],
  },
  {
    name: 'a hill town at dusk',
    planes: [
      'distant ridge with a low half sun fused into the hill',
      'a second hill sloping down from the left',
      'a row of broad stepped rooftops on a shared hillside',
      'a tall bell tower with one large arched opening rising from a cluster of houses on the right',
      'foreground bridge with a single broad arch and two cypresses rooted on the left bank',
    ],
  },
];

const grays = [
  [],
  [],
  ['Black'],
  ['Medium gray', 'Black'],
  ['Light gray', 'Dark gray', 'Black'],
  ['Light gray', 'Medium gray', 'Dark gray', 'Black'],
  ['Pale gray', 'Light gray', 'Medium gray', 'Dark gray', 'Black'],
];

export function promptFor(theme: number, count: number, subject = ''): string {
  const tones = Array.from({ length: count }, (_, i) => {
    const channel = Math.round(255 * (1 - i / (count - 1)))
      .toString(16)
      .padStart(2, '0');

    return '#' + channel.repeat(3);
  });
  const { name, planes } = themes[theme];
  const custom = subject.trim();
  const layout = custom
    ? count === 2
      ? 'One continuous black silhouette anchored to the bottom on white.'
      : 'Use distant hills, a single dominant subject on a broad base and a sweeping foreground curve as space allows. The nearest shapes are black.'
    : sceneOrder[count].map((i, k) => `${grays[count][k]} ${planes[i]}.`).join(' ');

  return [
    `Minimalist vector poster of ${custom || name}. Full bleed square, straight-on.`,
    `Draw a single flat grayscale illustration using exactly ${count} flat fills: ${tones.join(', ')}.`,
    'One bold silhouette per fill. Build the composition in this order from back to front. White open sky.',
    layout,
    'Each silhouette fills everything below its skyline to the bottom edge, overlapping the one behind it.',
    'Leave a broad area of every tone visible. Smooth flowing contours, strong wide joins.',
    'Omit all small details. No outlines, texture, gradients, shadows, frame, lettering or floating elements.',
  ].join(' ');
}

export const imageRequest = (description: string): GenerationRequest => ({
  aspect_ratio: '1:1',
  max_images: 1,
  prompt_data: { inputs: { description: description.trim(), image_counts: '1' }, style: DEFAULT_STYLE.id },
  size: '1K',
});
