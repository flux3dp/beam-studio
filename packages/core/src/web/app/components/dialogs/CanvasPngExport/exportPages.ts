import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import type { CanvasRecord } from '@core/app/svgedit/canvases/constants';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { isSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import { getReferencedIds } from '@core/app/svgedit/symbolDef/utils/references';
import workareaManager from '@core/app/svgedit/workarea';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import { getDefaultFileName } from '@core/helpers/file/export/utils/common';
import i18n from '@core/helpers/i18n';
import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';
import { buildWebFontFaceCss } from '@core/helpers/image/webFontFaceCss';
import isWeb from '@core/helpers/is-web';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import { hasVariableText } from '@core/helpers/variableText';
import dialog from '@core/implementations/dialog';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { buildArchive } from './archive';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

export const snapshot = () => {
  const { activeCanvasId, canvases } = useCanvasesStore.getState();
  const generation = getDocumentGeneration();
  const root = document.getElementById('svgcontent');
  const { version } = useHistoryStore.getState();
  const { height, width } = workareaManager;

  const valid = () => {
    const current = useCanvasesStore.getState();

    return (
      !isSymbolEditing() &&
      root?.isConnected &&
      generation === getDocumentGeneration() &&
      root === document.getElementById('svgcontent') &&
      version === useHistoryStore.getState().version &&
      height === workareaManager.height &&
      width === workareaManager.width &&
      current.activeCanvasId === activeCanvasId &&
      current.canvases.length === canvases.length &&
      current.canvases.every(({ id, name }, i) => id === canvases[i].id && name === canvases[i].name)
    );
  };

  return { activeCanvasId, canvases, height, root, valid, width };
};

// The normal PNG exporter temporarily swaps preview symbols on the editing surface.
// Resolve the same references on the detached output to preserve multi-selection and history.
function preparePage(svg: string) {
  const hasUses = svg.includes('<use');

  if (!hasUses && !svg.includes('data-vt-type')) return svg;

  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');

  if (doc.querySelector('parsererror')) throw new Error('Invalid SVG');

  // Serialize on the detached page. Follow only referenced definitions,
  // including uses inside a clip path, pattern or original preview symbol.
  const scopes = new Set(
    Array.from(doc.documentElement.children).filter((node) => !node.matches('defs,symbol,[display="none"]')),
  );
  const hasPaintReferences = hasUses && svg.includes('url(');

  for (const root of scopes) {
    if (hasVariableText({ root })) throw new Error(i18n.lang.topbar.menu.export_canvases_variable);

    if (!hasUses) continue;

    if (hasPaintReferences) {
      for (const id of getReferencedIds(root)) {
        const definition = doc.getElementById(id);

        if (definition) scopes.add(definition);
      }
    }

    const uses: Element[] = Array.from(root.querySelectorAll('use'));

    if (root.matches('use')) uses.push(root);

    for (const use of uses) {
      if (use.closest('[display="none"]')) continue;

      const href = use.getAttribute('href') ?? use.getAttribute('xlink:href');

      if (!href?.startsWith('#')) continue;

      const target = doc.getElementById(href.slice(1));

      if (!target) throw new Error('Unresolved canvas reference');

      const origin =
        target.getAttribute('data-origin-symbol') ??
        document.getElementById(href.slice(1))?.getAttribute('data-origin-symbol');
      const original = origin ? doc.getElementById(origin) : target;

      if (!original) throw new Error('Missing original symbol');

      scopes.add(original);

      if (!origin) continue;

      if (use.hasAttribute('xlink:href')) {
        use.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#' + origin);
      }

      if (use.hasAttribute('href')) use.setAttribute('href', '#' + origin);
    }
  }

  if (!hasUses) return svg;

  return new XMLSerializer().serializeToString(doc);
}

export async function exportPages(
  source: ReturnType<typeof snapshot>,
  selected: ReadonlySet<string>,
  onProgress: (current: number, page: CanvasRecord) => void,
  signal: AbortSignal,
) {
  const lang = i18n.lang.topbar.menu;
  const { height, root, width } = source;
  const check = () => {
    signal.throwIfAborted();

    if (!source.valid()) throw new Error(lang.export_canvases_changed);
  };

  check();

  const fonts = await buildWebFontFaceCss([root!]);
  let count = 0;
  const blob = await buildArchive(source.canvases, selected, async (page) => {
    check();
    onProgress(++count, page);

    if (!layerManager.getCanvasLayers(page.id).length) throw new Error(lang.export_canvases_changed);

    const svg = preparePage(svgCanvas.getSvgString({ canvasId: page.id, keepEditing: true }));
    const output = svg.replace(/<svg[^>]*>/, (tag) => tag + fonts);
    const canvas = await svgStringToCanvas(output, width, height);

    try {
      check();

      const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

      if (!png) throw new Error('PNG encoding failed');

      return await png.arrayBuffer();
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  });

  check();

  const saved = await dialog.writeFileDialog(
    () => {
      check();

      return blob;
    },
    lang.export_canvases,
    getDefaultFileName() + '.zip',
    [{ extensions: ['zip'], name: 'ZIP' }],
  );

  return isWeb() || saved !== null;
}
