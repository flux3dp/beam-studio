import React, { useState } from 'react';

import GeneratorIcons from '@core/app/icons/generator/GeneratorIcons';

import { LayerIcon } from './Projects/layers';
import type { LayerTool } from './Projects/layerTools';

const fallbacks = {
  box: GeneratorIcons.Box,
  coaster: GeneratorIcons.Coaster,
  code: GeneratorIcons.Code,
  'gradient-calibration': GeneratorIcons.Material,
  keychain: GeneratorIcons.Keychain,
  'material-test': GeneratorIcons.Material,
  nameplate: GeneratorIcons.Nameplate,
  puzzle: GeneratorIcons.Puzzle,
  stamp: GeneratorIcons.Stamp,
};

export type GeneratorId = keyof typeof fallbacks;

interface GeneratorArtworkProps {
  id: GeneratorId | LayerTool['id'];
}

/** The surrounding button already supplies the localized name and description. */
export default function GeneratorArtwork({ id }: GeneratorArtworkProps) {
  const [failed, setFailed] = useState(false);

  if (!failed) {
    return <img alt="" draggable={false} onError={() => setFailed(true)} src={`core-img/generators/${id}.webp`} />;
  }

  if (id === 'layered-cutting' || id === 'model-slicer') return <LayerIcon id={id} />;

  const Fallback = fallbacks[id];

  return <Fallback />;
}
