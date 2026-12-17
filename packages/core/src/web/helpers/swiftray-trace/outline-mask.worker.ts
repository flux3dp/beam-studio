import { prepareOutline } from './outline';

onmessage = ({ data }: MessageEvent<{ image: ImageData; noBackground: 'alpha' | boolean }>) => {
  const { image, noBackground } = data;
  const thresholds = prepareOutline(image, noBackground);

  postMessage({ image, thresholds }, { transfer: [image.data.buffer] });
};
