import NS from '@core/app/constants/namespaces';
import { getCanvasRecords, hasCanvasContent, writeCanvasRecords } from '@core/app/svgedit/canvases/canvasManager';
import { setCommandCanvasNavigation } from '@core/app/svgedit/canvases/historyCanvas';
import { generateCanvasId, getNextCanvasName } from '@core/app/svgedit/canvases/registry';
import { BatchCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager, { formatDefaultCanvasName } from '@core/app/svgedit/layer/layerManager';
import { getSymbolDefsOnLayers } from '@core/app/svgedit/symbolDef/layerOps';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { getRotationAngle } from '@core/app/svgedit/transform/rotation';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import i18n from '@core/helpers/i18n';

import { type BeamDesign, createBeamInserter } from './beam';
import { artworkOf } from './beamArtwork';
import { type DesignGeometry, type DesignPlacement, measureDesign, withMeasurableLayers } from './layout';
import type { MultiFileOptions } from './types';

export interface Design {
  beam: boolean;
  file: File;
  source: BeamDesign;
}

// Measure only while attached. The outer group bypasses the editor's active-canvas mask,
// and is removed synchronously before painting or publishing any layers.
export function measureSource({ defs, layers }: BeamDesign, nesting: boolean): DesignGeometry {
  const group = document.createElementNS(NS.SVG, 'g');
  const definitions = document.createElementNS(NS.SVG, 'defs');

  group.setAttribute('visibility', 'hidden');
  definitions.append(...defs);
  group.append(definitions, ...layers);
  document.getElementById('svgcontent')!.appendChild(group);

  try {
    return measureDesign(layers.flatMap(artworkOf), nesting);
  } finally {
    group.remove();
    definitions.replaceChildren();
    group.replaceChildren();
  }
}

// Apply one rigid transform to the entire design. Moving each path after rotating it can
// absorb the translation into its local coordinates and scale it a second time. Keep a
// leading rotation about each object's new center so the editor can still edit its angle.
export function placeDesign(elements: SVGElement[], box: DesignGeometry, placement: DesignPlacement): void {
  const { rotation, x, y } = placement;
  const { height, width } = box;
  const turnsSideways = rotation % 180 !== 0;
  const change = new DOMMatrix()
    .translate(x + (turnsSideways ? height : width) / 2, y + (turnsSideways ? width : height) / 2)
    .rotate(rotation)
    .translate(-box.x - width / 2, -box.y - height / 2);

  for (const element of elements) {
    const matrix = change.multiply(matrixToCanvas(element));
    const angle = (getRotationAngle(element) + rotation) % 360;
    let prefix = '';

    if (angle) {
      const rect = getBBox(element, { ignoreTransform: true });
      const center = matrix.transformPoint({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });

      prefix = `rotate(${angle} ${center.x} ${center.y}) `;
      matrix.preMultiplySelf(
        new DOMMatrix().translate(center.x, center.y).rotate(-angle).translate(-center.x, -center.y),
      );
    }

    const coefficients = [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f];

    if (!coefficients.every(Number.isFinite)) throw new Error('Invalid placement transform');

    if (matrix.isIdentity && !prefix) element.removeAttribute('transform');
    else element.setAttribute('transform', prefix + `matrix(${coefficients.join(' ')})`);
  }
}

const reserveCanvases = (pages: DesignPlacement[][], designs: Design[], separate: boolean, batch: BatchCommand) => {
  const previous = layerManager.getActiveCanvasId();
  const records = [...getCanvasRecords()];
  const start = records.findIndex(({ id }) => id === previous);
  const [layer] = layerManager.getAllLayers();
  const reuse =
    !hasCanvasContent(previous) &&
    layerManager.getNumLayers() === 1 &&
    layer.getDisplayName() === i18n.lang.beambox.right_panel.layer_panel.layer1 &&
    !getSymbolDefsOnLayers([layer.getName()]).length;
  const names = new Set(records.map(({ name }) => name));
  const ids = pages.map((page, index) => {
    const existing = reuse && index === 0;
    const id = existing ? previous : generateCanvasId(records.map((record) => record.id));
    const offset = start + index + (reuse ? 0 : 1);
    const current = existing ? records[start].name : '';
    let name = current || getNextCanvasName(names, formatDefaultCanvasName);

    if (separate && (!existing || current === formatDefaultCanvasName(start + 1))) {
      const design = designs[page[0].index];
      const base = (design.source.name || design.file.name)
        .replace(/\.(beam|svg|ai|dxf|pdf|png|jpe?g|webp|bmp)$/i, '')
        .trim();

      if (base) {
        name = base;
        for (let i = 2; names.has(name) && name !== current; i++) name = base + ' ' + i;
      }
    }

    records.splice(offset, existing ? 1 : 0, { id, name });
    names.add(name);

    return id;
  });

  writeCanvasRecords(records, batch);
  layerManager.resync(ids[0], { repairEmptyCanvases: false });

  // Resyncing a document with no layer at all would create an orphan fallback layer.
  if (reuse) layerManager.removeLayerByName(layer.getName(), { parentCmd: batch });

  return ids;
};

export function installDesigns(
  designs: Design[],
  geometry: DesignGeometry[],
  pages: DesignPlacement[][],
  options: MultiFileOptions,
): void {
  const previous = layerManager.getActiveCanvasId();
  const batch = new BatchCommand('Import Files');
  const separate = options.mode === 'separate';
  const sources = (beam: boolean) => designs.filter((design) => design.beam === beam).map(({ source }) => source);
  const insertBeam = createBeamInserter(sources(true), options.mergeBy);
  const insertArtwork = createBeamInserter(sources(false), 'name');

  try {
    const ids = reserveCanvases(pages, designs, separate, batch);

    pages.forEach((page, pageIndex) => {
      if (!layerManager.setActiveCanvas(ids[pageIndex])) throw new Error('Missing import canvas');

      // Source order determines both the layer stack and the winner of a name tie, independently of size.
      for (const placement of [...page].sort((a, b) => a.index - b.index)) {
        const { beam, source } = designs[placement.index];
        const insert = separate ? createBeamInserter([source], 'name') : beam ? insertBeam : insertArtwork;
        const elements = insert(source, batch);

        if (!elements.length) throw new Error('No importable artwork');

        if (!separate) {
          withMeasurableLayers(elements, () => placeDesign(elements, geometry[placement.index], placement));
        }
      }
    });
    layerManager.resync(ids[0]);
    setCommandCanvasNavigation(batch, previous, ids[0]);
  } catch (error) {
    batch.unapply();
    layerManager.resync(previous);

    throw error;
  }

  undoManager.addCommandToHistory(batch);
}
