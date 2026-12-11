import React from 'react';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import useI18n from '@core/helpers/useI18n';

interface FocusSlotProps {
  model: WorkAreaModel;
  /** the physical edition lists the pack's own numbered directions below the slot */
  withDirections: boolean;
}

/**
 * ===== FocusDemo slot (page 3, Focus on the material) =====
 * The restored focus film comes from the shared `FirstProjectGuide/FocusDemo.tsx` (`{ model,
 * variant: 'compact' | 'page' }`), built on the parallel branch `simon-ui-i1-bar` together with the
 * checklist's View steps. Once it is merged, render `<FocusDemo model={model} variant="page" />`
 * here in place of the interim text below (it brings the film, its stills, the transcript and the
 * model mapping of PRD §7 "Focus media for the reading edition").
 *
 * Until then the slot shows only text: beamo II's shipped focus direction, or the generic manual
 * instruction for any other model; the physical edition's own directions follow the slot.
 */
const FocusSlot = ({ model, withDirections }: FocusSlotProps): React.ReactNode => {
  const lang = useI18n();

  if (withDirections) return null;

  return <p>{model === 'fbm2' ? lang.calibration.beamo2_autofocus_material : lang.first_project_guide.focus_manual}</p>;
};

export default FocusSlot;
