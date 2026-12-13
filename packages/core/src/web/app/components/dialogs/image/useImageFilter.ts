import imageEdit from '@core/helpers/image-edit';
import { useImageEditTask } from '@core/helpers/image-edit-panel/useImageEditTask';

import { useImageEdit } from './useImageEdit';

type Filter = (url: string) => Promise<null | string>;

/** Previews use the working image. A confirmed edit always starts from the original. */
export const useImageFilter = (element: SVGImageElement, src: string, onClose: () => void, command: string) => {
  const { calculateImageData, ...panel } = useImageEdit(element, src);
  const { cancel, run } = useImageEditTask(element, src);

  const close = () => {
    cancel();
    onClose();
  };

  const applyFilter = (preview: boolean, filter: Filter | null) => {
    const { imageHeight, imageWidth, previewSrc } = panel.state;

    if (!imageWidth || !imageHeight) return;

    if (!preview && !filter) {
      close();

      return;
    }

    return run(
      async (isCurrent) => {
        const input = preview ? previewSrc : src;
        const output = filter ? await filter(input) : input;

        if (!output) throw new Error('Empty filter result');

        let accepted = false;

        try {
          if (!isCurrent()) return;

          if (preview) {
            panel.setState({ displaySrc: output });
            accepted = true;

            return;
          }

          const display = await calculateImageData(output);

          if (!isCurrent() || !display) return;

          imageEdit.addBatchCommand(command, element, { origImage: output, 'xlink:href': display });
          accepted = true;
          close();
        } finally {
          if (!accepted && output !== input) URL.revokeObjectURL(output);
        }
      },
      { preview },
    );
  };

  return { ...panel, applyFilter, close };
};
