import NS from '@core/app/constants/namespaces';
import updateElementColor from '@core/helpers/color/updateElementColor';

/**
 * Colors a copy of definition content (an instance part, or the content laid out by the edit mode)
 * like updateElementColor, without recomputing the display of its images when the copied display
 * already suits the layer: the definition keeps the display its images were given on the canvas,
 * so 200 instances of a symbol with photos do not regrade every photo (docs/prd/symbol.md §7).
 *
 * updateImageDisplay cannot tell an up-to-date display by itself, so the images that need nothing
 * hide their origImage from it during the call; it reads the attribute synchronously.
 */
const updateCopyColor = (copy: Element): void => {
  const isFullColor = copy.closest('g.layer')?.getAttribute('data-fullcolor') === '1';
  // getElementsByTagName, not querySelectorAll: in jsdom a selector query here breaks a later
  // `:scope >` query of getGroupMembers (a selector cache bug of nwsapi)
  const images = copy.tagName === 'image' ? [copy] : Array.from(copy.getElementsByTagName('image'));
  const upToDate = images
    .filter(
      (image) =>
        image.getAttribute('origImage') &&
        image.getAttributeNS(NS.XLINK, 'href') &&
        (image.getAttribute('display-fullcolor') === '1') === isFullColor,
    )
    .map((image) => ({ image, origImage: image.getAttribute('origImage')! }));

  upToDate.forEach(({ image }) => {
    image.removeAttribute('origImage');

    // what updateImageDisplay would have recorded
    if (isFullColor) image.setAttribute('data-fullcolor', '1');
    else image.removeAttribute('data-fullcolor');
  });

  try {
    updateElementColor(copy);
  } finally {
    upToDate.forEach(({ image, origImage }) => image.setAttribute('origImage', origImage));
  }
};

export default updateCopyColor;
