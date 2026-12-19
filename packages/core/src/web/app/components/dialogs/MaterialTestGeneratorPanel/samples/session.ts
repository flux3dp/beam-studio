import { create } from 'zustand';

import type { ReviewKey } from '@core/app/components/beambox/RightPanel/MaterialPicker/review';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { EngraveDpiOption } from '@core/app/constants/resolutions';
import { defaultEngraveDpiOptions } from '@core/app/constants/resolutions';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { isMobile } from '@core/app/stores/screenStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { getDocumentGeneration, isCapturePaused, subscribeDocumentSignals } from '@core/helpers/browserCopies/signals';
import { isFilled } from '@core/helpers/layer/check-cut-layer-fill';
import { getConfigKeys, getData, resolvePresetConfig } from '@core/helpers/layer/layer-config-helper';

import type { SvgInfo } from '../generateSvgInfo';
import type { TableSetting } from '../TableSetting';

import { artworkNodes, captureArtwork, captureGeometry, layerSignature } from './geometry';

export type Operation = 'cut' | 'engrave';
export type Axis = 'power' | 'repeat' | 'speed';
export type Values = Record<ReviewKey, number>;

export interface Block {
  layer: SVGGElement;
  rect: Element;
}

export interface Preview {
  blocks: Block[];
  frame: SVGGElement;
  info: SVGGElement;
  svgInfos: SvgInfo[];
}

export interface SampleGrid {
  canvas: string;
  cells: Array<Block & { values: Values }>;
  dpi: EngraveDpiOption;
  frame: SVGGElement;
  height: number;
  isCurrent: () => boolean;
  operation: Operation;
  target: ReturnType<typeof captureTarget>;
  width: number;
  x: Axis;
  y: Axis;
}

const laser = LayerModule.LASER_UNIVERSAL;
const generated = new WeakSet<SVGGElement>();

export const useSampleGrids = create<Record<string, SampleGrid>>(() => ({}));

subscribeDocumentSignals(({ type }) => {
  if (type === 'replaced') useSampleGrids.setState({}, true);
});

export const supportsSamples = (state: ReturnType<typeof useDocumentStore.getState>) =>
  state.workarea === 'fbm1' && !state.rotary_mode && !state['enable-diode'] && !state.borderless;

export const readValues = (layer: SVGGElement): Values =>
  Object.fromEntries(getConfigKeys(laser).map((key) => [key, getData(layer, key)])) as Values;

const standardLayer = (layer: SVGGElement) =>
  getData(layer, 'module') === laser && getData(layer, 'diode') === 0 && !getData(layer, 'fullcolor');

const captureTarget = () => {
  const names = layerManager.getSelectedLayers();

  if (names.length !== 1) return null;

  const layer = layerManager.getLayerByName(names[0]);
  const group = layer?.getGroup();

  if (
    !layer ||
    !group ||
    generated.has(group) ||
    !standardLayer(group) ||
    group.getAttribute('display') === 'none' ||
    group.getAttribute('data-lock') === 'true' ||
    group.matches('[data-ref="1"],[data-ref="true"],[data-repeat="0"],[data-text-guide-layer]')
  ) {
    return null;
  }

  return {
    artworkUnchanged: captureArtwork(group),
    dpi: getData(group, 'dpi'),
    group,
    name: layer.getDisplayName(),
    original: names[0],
    preset: getData(group, 'configName'),
    signature: layerSignature(group),
    values: readValues(group),
  };
};

// Only unambiguous, single-process vector layers can receive settings. Reject unknown descendants,
// including imported images, symbols, clipping and hidden artwork.
const matchesOperation = (group: SVGGElement, operation: Operation): boolean => {
  const nodes = [group, ...artworkNodes(group)];
  let hasArtwork = false;

  for (const node of nodes) {
    const style = window.getComputedStyle(node);
    const clip = style.clipPath || node.style.clipPath || node.getAttribute('clip-path');
    const workareaClip = node === group && node.matches('g.layer') && clip?.replaceAll('"', '') === 'url(#scene_mask)';

    if (
      style.visibility !== 'visible' ||
      style.display === 'none' ||
      Number(style.opacity) <= 0 ||
      node.matches('[mask],[data-lock="true"],.lock') ||
      (clip && clip !== 'none' && !workareaClip) ||
      [style.maskImage, node.style.mask].some((value) => value && value !== 'none')
    ) {
      return false;
    }

    if (node.localName === 'g') continue;

    if (node.matches('text,tspan') && !node.textContent?.trim()) continue;

    if (!node.matches('rect,ellipse,circle,line,polyline,polygon,path,text,tspan')) return false;

    // A Beam fill retains its outline. The editor treats it as an engraving, not a second cut.
    const fill = node.localName !== 'line' && isFilled(node, style);
    const stroke =
      style.stroke !== 'none' &&
      style.stroke !== 'transparent' &&
      !/^rgba\(.+,\s*0\)$/.test(style.stroke) &&
      Number(style.strokeOpacity) > 0 &&
      Number.parseFloat(style.strokeWidth) > 0;

    if (operation === 'engrave' ? !fill : fill || !stroke) return false;

    hasArtwork = true;
  }

  return hasArtwork;
};

