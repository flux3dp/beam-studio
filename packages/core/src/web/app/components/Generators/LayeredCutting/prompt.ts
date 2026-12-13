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
    name: 'a hillside village at dusk, close view of three adjoining houses with bold gable roofs and a central bell tower',
    planes: [
      'distant mountains with a half sun merged into the left ridge',
      'a smooth distant hill behind the village',
      'sloping hillside rising on the right',
      'a compact row of three large adjoining houses at different heights and a central steeple with one broad arched opening. Roofs, walls and the rolling hillside form a single solid silhouette',
      'a low foreground ridge sweeping up from the lower left corner',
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
function compositionGuide(count: number): string {
  const depths = [
    'Make the subject one continuous black silhouette anchored to the bottom on white.',
    'Use a gray background silhouette and one black focal silhouette with a wide base.',
    'Use a light gray background, a darker focal silhouette on a broad base and a black sweeping foreground.',
    'Use a distant silhouette, one middle ground, a bold focal subject and a sweeping black foreground.',
    'Use a distant silhouette, two overlapping middle grounds, a bold focal subject and a sweeping black foreground.',
  ];

  return depths[count - 2];
}

// Never send frame names or geometry. Those are local cut decisions, independent of the illustration.
export function promptFor(theme: number, count: number, subject = ''): string {
  const tones = Array.from({ length: count }, (_, i) => {
    const channel = Math.round(255 * (1 - i / (count - 1)))
      .toString(16)
      .padStart(2, '0');

    return '#' + channel.repeat(3);
  });
  const { name, planes } = themes[theme] ?? themes[0];
  const custom = subject.trim();
  const layout = custom
    ? compositionGuide(count)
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
