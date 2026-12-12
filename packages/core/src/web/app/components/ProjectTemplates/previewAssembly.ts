import { gunzip, isGzip, readBundledAsset, sha256Hex } from '@core/helpers/projectTemplates/assets';
import { loadAssembly } from '@core/helpers/projectTemplates/loadAssembly';
import type { CatalogEntry } from '@core/helpers/projectTemplates/types';

const noop = () => {};

/** Build a detached, read-only assembly. Never import the template into the active document. */
export async function previewAssembly(
  canvas: HTMLCanvasElement,
  { item, variant }: Extract<CatalogEntry, { kind: 'template' }>,
  title: string,
  signal: AbortSignal,
) {
  const [bytes, { withAssembly }, { catalogFor }, { projectFor }, { createView }] = await Promise.all([
    readBundledAsset(variant.scene),
    loadAssembly(),
    import('@core/app/components/beambox/PathPreview/AssemblyLab/catalog'),
    import('@core/app/components/beambox/PathPreview/AssemblyLab/project'),
    import('@core/app/components/beambox/PathPreview/AssemblyLab/view'),
  ]);

  signal.throwIfAborted();

  const scene = isGzip(bytes) ? await gunzip(bytes) : bytes;

  if ((await sha256Hex(scene)) !== variant.checksum) throw new Error('Stale template preview');

  signal.throwIfAborted();

  const drawing = withAssembly(new TextDecoder().decode(scene), item.id, variant.checksum, title);
  const root = new DOMParser().parseFromString(drawing, 'image/svg+xml').documentElement;
  const ids = Array.from(root.querySelectorAll('g.layer'), (layer) => layer.getAttribute('data-canvas-id') || 'c0');
  const parts = await catalogFor(root, [...new Set(ids)], signal);
  const [assembly] = projectFor(parts, '', title).assemblies;

  signal.throwIfAborted();

  if (!assembly.kitId || assembly.instances.length !== parts.length) throw new Error('Incomplete template assembly');

  const view = createView(canvas);

  try {
    view.update({
      assembly,
      conflicts: new Set(),
      focus: null,
      library: new Map(parts.map((part) => [part.id, part])),
      onAnchor: noop,
      onCommit: noop,
      onPick: noop,
      onSelect: noop,
      readOnly: true,
      selected: '',
      snap: false,
      tool: 'move',
    });
    view.fit();

    return view.dispose;
  } catch (error) {
    view.dispose();
    throw error;
  }
}
