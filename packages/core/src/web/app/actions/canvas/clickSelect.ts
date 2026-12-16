import { getNextStepRequirement } from '@core/app/components/tutorials/tutorialController';
import TutorialConstants from '@core/app/constants/tutorial-constants';
import { getMouseMode, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { clear as clearPathActions } from '@core/app/svgedit/operations/pathActions';
import selectionManager from '@core/app/svgedit/selection';

/**
 * Back to the select tool: what Esc, a right click on the canvas and the select tool button do.
 *
 * @param clearSelection whether to deselect as well. Not applied when this ends node editing:
 * leaving it hands the edited path back selected, so Esc steps out one level at a time.
 */
export const clickSelect = (clearSelection = true): void => {
  if ([TutorialConstants.DRAW_A_CIRCLE, TutorialConstants.DRAW_A_RECT].includes(getNextStepRequirement())) return;

  // setMouseMode only cleans up after drawing a path. Node editing has to be left through
  // pathActions, otherwise its nodes stay on the canvas with nothing editing them.
  const previous = getMouseMode();
  const wasEditingNodes = previous === 'pathedit';

  if (wasEditingNodes) clearPathActions();

  // leaving node editing returns to the tool it was entered from, which may be a drawing tool
  setMouseMode('select');

  if (clearSelection && !wasEditingNodes && previous !== 'measure') selectionManager.clearSelection();
};
