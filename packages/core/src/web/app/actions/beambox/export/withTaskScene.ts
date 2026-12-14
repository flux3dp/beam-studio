import Progress from '@core/app/actions/progress-caller';
import { prepareRotaryJob } from '@core/app/svgedit/rotary/prepare';
import type { RegisterRevert } from '@core/helpers/file/export/utils/withExportChanges';
import { withExportChanges } from '@core/helpers/file/export/utils/withExportChanges';
import i18n from '@core/helpers/i18n';
import { convertAllTextToPath } from '@core/helpers/path/convertToPath';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import { convertVariableText } from '@core/helpers/variableText';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

/** Keep all live canvas changes inside preparation, including partial outlines on font cancellation. */
export const withTaskScene = <T>(
  svgCanvas: ISVGCanvas,
  prepare: (register: RegisterRevert, rotary: ReturnType<typeof prepareRotaryJob>) => Promise<T>,
  framing?: { hull: boolean },
  signal?: AbortSignal,
): Promise<null | T> =>
  withExportChanges(async (register) => {
    if (framing) register(await convertVariableText());

    const rotary = prepareRotaryJob(signal);

    svgCanvas.removeUnusedDefs();
    register(() => SymbolMaker.switchImageSymbolForAll(true));
    SymbolMaker.switchImageSymbolForAll(false);
    register(() => Progress.popById('fetch-task-code'));
    Progress.openNonstopProgress({
      caption: i18n.lang.beambox.popup.progress.calculating,
      id: 'fetch-task-code',
      message: i18n.lang.beambox.bottom_right_panel.convert_text_to_path_before_export,
      showTips: true,
    });

    // Native Paths plays the prepared job. Weld each label once in that
    // temporary scene, preserving the per-character geometry used by framing.
    const { revert, success } = await convertAllTextToPath({ pathPerChar: framing?.hull, weldingTexts: !framing });

    register(revert);

    return success ? prepare(register, rotary) : null;
  });
