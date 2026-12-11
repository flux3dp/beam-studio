import NS from '@core/app/constants/namespaces';

export interface FileNotes {
  images: Record<string, string>;
  markdown: string;
}

export const MAX_IMAGE_BYTES = 512 * 1024;
export const MAX_TOTAL_BYTES = 2 * 1024 * 1024;
export const MAX_MARKDOWN = 65536;
export const validImageId = (id: string): boolean => /^[a-z0-9-]{1,64}$/i.test(id);
export const emptyNotes = (): FileNotes => ({ images: {}, markdown: '' });

const NOTES_NAMESPACE = 'urn:flux:beam:notes';
const notesByRoot = new WeakMap<Element, FileNotes>();

export const getFileNotes = (root: Element | null): FileNotes => (root && notesByRoot.get(root)) || emptyNotes();

export const setFileNotes = (root: Element, notes: FileNotes) => {
  if (notes.markdown) notesByRoot.set(root, notes);
  else notesByRoot.delete(root);
};

export const imageBytes = (url: string): number => {
  const length = url.length - url.indexOf(',') - 1;

  return (length / 4) * 3 - (url.endsWith('==') ? 2 : Number(url.endsWith('=')));
};

const isRaster = (url: unknown): url is string =>
  typeof url === 'string' &&
  url.length <= Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 24 &&
  /^(?:data:image\/jpeg;base64,\/9j\/|data:image\/png;base64,iVBORw0KGgo)[A-Za-z0-9+/]*={0,2}$/.test(url) &&
  imageBytes(url) <= MAX_IMAGE_BYTES;

const parseNotes = (text: string): FileNotes => {
  // Bound parsing even when the project supplies a damaged or unknown envelope.
  if (text.length > MAX_TOTAL_BYTES * 2 + MAX_MARKDOWN * 6) return emptyNotes();

  try {
    const parsed: unknown = JSON.parse(text);

    if (!parsed || typeof parsed !== 'object') return emptyNotes();

    const data = parsed as Record<string, unknown>;

    if (
      data?.version !== 1 ||
      typeof data.markdown !== 'string' ||
      data.markdown.length > MAX_MARKDOWN ||
      !data.images ||
      typeof data.images !== 'object' ||
      Array.isArray(data.images)
    ) {
      return emptyNotes();
    }

    const images: Record<string, string> = Object.create(null);
    let bytes = 0;

    for (const [id, value] of Object.entries(data.images)) {
      if (!validImageId(id) || !isRaster(value)) continue;

      bytes += imageBytes(value);

      if (bytes > MAX_TOTAL_BYTES) break;

      images[id] = value;
    }

    return { images, markdown: data.markdown };
  } catch {
    return emptyNotes();
  }
};

/** Called on a sanitized, detached SVG. Adoption keeps root identity, cloning artwork does not. */
export const detachFileNotes = (root: Element): void => {
  const metadata = root.querySelectorAll('metadata.beam-notes');
  const first = Array.from(metadata).find((node) => node.parentNode === root);

  setFileNotes(root, first ? parseNotes(first.textContent || '') : emptyNotes());
  metadata.forEach((node) => node.remove());
};

/** Only editable file writers request this projection. Ordinary scene serialization and clones are artwork-only. */
export const serializeFileScene = (
  scene: string,
  root: Element,
  { canvasId, includeFileNotes }: { canvasId?: string; includeFileNotes?: boolean },
): string => {
  if (!includeFileNotes || canvasId !== undefined) return scene;

  const notes = notesByRoot.get(root);

  if (!notes) return scene;

  const metadata = root.ownerDocument.createElementNS(NS.SVG, 'metadata');

  const payload = root.ownerDocument.createElementNS(NOTES_NAMESPACE, 'file-notes');

  metadata.setAttribute('class', 'beam-notes');
  // Earlier sanitizers discard text inside unknown elements. An old editor can open and export
  // the artwork without forwarding private notes it does not understand.
  payload.setAttributeNS(NS.XMLNS, 'xmlns', NOTES_NAMESPACE);
  metadata.append(payload);
  // Escape XML-sensitive characters in JSON itself, including code points XML 1.0 cannot represent.
  payload.textContent = JSON.stringify({ ...notes, version: 1 }).replace(
    /[<>&\u007F-\u009F\uFFFE\uFFFF]/g,
    (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'),
  );

  const closing = scene.lastIndexOf('</svg>');

  if (closing < 0) return scene.replace(/\/>$/, () => `>${metadata.outerHTML}</svg>`);

  return scene.slice(0, closing) + metadata.outerHTML + scene.slice(closing);
};
