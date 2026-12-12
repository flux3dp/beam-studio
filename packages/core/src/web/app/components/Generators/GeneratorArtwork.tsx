import React, { useState } from 'react';

import GeneratorIcons from '@core/app/icons/generator/GeneratorIcons';

const fallbacks = {
  box: GeneratorIcons.Box,
  coaster: GeneratorIcons.Coaster,
  code: GeneratorIcons.Code,
  keychain: GeneratorIcons.Keychain,
  'material-test': GeneratorIcons.Material,
  nameplate: GeneratorIcons.Nameplate,
  puzzle: GeneratorIcons.Puzzle,
  stamp: GeneratorIcons.Stamp,
};

export type GeneratorId = keyof typeof fallbacks;

interface GeneratorArtworkProps {
  id: GeneratorId;
}

/** The surrounding button already supplies the localized name and description. */
export default function GeneratorArtwork({ id }: GeneratorArtworkProps) {
  const [failed, setFailed] = useState(false);
  const Fallback = fallbacks[id];

  return failed ? (
    <Fallback />
  ) : (
    <img alt="" draggable={false} onError={() => setFailed(true)} src={`core-img/generators/${id}.webp`} />
  );
}
