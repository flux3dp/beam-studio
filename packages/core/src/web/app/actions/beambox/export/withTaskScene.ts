import Alert from '@core/app/actions/alert-caller';
import Progress from '@core/app/actions/progress-caller';
import { prepareRotaryJob, RotaryJobError } from '@core/app/svgedit/rotary/prepare';
import type { RegisterRevert } from '@core/helpers/file/export/utils/withExportChanges';
import { withExportChanges } from '@core/helpers/file/export/utils/withExportChanges';
import i18n from '@core/helpers/i18n';
import { convertAllTextToPath } from '@core/helpers/path/convertToPath';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import { convertVariableText } from '@core/helpers/variableText';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { isCancellation, type PreviewProgress } from './parserOperation';
import { preparationBudget } from './preparationScheduler';

/** Keep all live canvas changes inside preparation, including partial outlines on font cancellation. */
export const withTaskScene = <T>(
  svgCanvas: ISVGCanvas,
  prepare: (
    register: RegisterRevert,
    rotary: ReturnType<typeof prepareRotaryJob>,
    checkpoint?: () => Promise<void>,
  ) => Promise<T>,
  framing?: { hull: boolean },
  signal?: AbortSignal,
  onPreviewProgress?: PreviewProgress,
): Promise<null | T> =>
  withExportChanges(async (register) => {
    if (signal?.aborted) return null;

    if (framing) register(await convertVariableText());

    const checkpoint = onPreviewProgress ? preparationBudget(signal) : undefined;
    const rotary = prepareRotaryJob(
      signal,
      onPreviewProgress && ((percentage) => onPreviewProgress('prepare', percentage)),
    );
    const switchSymbols = (enabled: boolean) =>
      onPreviewProgress
        ? SymbolMaker.switchImageSymbolForAll(enabled, false)
        : SymbolMaker.switchImageSymbolForAll(enabled);

    svgCanvas.removeUnusedDefs();
    register(() => switchSymbols(true));
    switchSymbols(false);

    if (!onPreviewProgress) {
      register(() => Progress.popById('fetch-task-code'));
      Progress.openNonstopProgress({
        caption: i18n.lang.beambox.popup.progress.calculating,
        id: 'fetch-task-code',
        message: i18n.lang.beambox.bottom_right_panel.convert_text_to_path_before_export,
        showTips: true,
      });
    }

    // Native Paths plays the prepared job. Weld each label once in that
    // temporary scene, preserving the per-character geometry used by framing.
    const { revert, success } = await convertAllTextToPath({ pathPerChar: framing?.hull, weldingTexts: !framing });

    register(revert);

    if (!success || signal?.aborted) return null;

    try {
      if (checkpoint) await checkpoint();

      return await prepare(register, rotary, checkpoint);
    } catch (error) {
      if (signal?.aborted || isCancellation(error)) return null;

      if (!(error instanceof RotaryJobError)) throw error;

      Alert.popUpError({ message: error.message });

      return null;
    }
  });
