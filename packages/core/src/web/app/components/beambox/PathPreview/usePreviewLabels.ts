import en from '@core/app/lang/en';
import useI18n from '@core/helpers/useI18n';

export const usePreviewLabels = () => useI18n().beambox.preview_modes ?? en.beambox.preview_modes!;
