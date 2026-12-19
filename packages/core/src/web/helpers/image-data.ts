/**
 * To get image data
 */
import { Buffer } from 'buffer';

import exifr from 'exifr';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import imageProcessor from '@core/implementations/imageProcessor';
import type { IImageDataResult } from '@core/interfaces/IImage';

import grayScale from './grayscale';
import { displaySize } from './image/displaySize';

// Called after the normal decoder has validated the source. Only a plain RGBA8
// PNG can replace the canvas preview without reintroducing a profile or EXIF.
const isPlainPng = (bytes: Buffer): boolean => {
  if (
    bytes.length < 45 ||
    bytes.readUInt32BE(0) !== 0x89504e47 ||
    bytes.readUInt32BE(4) !== 0x0d0a1a0a ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString('ascii', 12, 16) !== 'IHDR' ||
    bytes[24] !== 8 ||
    bytes[25] !== 6
  ) {
    return false;
  }

  // Each chunk has a four-byte length, type and CRC in addition to its payload.
  let offset = 33;

  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('ascii', offset + 4, offset + 8);

    if (type === 'IEND') return offset > 33 && length === 0 && offset + 12 === bytes.length;

    if (type !== 'IDAT') return false;

    offset += length + 12;
  }

  return false;
};

export const imageData = async (
  source: Blob | string,
  opts: {
    grayscale?: {
      is_rgba: boolean;
      is_shading: boolean;
      is_svg: boolean;
      threshold: number;
    };
    height?: number;
    isFullResolution?: boolean;
    onComplete?: (result: IImageDataResult) => Promise<void> | void;
    onError?: (error: unknown) => void;
    /** Accept the validated native PNG in place of a full canvas result. */
    onNativePng?: (result: Pick<IImageDataResult, 'pngBase64'>) => void;
    purpose?: string;
    type?: string;
    useBrowserDecoder?: boolean;
    width?: number;
  },
) => {
  opts.onComplete = opts.onComplete || (() => {});
  opts.type = opts.type || 'image/png';

  // using jimp is slower, but generate correct white for full color image
  // using new Image() is faster, but generated white somehow chage from (255, 255, 255) into (252, 254, 255)
  // now we use jimp for full color image, and use new Image() for grayscale image
  if (opts.grayscale === undefined && !opts.useBrowserDecoder) {
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    let exifrData;

    try {
      exifrData = await exifr.parse(url, { icc: true });
    } catch {
      console.error('Failed to parse exif data');
    }

    const isCMYK = exifrData?.ColorSpaceData === 'CMYK';
    const resp = await fetch(url);

    if (opts?.purpose !== 'splitting' && isCMYK) {
      const blob = await resp.blob();
      const jpgBase64 = await new Promise<string>((resolve, reject) => {
        const fileReader = new FileReader();

        fileReader.onload = () => {
          const base64String = (fileReader.result as string).split(',')[1];

          resolve(`data:image/jpeg;base64,${base64String}`);
        };
        fileReader.onerror = () => reject(fileReader.error);
        fileReader.onabort = () => reject(new Error('Reading image cancelled'));
        fileReader.readAsDataURL(blob);
      });

      // for cmyk image display, we use the source url to display icc profile color
      opts.onComplete({
        pngBase64: jpgBase64,
      });

      return;
    }

    const arrayBuffer = await resp.arrayBuffer();
    const image = await imageProcessor.read(arrayBuffer as unknown as Buffer);

    if (typeof source !== 'string') {
      URL.revokeObjectURL(url);
    }

    const size = displaySize(
      opts.width || image.bitmap.width,
      opts.height || image.bitmap.height,
      useGlobalPreferenceStore.getState()['image_downsampling'] !== false,
      opts.isFullResolution,
    );

    if (opts.onNativePng && size.width === image.bitmap.width && size.height === image.bitmap.height) {
      const bytes = Buffer.from(arrayBuffer);

      if (isPlainPng(bytes)) {
        opts.onNativePng({ pngBase64: `data:image/png;base64,${bytes.toString('base64')}` });

        return;
      }
    }

    const imageCanvas = document.createElement('canvas');

    imageCanvas.width = image.bitmap.width;
    imageCanvas.height = image.bitmap.height;

    const imageCtx = imageCanvas.getContext('2d') as CanvasRenderingContext2D;
    const imageData = imageCtx.createImageData(imageCanvas.width, imageCanvas.height);

    imageData.data.set(image.bitmap.data);
    imageCtx.putImageData(imageData, 0, 0);

    const resultCanvas = document.createElement('canvas');
    const resultCtx = resultCanvas.getContext('2d') as CanvasRenderingContext2D;

    resultCanvas.width = size.width;
    resultCanvas.height = size.height;
    resultCtx.drawImage(imageCanvas, 0, 0, imageCanvas.width, imageCanvas.height, 0, 0, size.width, size.height);

    const resultImageData = resultCtx.getImageData(0, 0, size.width, size.height);

    if (typeof opts.grayscale !== 'undefined') {
      const grayScaledBinary = grayScale(resultImageData.data, opts.grayscale);

      resultImageData.data.set(grayScaledBinary);
      resultCtx.putImageData(resultImageData, 0, 0);
    }

    const pngBase64 = resultCanvas.toDataURL('image/png');

    await opts.onComplete?.({
      blob: new Blob([resultImageData.data], { type: opts.type }),
      canvas: resultCanvas,
      data: resultImageData,
      imageBinary: resultImageData.data,
      naturalSize: { height: image.bitmap.height, width: image.bitmap.width },
      pngBase64,
      size,
    });
  } else {
    const img = new Image();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const onload = async (e: any) => {
      const size = displaySize(
        opts.width || e.target.naturalWidth,
        opts.height || e.target.naturalHeight,
        useGlobalPreferenceStore.getState()['image_downsampling'],
        opts.isFullResolution,
      );

      // HTMLImageElement presents the EXIF-oriented frame, including any reflection.
      canvas.width = size.width;
      canvas.height = size.height;
      ctx.drawImage(img, 0, 0, size.width, size.height);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let imageBinary = imageData.data;

      if (opts.grayscale) {
        const gray = grayScale(imageData.data, opts.grayscale);

        imageBinary = new Uint8ClampedArray(gray.buffer, gray.byteOffset, gray.byteLength);
        imageData.data.set(imageBinary);
        ctx.putImageData(imageData, 0, 0);
      }

      const pngBase64 = canvas.toDataURL('image/png');

      await opts.onComplete?.({
        blob: new Blob([imageData.data], { type: opts.type }),
        canvas,
        data: imageData,
        imageBinary,
        naturalSize: { height: img.naturalHeight, width: img.naturalWidth },
        pngBase64,
        size,
      });
    };

    // Jobs need to abort on a failed decode, including errors thrown inside the asynchronous
    // load handler. Existing fire-and-forget display callers keep their callback behavior.
    if (opts.onError) {
      const fail = opts.onError;

      img.addEventListener('error', () => fail(new Error('Failed to decode bitmap')), { once: true });
      img.addEventListener(
        'load',
        async (event) => {
          try {
            await onload(event);
          } catch (error) {
            fail(error);
          }
        },
        { once: true },
      );
    } else {
      img.addEventListener('load', onload, { once: true });
    }

    if (source instanceof Blob) {
      img.src = URL.createObjectURL(source);
    } else if (typeof source === 'string') {
      img.src = source;
    }
  }
};

export default imageData;
