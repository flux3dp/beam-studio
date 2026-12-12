import type { GenerationRequest } from '@core/helpers/api/ai-image';

import { DEFAULT_STYLE } from '../../AiGenerate/constants';

import type { Frame } from './frames';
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

// Beam's customize endpoint accepts one description. Keep production directions
// separate from the maker's subject until composing that visible description.
export function compositionGuide(count: number, frame: Frame): string {
  const framing = {
    bear: 'Keep the focal shape in the middle of the wide central band. Let simple scenery extend to both sides and below. The bear outline is cut separately. Do not draw it.',
    eagle:
      'Center the focal shape in the middle third. Continue the scene horizontally left and right with broad shapes. Keep the corners empty of important details. The winged outline is cut separately. Do not draw it.',
    rectangle: '',
    rounded: 'Keep all important details away from the corners. The rounded outer border will be cut separately.',
  };
  const depths = [
    'Make the subject one continuous black silhouette anchored to the bottom on white.',
    'Use a gray background silhouette and one black focal silhouette with a wide base.',
    'Use a light gray background, a darker focal silhouette on a broad base and a black sweeping foreground.',
    'Use a distant silhouette, one middle ground, a bold focal subject and a sweeping black foreground.',
    'Use a distant silhouette, two overlapping middle grounds, a bold focal subject and a sweeping black foreground.',
  ];

  return [depths[count - 2], framing[frame]].filter(Boolean).join(' ');
}

export function promptFor(theme: number, count: number, subject = '', frame: Frame = 'rectangle'): string {
  const tones = Array.from({ length: count }, (_, i) => {
    const channel = Math.round(255 * (1 - i / (count - 1)))
      .toString(16)
      .padStart(2, '0');

    return '#' + channel.repeat(3);
  });
  const { name, planes } = themes[theme] ?? themes[0];
  const custom = subject.trim();
  const layout =
    custom || frame !== 'rectangle'
      ? compositionGuide(count, frame)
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
