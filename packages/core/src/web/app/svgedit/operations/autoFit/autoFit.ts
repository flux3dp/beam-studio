import alertCaller from '@core/app/actions/alert-caller';
import previewModeBackgroundDrawer from '@core/app/actions/beambox/preview-mode-background-drawer';
import progressCaller from '@core/app/actions/progress-caller';
import { showAutoFitPanel } from '@core/app/components/dialogs/autoFit';
import i18n from '@core/helpers/i18n';
import type { AutoFitContour } from '@core/interfaces/IAutoFit';

import { dataCache, setDataCache } from './dataCache';
import { findSimilarContours } from './findSimilarContours';
import { captureAutoFitTarget } from './target';

const autoFit = async (elem: SVGElement): Promise<void> => {
  const lang = i18n.lang.auto_fit;
  const isCurrent = captureAutoFitTarget(elem);
  let previewBackgroundUrl: string;

  try {
    previewBackgroundUrl = await previewModeBackgroundDrawer.getCameraCanvasUrl();
  } catch (error) {
    if (!isCurrent()) return;

    console.error(error);
    alertCaller.popUpError({ message: lang.preview_first });

    return;
  }

  if (!isCurrent()) return;

  if (!previewBackgroundUrl) {
    alertCaller.popUp({ message: lang.preview_first });

    return;
  }

  progressCaller.openNonstopProgress({ id: 'auto-fit', message: i18n.lang.general.processing });
  try {
    const resp = await fetch(previewBackgroundUrl);

    if (!resp.ok) throw new Error('Could not read camera preview');

    const blob = await resp.blob();

    if (!isCurrent()) return;

    const isSplicingImg = !previewModeBackgroundDrawer.isFullWorkareaDrawn;
    let data: AutoFitContour[][];

    if (dataCache.url === previewBackgroundUrl && dataCache.data) {
      data = dataCache.data;
    } else {
      data = await findSimilarContours(blob, { isSplicingImg });

      if (!isCurrent()) return;

      setDataCache({ data, url: previewBackgroundUrl });
    }

    if (!data.length || data.some((group) => !group.length)) {
      alertCaller.popUp({ message: lang.failed_to_find_contour });

      return;
    }

    showAutoFitPanel(elem, previewBackgroundUrl, data, isSplicingImg);

    return;
  } catch (error) {
    if (!isCurrent()) return;

    console.error(error);
    alertCaller.popUpError({ message: `Failed to auto fit.<br/>${error}` });
  } finally {
    progressCaller.popById('auto-fit');
  }
};

export default autoFit;
