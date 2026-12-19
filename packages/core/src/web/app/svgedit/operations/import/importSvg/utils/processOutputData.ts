import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { fullColorModules } from '@core/app/constants/layer-module/layer-modules';
import { normalizeDividedDashes } from '@core/app/svgedit/dashes/importDashes';
import { setGroupIds } from '@core/app/svgedit/group/crossLayerGroup';
import selectionManager from '@core/app/svgedit/selection';
import { getSVGAsync, getSVGEdit } from '@core/helpers/svg-editor-helper';
import type { TextPlacement } from '@core/helpers/svg-preprocessing/editableText';
import type { Parts, SvgPart } from '@core/helpers/svg-preprocessing/preprocess';
import fileSystem from '@core/implementations/fileSystem';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { ImportType } from '@core/interfaces/ImportSvg';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import importSvgString from '../../importSvgString';
import { captureImportDestination } from '../../vectorImport/destination';
import { normalizeDividedBackground } from '../../vectorImport/svgViewport';

import { insertGuideSource, insertText } from './insertText';
import { collectSourceGroups } from './sourceGroups';
import { takeGuideSources } from './textGuideSources';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const getBasename = (path: string) => path.match(/(.+)[/\\].+/)?.[1] ?? '';

export function preprocessSvgString(rawSvgString: string, type: ImportType, filePath?: string): string {
  let svgString = rawSvgString;

  if (!['color', 'layer'].includes(type)) {
    svgString = svgString.replace(/<svg[^>]*>/, (svgTagString) =>
      svgTagString.replace(/"([^"]*)pt"/g, (_, valWithoutPt) => `"${valWithoutPt}"`),
    );
  }

  // 'path' is non-standard for Blob.
  // If 'blob' is a File object, 'blob.name' (the filename) might be available.
  // If 'blob.path' is crucial and comes from a specific environment or custom type,
  // For now, we'll keep the logic but isolate it.
  if (filePath) {
    const basePath = getBasename(filePath); // Assuming getBasename is reliable

    svgString = svgString.replace('xlink:href="../', `xlink:href="${basePath}/../`);
    svgString = svgString.replace('xlink:href="./', `xlink:href="${basePath}/`);
  }

  if (!['color', 'layer'].includes(type)) {
    svgString = svgString.replace(/<image[^>]*>[^<]*<[^/]*\/image>/g, () => '');
    svgString = svgString.replace(/<image[^>]*>/g, () => '');
  }

  return svgString
    .replace(/fill(: ?#(fff(fff)?|FFF(FFF)?));/g, 'fill: none;')
    .replace(/fill= ?"#(fff(fff)?|FFF(FFF))"/g, 'fill="none"');
}

export async function processOutputData(
  outputData: Parts,
  blob: Blob,
  elementOptions: { parentCmd: IBatchCommand; targetModule: LayerModuleType; type: ImportType },
  importType: ImportType,
): Promise<SVGElement[]> {
  const { isCurrent } = captureImportDestination();
  const divided = ['color', 'layer', 'nolayer'].includes(importType);
  const parts: Array<{ input: SvgPart; layerName?: string }> = [];

  if (importType === 'layer') {
    for (const name of Object.keys(outputData)) {
      const input = outputData[name];

      if (name !== 'bitmap' && name !== 'bitmapOffset' && input) {
        parts.push({ input, layerName: name === 'nolayer' ? undefined : name });
      }
    }
    parts.sort((a, b) => (a.input.layerOrder ?? 0) - (b.input.layerOrder ?? 0));
  } else if (divided) {
    if (outputData.strokes) parts.push({ input: outputData.strokes });

    if (outputData.colors) parts.push({ input: outputData.colors });
  } else {
    parts.push({ input: blob });
  }

  // Resolve every part's dash geometry before inserting the first layer. An unrepresentable
  // pattern in a later layer must leave the document and its undo history intact.
  const prepared: Array<{ grouped?: boolean; layerName?: string; source: Document; texts?: TextPlacement[] }> = [];

  let strokes: Element | undefined;
  let marked = false;

  for (const { input, layerName } of parts) {
    const xml = preprocessSvgString(
      await input.text(),
      importType,
      input instanceof File ? fileSystem.getPathForFile(input) : undefined,
    );
    const source = getSVGEdit().utilities.text2xml(xml) as Document;

    if (source.documentElement.localName !== 'svg' || source.querySelector('parsererror')) {
      throw new Error('Invalid divided SVG');
    }

    if (divided) {
      normalizeDividedBackground(source.documentElement, strokes);

      if (importType !== 'layer' && input === outputData.strokes) strokes = source.documentElement;
    }

    if (divided && !fullColorModules.has(elementOptions.targetModule) && xml.includes('stroke-dasharray')) {
      normalizeDividedDashes(source.documentElement);
    }

    if (divided && xml.includes('data-guide-index=')) marked = true;

    prepared.push({ grouped: importType === 'color' && input.grouped, layerName, source, texts: input.texts });
  }

  const elements: SVGElement[] = [];

  if (!isCurrent()) return [];

  const sourceGroups = importType === 'color' ? collectSourceGroups(prepared) : undefined;
  const sources = marked
    ? takeGuideSources(prepared, !fullColorModules.has(elementOptions.targetModule), sourceGroups)
    : null;
  const ids = new Map<number, string>();
  const links: Array<{ element: SVGElement; index: number }> = [];

  if (prepared.length || outputData.bitmap?.size) selectionManager.clearSelection();

  for (const { layerName, source, texts } of prepared) {
    // A later part may still be destined for the default layer and its existing settings.
    const imported = await importSvgString(source, {
      ...elementOptions,
      layerName,
      removeDefaultLayer: false,
      sourceGroups,
    });

    if (!isCurrent()) return [];

    // Keep the serializer's attribute cleanup local to the new placements. Serializing
    // the whole live drawing after each part also modified unrelated artwork.
    for (const element of imported) {
      svgCanvas.cleanupElement(element);
      elements.push(element);
    }

    const options = { ...elementOptions, layerName };

    for (const guide of sources?.get(source) ?? []) {
      const path = insertGuideSource(guide, options);

      if (guide.groups) setGroupIds(path, guide.groups);

      ids.set(guide.index, path.id);
      elements.push(path);
    }

    for (const placement of texts ?? []) {
      const element = insertText(placement, options);
      const index = placement.guide?.index;
      const groups = sourceGroups?.get(placement);

      if (groups) setGroupIds(element, groups);

      if (index !== undefined) links.push({ element, index });

      elements.push(element);
    }
  }

  // A source can follow its labels, including across layer and color parts.
  for (const { element, index } of links) {
    const id = ids.get(index);

    if (id) element.querySelector('path')?.setAttribute('data-text-guide', id);
  }

  return elements.filter(Boolean);
}
