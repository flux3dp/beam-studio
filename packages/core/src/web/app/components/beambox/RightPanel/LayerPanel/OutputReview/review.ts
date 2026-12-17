import { createWorkareaCheck } from '@core/app/actions/beambox/export/GoButton/checkObjectsOutsideWorkarea';
import { childElements, getTempGroupMembers, toArtwork } from '@core/app/components/ObjectList/projection';
import {
  laserModules,
  LayerModule,
  type LayerModuleType,
  printingModules,
} from '@core/app/constants/layer-module/layer-modules';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useCurveEngravingStore } from '@core/app/stores/curveEngravingStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { filterCanvasLayers } from '@core/app/svgedit/canvases/scope';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { getCutLayerWarnings } from '@core/helpers/layer/check-cut-layer-fill';
import { getData, isPromarkUV } from '@core/helpers/layer/layer-config-helper';
import { UV_FREQUENCY_LIMIT, uvFrequencyToPower } from '@core/helpers/layer/uvPowerFrequency';

type Reason = 'empty' | 'hidden' | 'invalid' | 'reference' | 'selection' | 'unsupported' | 'zero_pass' | 'zero_power';

export interface ReviewRow {
  group: SVGGElement;
  locked: boolean;
  missingVectors: boolean;
  name: string;
  outside: Element[];
  partial: boolean;
  power?: number;
  reasons: Reason[];
  repeat?: number;
  speed?: number;
  status: 'excluded' | 'expected' | 'unknown';
}

const hidden = (element: SVGElement): boolean =>
  (element.style.display || element.getAttribute('display')) === 'none' ||
  ['collapse', 'hidden'].includes(element.style.visibility || element.getAttribute('visibility') || '') ||
  Number.parseFloat(element.style.opacity || element.getAttribute('opacity') || '1') <= 0;

const hasArtwork = (element: Element): boolean => {
  const artwork = toArtwork(element);

  if (!artwork || hidden(artwork) || (element !== artwork && hidden(element as SVGElement))) return false;

  if (artwork.matches('g, a')) return Array.from(artwork.children).some(hasArtwork);

  if (artwork.localName === 'text') return Boolean(artwork.textContent?.trim());

  return true;
};

// getBBox temporarily fills blank text lines to measure them. Never let that write to the drawing.
const needsTextPlaceholder = (element: Element): boolean => {
  const text = element.matches('g[data-textpath-g]') ? element.querySelector(':scope > text[data-textpath]') : element;

  return (
    text?.localName === 'text' && (!text.textContent || Array.from(text.children).some((line) => !line.textContent))
  );
};

const finite = (value?: number): number | undefined => (Number.isFinite(value) ? value : undefined);

const readSettings = (row: ReviewRow, selection: 'known' | 'none' | 'unknown', modules: LayerModuleType[]) => {
  const { group, reasons } = row;
  const module = getData(group, 'module');
  const laser = module !== undefined && laserModules.has(module) && !getData(group, 'fullcolor');
  const ref = group.getAttribute('data-ref');
  const { workarea } = useDocumentStore.getState();
  const area = getWorkarea(workarea);
  const maxSpeed = Math.min(
    area.maxSpeed,
    useCurveEngravingStore.getState().hasData ? (area.curveSpeedLimit?.x ?? Infinity) : Infinity,
    module === LayerModule.LASER_1064 && workarea === 'fbm2' ? 150 : Infinity,
  );

  if (laser) {
    if (isPromarkUV()) {
      const frequency = finite(getData(group, 'frequency'));

      // Conversion clamps the endpoints. An invalid frequency has no verified power.
      if (frequency !== undefined && frequency >= UV_FREQUENCY_LIMIT.min && frequency <= UV_FREQUENCY_LIMIT.max) {
        row.power = Math.round(uvFrequencyToPower(frequency) * 10) / 10;
      }
    } else {
      row.power = finite(getData(group, 'power'));
    }
  }

  if (laser || (module !== undefined && printingModules.has(module))) {
    row.speed = finite(getData(group, 'speed', true));
  }

  row.repeat = finite(getData(group, 'repeat'));

  if (hidden(group)) reasons.push('hidden');

  if (getData(group, 'ref')) reasons.push('reference');

  if (row.repeat === 0) reasons.push('zero_pass');

  if (selection === 'none' && !Array.from(group.children).some(hasArtwork)) reasons.push('empty');

  if (reasons.length) {
    row.status = 'excluded';

    return;
  }

  // Only "1" is the layer config's reference flag. Some legacy readers also treat "true"
  // as a reference, so an ambiguous marker cannot be predicted here.
  if (selection === 'unknown') {
    reasons.push('selection');
  } else if (!laser || !modules.includes(module)) {
    reasons.push('unsupported');
  } else if (
    (ref !== null && ref !== '0' && ref !== 'false') ||
    row.repeat === undefined ||
    !Number.isInteger(row.repeat) ||
    row.repeat < 0 ||
    row.repeat > (area.maxRepeat ?? 100) ||
    row.power === undefined ||
    row.power < 0 ||
    row.power > 100 ||
    row.speed === undefined ||
    row.speed <= 0 ||
    row.speed < area.minSpeed ||
    row.speed > maxSpeed
  ) {
    reasons.push('invalid');
  } else if (row.power === 0) {
    reasons.push('zero_power');
  } else {
    row.status = 'expected';

    if (selection === 'known') reasons.push('selection');
  }
};

/** Yields between layers and inside large ones. The caller can abandon any stale iterator. */
export function* reviewLayers(root: Element, modules: LayerModuleType[]): Generator<void, ReviewRow[]> {
  const groups = filterCanvasLayers(
    childElements(root).filter((elem): elem is SVGGElement => elem.matches('g.layer')),
  ).reverse();
  const names = groups.map((group) => group.querySelector('title')?.textContent ?? '');
  const selected = new Set(
    getTempGroupMembers(root)
      .filter(hasArtwork)
      .map((elem) => elem.getAttribute('data-original-layer')),
  );
  const unresolved = [...selected].some((name) => !name || !names.includes(name));
  const rows: ReviewRow[] = [];

  for (const [index, group] of groups.entries()) {
    const name = names[index];
    const row: ReviewRow = {
      group,
      locked: group.getAttribute('data-lock') === 'true',
      missingVectors: false,
      name: toDisplayLayerName(name),
      outside: [],
      partial: false,
      reasons: [],
      status: 'unknown',
    };

    rows.push(row);
    try {
      readSettings(row, unresolved ? 'unknown' : selected.has(name) ? 'known' : 'none', modules);

      if (row.status === 'expected') {
        const check = createWorkareaCheck(group);
        let count = 0;

        for (const element of group.children) {
          count += 1;

          if (count % 128 === 0) yield;

          if (!hasArtwork(element)) continue;

          try {
            const result = needsTextPlaceholder(element) ? 'unknown' : check(element);

            if (result === 'outside') row.outside.push(element);

            if (result === 'unknown') row.partial = true;
          } catch {
            // A broken transform must not hide later off-bed objects on this layer.
            row.partial = true;
          }
        }

        // Selected shapes live outside the layer. Remaining objects still have checkable bounds,
        // but the complete set of cutting strokes is only known after deselection.
        if (!selected.has(name)) row.missingVectors = getCutLayerWarnings([group]).missingVectors.length > 0;
      }
    } catch {
      row.partial = true;
    }

    yield;
  }

  return rows;
}
