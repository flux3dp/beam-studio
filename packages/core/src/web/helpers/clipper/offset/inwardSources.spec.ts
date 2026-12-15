import offsetElements, { type InwardLoss } from './index';

const mockApply = jest.fn();
let mockId = 100;

jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/helpers/i18n', () => ({ lang: { beambox: { popup: { progress: { calculating: 'Calculating' } } } } }));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/app/svgedit/bitmapInstances/model', () => ({
  isBitmap: (e: Element) => e.tagName === 'image',
  isBitmapUse: () => false,
}));
jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    doUnapply() {
      return undefined;
    }
  },
}));
jest.mock('@core/helpers/path/convertToPath', () => ({
  convertSvgToPath: () => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

    path.id = 'svg_' + mockId++;

    return { path };
  },
  generateImageRect: () => ({ rect: document.createElementNS('http://www.w3.org/2000/svg', 'rect') }),
}));
jest.mock('./performOffsetAndUnionOperations', () => ({
  performOffsetAndUnionOperations: () => ({ missingInward: [1], solutionPaths: [[]] }),
}));
jest.mock('./showOffSetAlert', () => ({}));
jest.mock('./createAndApplyOffsetElement', () => ({ createAndApplyOffsetElement: () => mockApply() }));

it('keeps the original image label and approval even though the helper creates a fresh path on retry', async () => {
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  const seen: Array<InwardLoss | null> = [];

  image.id = 'svg_12';
  image.setAttribute('data-object-name', 'Dot');

  const acceptResult = (loss: InwardLoss | null) => {
    seen.push(loss);

    return seen.length === 2 && JSON.stringify(seen[0]) === JSON.stringify(loss);
  };

  await offsetElements('inward', 15, 'round', [rect, image], { acceptResult });
  expect(mockApply).not.toHaveBeenCalled();
  await offsetElements('inward', 15, 'round', [rect, image], { acceptResult });
  expect(mockId).toBe(102);
  expect(seen[0]).toEqual({ contours: 1, missing: ['#12 Dot'], missingIndices: [1], total: 2 });
  expect(seen[1]).toEqual(seen[0]);
  expect(mockApply).toHaveBeenCalledTimes(1);
});
