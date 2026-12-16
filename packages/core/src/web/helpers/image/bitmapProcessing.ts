// An image may still show the previous threshold while the next display is being rasterized.
const rendering = new WeakMap<Element, Promise<string>>();

export const isBitmapProcessing = (elem: Element): boolean => rendering.has(elem);

export const trackBitmapProcessing = async (elem: Element, task: Promise<string>): Promise<string> => {
  rendering.set(elem, task);

  try {
    return await task;
  } finally {
    if (rendering.get(elem) === task) rendering.delete(elem);
  }
};
