// Keep saved layouts off the drawing, clipboard, task SVG and exported machine jobs.
// This module is also loaded by the serializer. Never pull Three or the editor into it.
const layouts = new WeakMap<Element, string>();

export const maxLayoutLength = 2 * 1024 * 1024;
export const getLayout = (root: Element) => layouts.get(root) ?? '';
export const clearAssemblies = (root: Element): void => {
  layouts.delete(root);
};
export const setLayout = (root: Element, data: string): void => {
  if (data && data.length <= maxLayoutLength) layouts.set(root, data);
  else clearAssemblies(root);
};

export function detachAssemblies(root: Element): void {
  const records = root.querySelectorAll('metadata.beam-assemblies');
  const entry = Array.from(records).find((node) => node.parentNode === root);
  const data = entry?.textContent ?? '';

  setLayout(root, data);
  records.forEach((node) => node.remove());
}

export function writeAssemblies(
  scene: string,
  root: Element,
  {
    canvasId,
    expandDashes,
    includeFileNotes,
  }: { canvasId?: string; expandDashes?: boolean; includeFileNotes?: boolean },
): string {
  if (!includeFileNotes || canvasId !== undefined || expandDashes) return scene;

  const data = getLayout(root);

  if (!data) return scene;

  const safe = data.replace(/[<>&\p{Cc}\uFFFE\uFFFF]/gu, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const markup = '<metadata class="beam-assemblies">' + safe + '</metadata>';
  const end = scene.lastIndexOf('</svg>');

  return end < 0
    ? scene.replace(/\/>$/, () => '>' + markup + '</svg>')
    : scene.slice(0, end) + markup + scene.slice(end);
}
