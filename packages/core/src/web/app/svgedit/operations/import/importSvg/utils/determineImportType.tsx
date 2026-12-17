import React from 'react';

import { sprintf } from 'sprintf-js';

import dialogCaller from '@core/app/actions/dialog-caller';
import type { RadioSelectOption, RadioSelectPresentation } from '@core/app/components/dialogs/RadioSelectDialog';
import SvgImportPreview from '@core/app/components/dialogs/SvgImportPreview';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { printingModules } from '@core/app/constants/layer-module/layer-modules';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import browser from '@core/implementations/browser';
import type { ILang } from '@core/interfaces/ILang';
import type { ImportType } from '@core/interfaces/ImportSvg';
import type { GlobalPreferenceKey } from '@core/interfaces/Preference';

import type { SvgSource } from './detectSvgSource';

const softwareNames = {
  affinity: 'Affinity Designer',
  illustrator: 'Adobe Illustrator',
  inkscape: 'Inkscape',
} as const;

export async function determineImportType(
  currentImportType: ImportType | undefined,
  targetModule: LayerModuleType,
  skipByLayer: boolean,
  lang: ILang,
  source?: SvgSource,
  preview?: Blob | Document,
): Promise<ImportType | undefined> {
  if (currentImportType) return currentImportType;

  const { import_svg: tImportSvg, layer_by_color, layer_by_layer, nolayer } = lang.beambox.popup;
  const importTypeOptions = Array.of<RadioSelectOption<ImportType>>();

  if (!skipByLayer) {
    importTypeOptions.push({ description: tImportSvg.by_layer_hint, label: layer_by_layer, value: 'layer' });
  }

  const isPrinting = printingModules.has(targetModule);

  if (!isPrinting) {
    importTypeOptions.push({ description: tImportSvg.by_color_hint, label: layer_by_color, value: 'color' });
  }

  importTypeOptions.push({
    description: isPrinting ? tImportSvg.single_layer_hint : tImportSvg.single_layer_outline_hint,
    label: nolayer,
    value: 'nolayer',
  });

  if (importTypeOptions.length === 1) {
    return importTypeOptions[0].value;
  }

  // use skip-by-layer as a flag to separate the import of .svg and .ai files
  const id = `${targetModule}${skipByLayer ? '-skip-by-layer' : ''}-import-type`;
  const guide =
    source && !skipByLayer
      ? { name: softwareNames[source], url: lang.beambox.popup.import_svg.export_guide_urls[source] }
      : undefined;

  const presentation: RadioSelectPresentation<ImportType> | undefined =
    preview && !skipByLayer
      ? {
          okText: lang.topmenu.file.import,
          render: (props) => <SvgImportPreview {...props} doc={preview} printing={isPrinting} />,
          width: 760,
        }
      : undefined;

  const choice = await dialogCaller.showRadioSelectDialog<ImportType>({
    defaultValue: useGlobalPreferenceStore.getState()[id as GlobalPreferenceKey] as ImportType | undefined,
    description: guide ? (
      <a
        href={guide.url}
        onClick={(event) => {
          event.preventDefault();
          browser.open(guide.url);
        }}
        rel="noreferrer"
        target="_blank"
      >
        {sprintf(lang.beambox.popup.import_svg.export_guide, guide.name)}
      </a>
    ) : undefined,
    id,
    options: importTypeOptions,
    presentation,
    title: lang.beambox.popup.select_import_method,
  });

  return choice ?? undefined;
}
