import { prepareOutline } from './outline';

onmessage = ({ data }: MessageEvent<{ image: ImageData; noBackground: boolean }>) => {
  const { image, noBackground } = data;
  const thresholds = prepareOutline(image, noBackground);

  postMessage({ image, thresholds }, { transfer: [image.data.buffer] });
};
