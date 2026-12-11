import { useDocumentStore } from '@core/app/stores/documentStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { getData } from '@core/helpers/layer/layer-config-helper';
import type { ConfigKey } from '@core/interfaces/ILayerConfig';

import type { StarterPack } from '../types';

import { hrefOf, matchesPicture, SIZE_TOLERANCE } from './starterAsset';

/**
 * The raster starter as the canvas holds it after the import (PRD §8 "Document and attempt"): its
 * position, which the operator may change, and a signature of everything else that reaches the job.
 */
export interface StarterScene {
  /** where the image sits, scene units: moving it is the one change the guide expects */
  position: { x: number; y: number };
  /** the image, its layer's output settings and the document modes; equal means the same job */
  signature: string;
}

/** the layer settings that change the engraving (read through getData, so a written default is no change) */
const OUTPUT_KEYS = [
  'module',
  'power',
  'speed',
  'minPower',
  'repeat',
  'height',
  'zStep',
  'focus',
  'focusStep',
  'dpi',
  'halftone',
  'biDirectional',
  'crossHatch',
  'fillInterval',
  'fillAngle',
  'airAssist',
  'diode',
] as const satisfies ReadonlyArray<ConfigKey>;

/** the document modes that change where or how the job runs */
const DOCUMENT_KEYS = [
  'workarea',
  'rotary_mode',
  'pass-through',
  'auto-feeder',
  'borderless',
  'inner-engraving',
  'enable-job-origin',
  'enable-diode',
  'enable-autofocus',
] as const;

/** The starter's layer and its one image, or null when the scene holds anything else */
const findStarter = (pack: StarterPack): null | { image: Element; layer: SVGGElement } => {
  const layers = layerManager.getAllLayers();

  if (layers.length !== pack.layers.length || pack.layers.length !== 1) return null;

  const [layer] = layers;

  // its name does not change the job (and is the user's language on the canvas): not compared
  if (!layer.isVisible()) return null;

  const group = layer.getGroup();
  const content = Array.from(group.children).filter((child) => !['filter', 'title'].includes(child.tagName));

  if (content.length !== 1 || content[0].tagName !== 'image') return null;

  return { image: content[0], layer: group };
};

/**
 * The current scene of a raster starter, or null when the canvas no longer holds exactly its one
 * visible layer with one image. Synchronous, so it can be compared on every committed edit.
 */
export const readStarterScene = (pack: StarterPack): null | StarterScene => {
  const starter = findStarter(pack);

  if (!starter) return null;

  const { image, layer } = starter;
  const documentState = useDocumentStore.getState();

  return {
    position: { x: Number(image.getAttribute('x')), y: Number(image.getAttribute('y')) },
    signature: JSON.stringify({
      document: DOCUMENT_KEYS.map((key) => documentState[key] ?? null),
      image: [
        hrefOf(image),
        Number(image.getAttribute('width')).toFixed(2),
        Number(image.getAttribute('height')).toFixed(2),
        image.getAttribute('transform') ?? '',
        image.getAttribute('data-shading'),
        image.getAttribute('data-threshold'),
        image.getAttribute('data-fullcolor'),
      ],
      layer: OUTPUT_KEYS.map((key) => getData(layer, key) ?? null),
    }),
  };
};

/**
 * Checks the imported scene itself, not the file: the pack's model and no rotary, pass-through,
 * feeder, open-bottom, inner-engraving or job-origin mode; the one layer with the reviewed module
 * and settings; the image untransformed, at the reviewed size, still the pack's picture byte for
 * byte. Resolves the scene to keep as the attempt's baseline, or null.
 */
export const verifyStarterScene = async (pack: StarterPack): Promise<null | StarterScene> => {
  const { artwork, recipe } = pack;
  const starter = findStarter(pack);

  if (!artwork || !recipe || !starter) return null;

  const { image, layer } = starter;
  const documentState = useDocumentStore.getState();

  if (
    documentState.workarea !== pack.model ||
    documentState.rotary_mode ||
    documentState['pass-through'] ||
    documentState['auto-feeder'] ||
    documentState.borderless ||
    documentState['inner-engraving'] ||
    documentState['enable-job-origin']
  ) {
    return null;
  }

  if (
    getData(layer, 'module') !== recipe.module ||
    getData(layer, 'power') !== recipe.power ||
    getData(layer, 'speed') !== recipe.speed ||
    getData(layer, 'repeat') !== recipe.passes ||
    getData(layer, 'dpi') !== recipe.dpi
  ) {
    return null;
  }

  if (
    image.hasAttribute('transform') ||
    image.getAttribute('data-shading') !== String(recipe.shading) ||
    Math.abs(Number(image.getAttribute('width')) - artwork.sizeUnits) > SIZE_TOLERANCE ||
    Math.abs(Number(image.getAttribute('height')) - artwork.sizeUnits) > SIZE_TOLERANCE
  ) {
    return null;
  }

  if (!(await matchesPicture(hrefOf(image), artwork.picture))) return null;

  return readStarterScene(pack);
};

/** How the scene differs from the attempt's baseline: nothing, only the position, or the job itself */
export const compareStarterScene = (pack: StarterPack, baseline: StarterScene): 'job' | 'position' | 'same' => {
  const scene = readStarterScene(pack);

  if (!scene || scene.signature !== baseline.signature) return 'job';

  const { x, y } = baseline.position;

  return Math.abs(scene.position.x - x) > SIZE_TOLERANCE || Math.abs(scene.position.y - y) > SIZE_TOLERANCE
    ? 'position'
    : 'same';
};
