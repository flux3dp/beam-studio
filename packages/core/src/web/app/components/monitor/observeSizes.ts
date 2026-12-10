/** Measure before paint and again when the container or its natural-width contents resize. */
export default function observeSizes(measure: () => void, ...elements: Element[]): () => void {
  measure();

  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);

  elements.forEach((element) => observer?.observe(element));

  return () => observer?.disconnect();
}
