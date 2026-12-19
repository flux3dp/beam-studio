import { CanvasElements } from '@core/app/constants/canvasElements';
import NS from '@core/app/constants/namespaces';
import { setHref } from '@core/app/svgedit/bitmapInstances/model';
import { getGroupCanvasId, readCanvasRegistry } from '@core/app/svgedit/canvases/registry';
import { remapGroupIds } from '@core/app/svgedit/group/crossLayerGroup';
import { formatDefaultCanvasName } from '@core/app/svgedit/layer/layerManager';
import { replaceIdsInCss } from '@core/app/svgedit/symbolDef/library/symbolFile';
import { getReferencedIds, replaceReferences } from '@core/app/svgedit/symbolDef/utils/references';
import { getHref } from '@core/app/svgedit/utils/href';
import { readBeamArtwork } from '@core/helpers/beam-file-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { prepareProjectLayers } from '../projectLayerPresentation';
import { stripActivity } from '../vectorImport/staticArtwork';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

export interface BeamDesign {
  defs: SVGElement[];
  layers: SVGGElement[];
  name: string;
}

const drawable = new Set<string>([...CanvasElements.visibleElems, 'circle', 'polyline', 'svg']);

export const artworkOf = (layer: Element): SVGElement[] =>
  Array.from(layer.children).filter((child): child is SVGElement => drawable.has(child.localName));