export const targetFor = ({ dpi, operation, target }: SampleGrid, values: Values) => {
  if (!target) return null;

  const { group, original, signature } = target;
  const resolved = resolvePresetConfig(values, { dpi, module: laser });

  if (
    !group.isConnected ||
    layerManager.getLayerElementByName(original) !== group ||
    group.querySelector('title')?.textContent !== original ||
    layerSignature(group) !== signature ||
    !target.artworkUnchanged() ||
    dpi !== target.dpi ||
    getData(group, 'dpi') !== dpi ||
    !matchesOperation(group, operation) ||
    Object.keys(resolved).length !== Object.keys(values).length ||
    Object.entries(values).some(([key, value]) => resolved[key as ReviewKey] !== value)
  ) {
    return null;
  }

  return target;
};

export const captureOrigin = () => {
  const state = useDocumentStore.getState();
  const root = document.querySelector<SVGSVGElement>('svg#svgcontent');

  if (!supportsSamples(state) || isMobile() || !root) return null;

  const generation = getDocumentGeneration();
  const canvas = layerManager.getActiveCanvasId();
  const autofocus = state['enable-autofocus'];

  return {
    canvas,
    isCurrent: () => {
      const now = useDocumentStore.getState();

      return (
        !isCapturePaused() &&
        supportsSamples(now) &&
        now['enable-autofocus'] === autofocus &&
        generation === getDocumentGeneration() &&
        root === document.querySelector('svg#svgcontent') &&
        canvas === layerManager.getActiveCanvasId()
      );
    },
    previous: Boolean(useSampleGrids.getState()[canvas]?.frame.isConnected),
    root,
    target: captureTarget(),
  };
};

const axes = ['strength', 'speed', 'repeat'] as const;
const asKey = (axis: (typeof axes)[number]): Axis => (axis === 'strength' ? 'power' : axis);

export const publishGrid = (
  origin: NonNullable<ReturnType<typeof captureOrigin>>,
  { blocks, frame, info, svgInfos }: Preview,
  width: number,
  table: TableSetting,
  operation: Operation,
): boolean => {
  if (!origin.isCurrent()) return false;

  const { canvas, root, target } = origin;
  const layers = [frame, info, ...blocks.map(({ layer }) => layer)];

  layers.forEach((layer) => generated.add(layer));

  // A new import retires the earlier comparison even when this grid cannot be verified.
  const grids = { ...useSampleGrids.getState() };

  delete grids[canvas];
  useSampleGrids.setState(grids, true);

  const horizontal = axes.find((axis) => table[axis]?.selected === 1);
  const vertical = axes.find((axis) => table[axis]?.selected === 0);
  const height = blocks.length / width;
  const dpi = getData(frame, 'dpi');

  if (
    !horizontal ||
    !vertical ||
    !dpi ||
    !defaultEngraveDpiOptions.includes(dpi) ||
    !Number.isInteger(height) ||
    blocks.length !== svgInfos.length ||
    blocks.length === 0 ||
    info.querySelectorAll('text').length !== width + height + 2 ||
    frame.querySelectorAll('rect').length !== 1
  ) {
    return false;
  }

  const x = asKey(horizontal);
  const y = asKey(vertical);
  const { maxSpeed, minSpeed } = getWorkarea('fbm1');
  const cells = blocks.map((block) => ({ ...block, values: readValues(block.layer) }));

  if (
    cells.some(({ layer, rect, values }, index) => {
      const { power, repeat, speed } = values;

      return (
        !standardLayer(layer) ||
        getData(layer, 'dpi') !== dpi ||
        rect.parentNode !== layer ||
        layer.querySelectorAll('rect').length !== 1 ||
        !Object.values(values).every(Number.isFinite) ||
        power < 1 ||
        power > 100 ||
        speed < minSpeed ||
        speed > maxSpeed ||
        !Number.isInteger(repeat) ||
        repeat < 1 ||
        repeat > 100 ||
        values[x] !== svgInfos[index][horizontal] ||
        values[y] !== svgInfos[index][vertical]
      );
    })
  ) {
    return false;
  }

  const unchanged = captureGeometry(root, layers);
  const grid: SampleGrid = {
    canvas,
    cells,
    dpi,
    frame,
    height,
    isCurrent: () => {
      try {
        return useSampleGrids.getState()[canvas] === grid && origin.isCurrent() && unchanged();
      } catch {
        return false;
      }
    },
    operation,
    target: target && matchesOperation(target.group, operation) ? target : null,
    width,
    x,
    y,
  };

  useSampleGrids.setState({ [canvas]: grid });

  return true;
};
