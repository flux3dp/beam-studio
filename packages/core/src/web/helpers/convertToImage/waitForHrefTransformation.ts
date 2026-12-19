// Mixed selections can include images whose blob display is still being
// converted. Share one observer and one deadline, releasing both on exit.
export const waitForHrefTransformation = async (elements: SVGImageElement[]): Promise<void> => {
  const pending = new Set(elements.filter((image) => !image.href.baseVal.startsWith('data:image')));

  if (!pending.size) return;

  await new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      observer.disconnect();
      clearTimeout(timer);

      if (error) reject(error);
      else resolve();
    };
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.attributeName !== 'href') continue;

        const image = record.target as SVGImageElement;

        if (image.href.baseVal === 'data:,') return finish(new Error('Invalid empty image'));

        if (image.href.baseVal.startsWith('data:image')) pending.delete(image);
      }

      if (!pending.size) finish();
    });
    const timer = setTimeout(() => finish(new Error('Timeout waiting for image conversion')), 5000);

    for (const image of pending) {
      if (image.href.baseVal === 'data:,') return finish(new Error('Invalid empty image'));

      observer.observe(image, { attributes: true });
    }
  });
};