// Only keep the style rules of imported vector symbols, scoped to the symbol after renumbering.
// A stylesheet at the scene root, or one with imports or external URLs, could affect the editor.
const scopeStyles = (root: Element, ids: Map<string, string>) => {
  for (const style of root.querySelectorAll('style')) {
    const owner = style.closest('symbol')?.id;
    const css = replaceIdsInCss(style.textContent ?? '', ids);
    const rules = Array.from(css.matchAll(/([^{}]+)\{[^{}]*\}/g));
    const scoped = rules.every(([, selectors]) =>
      selectors.split(',').every((selector) => {
        const text = selector.trim();

        return (
          text.startsWith(`#${owner}`) &&
          !/[+~]/.test(text) &&
          /^(?:$|\s|:not\()/.test(text.slice(1 + (owner?.length ?? 0)))
        );
      }),
    );

    if (
      !owner ||
      !scoped ||
      /[@\\]|\/\*|url\(\s*(?!#)/i.test(css) ||
      rules
        .map(([rule]) => rule)
        .join('')
        .trim() !== css.trim()
    ) {
      style.remove();
    } else {
      style.textContent = css;
    }
  }
};

// The colour pass follows <use> recursively. Reject missing targets and cycles while detached,
// before a dangling fragment could accidentally resolve against a different project.
const checkUses = (roots: SVGElement[], targets: Map<string, Element>) => {
  const active = new Set<Element>();
  const done = new Set<Element>();
  const visit = (use: Element) => {
    if (done.has(use)) return;

    const href = getHref(use);
    const target = href?.startsWith('#') && targets.get(href.slice(1));

    if (!target || active.has(use)) throw new Error('Invalid BEAM use reference');

    active.add(use);

    if (target.localName === 'use') visit(target);

    target.querySelectorAll('use').forEach(visit);
    active.delete(use);
    done.add(use);
  };

  roots.forEach((root) => root.querySelectorAll('use').forEach(visit));
};

/** One id space per imported canvas, including its referenced symbols, paint, clips and text guides. */
const renewIds = ({ defs, layers }: BeamDesign) => {
  const roots = [...layers, ...defs];
  const targets = new Map<string, Element>();
  const ids = new Map<string, string>();

  for (const root of roots) {
    for (const el of [root, ...root.querySelectorAll('*')]) {
      // Imported symbols can repeat internal IDs. Keep references on the first element,
      // as getElementById would, but never leave a second copy with its old document ID.
      if (el.id && !targets.has(el.id)) {
        targets.set(el.id, el);
        ids.set(el.id, svgCanvas.getNextId());
      } else if (el.id || drawable.has(el.localName)) {
        el.id = svgCanvas.getNextId();
      }
    }
  }

  checkUses(roots, targets);

  // Even a broken clip, gradient or text guide must not point at the user's existing artwork.
  for (const root of roots) {
    for (const ref of getReferencedIds(root)) {
      if (!ids.has(ref)) ids.set(ref, svgCanvas.getNextId());
    }
  }

  // The image/vector switch relies on the suffix as well as the two linking attributes.
  for (const def of defs) {
    const origin = def.getAttribute('data-origin-symbol');

    if (origin && targets.has(origin) && def.id === `${origin}_image`) {
      ids.set(def.id, `${ids.get(origin)}_image`);
    }
  }

  for (const [oldId, node] of targets) node.id = ids.get(oldId)!;

  for (const root of roots) {
    replaceReferences(root, ids);
    scopeStyles(root, ids);
  }

  remapGroupIds(layers.flatMap(artworkOf));
};

// Follow dependencies transitively. Two source canvases may use the same symbol, yet be placed
// on different sheets or have different colour settings after merging.
const referencedDefs = (layers: SVGGElement[], owners: Map<string, SVGElement>): SVGElement[] => {
  const needed = new Set<SVGElement>();
  const references = new Set(layers.flatMap(getReferencedIds));

  for (const id of references) {
    const def = owners.get(id);

    if (!def || needed.has(def)) continue;

    needed.add(def);
    getReferencedIds(def).forEach((ref) => references.add(ref));
  }

  return Array.from(needed, (def) => document.importNode(def, true));
};

export const readBeamDesigns = async (file: File): Promise<BeamDesign[]> => {
  const { originals, project } = await readBeamArtwork(file);
  const root = project.documentElement;

  if (root.namespaceURI !== NS.SVG) throw new Error('Missing BEAM SVG namespace');

  stripActivity(project);
  for (const element of root.querySelectorAll<SVGElement>('image[href], use[href]')) {
    setHref(element, element.getAttribute('href')!);
  }

  const wireframes = root.querySelectorAll('use[data-wireframe="true"]');
  const dpi = root.getAttribute('data-engrave_dpi');

  prepareProjectLayers(root);
  svgCanvas.prepareSvg(project);
  wireframes.forEach((use) => use.setAttribute('data-wireframe', 'true'));
  originals.forEach((source, image) => image.setAttribute('origImage', source));

  // Some files persist a blob URL for the throwaway preview. Point uses back at its
  // original vector instead of keeping a blank image or loading an external URL.
  const stale = new Map<string, string>();

  for (const image of root.querySelectorAll('image')) {
    if (getHref(image)?.startsWith('data:image/')) continue;

    const preview = image.closest('symbol[data-origin-symbol]');
    const origin = preview?.getAttribute('data-origin-symbol');

    if (preview && origin) {
      stale.set(preview.id, origin);
      project.getElementById(origin)?.removeAttribute('data-image-symbol');
      preview.remove();
    } else {
      image.remove();
    }
  }

  for (const use of root.querySelectorAll('use')) {
    const source = stale.get(getHref(use)?.slice(1) ?? '');

    if (source) setHref(use, '#' + source);
  }

  const owners = new Map<string, SVGElement>();

  for (const def of root.querySelectorAll<SVGElement>(':scope > defs > *')) {
    if (def.id) owners.set(def.id, def);

    for (const child of def.querySelectorAll('[id]')) owners.set(child.id, def);
  }

  const layers = Array.from(root.querySelectorAll<SVGGElement>(':scope > g.layer'));
  const { canvases } = readCanvasRegistry(root, layers, formatDefaultCanvasName);
  const designs: BeamDesign[] = [];

  for (const canvas of canvases) {
    const groups = layers.filter(
      (layer) => getGroupCanvasId(layer, canvases[0].id) === canvas.id && artworkOf(layer).length,
    );

    if (!groups.length) continue;

    for (const layer of groups) {
      // The target layer supplies its own colour filter, clip and canvas membership.
      for (const child of Array.from(layer.children)) {
        if (child.localName !== 'title' && !drawable.has(child.localName)) child.remove();
      }

      // A custom clip belongs to this design. Carry it through placement and id
      // remapping with the artwork, independently of the target layer's bed clip.
      const clip = layer.getAttribute('clip-path')?.replaceAll(/["']/g, '').trim();

      if (clip && /^url\(#[^()\s]+\)$/.test(clip) && clip !== 'url(#scene_mask)') {
        const group = project.createElementNS(NS.SVG, 'g');

        group.setAttribute('clip-path', clip);
        for (const child of artworkOf(layer)) group.appendChild(child);

        layer.appendChild(group);
      }

      layer.removeAttribute('clip-path');

      const transform = layer.getAttribute('transform');

      if (transform) {
        for (const elem of artworkOf(layer)) {
          elem.setAttribute('transform', `${transform} ${elem.getAttribute('transform') ?? ''}`.trim());
        }
        layer.removeAttribute('transform');
      }

      if (dpi && !layer.hasAttribute('data-dpi')) layer.setAttribute('data-dpi', dpi);
    }

    const design = {
      defs: referencedDefs(groups, owners),
      layers: groups.map((group) => document.importNode(group, true)),
      name: canvases.length > 1 ? `${file.name} · ${canvas.name}` : file.name,
    };

    renewIds(design);
    designs.push(design);
  }

  if (!designs.length) throw new Error('No artwork in BEAM project');

  return designs;
};
