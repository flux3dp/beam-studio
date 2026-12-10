import React, { useState } from 'react';

import { match } from 'ts-pattern';

import type { WorkAreaLabel, WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import useI18n from '@core/helpers/useI18n';

import { SettingsCard, SettingSelect, type SettingUnitInputProps } from '../../shared';

import AdorSettings from './AdorSettings';
import Beamo2Settings from './Beamo2Settings';
import BeamoSettings from './BeamoSettings';

interface Props {
  subSectionTitleClass?: string;
  unitInputProps: Partial<SettingUnitInputProps>;
  wrapped?: boolean;
}

const pickerModels: WorkAreaModel[] = ['ado1', 'fbm1', 'fbm2'];

// Open on the model of the current document when the picker has it, read once on mount
const getInitialModule = (): WorkAreaModel => {
  const { workarea } = useDocumentStore.getState();

  return pickerModels.includes(workarea) ? workarea : 'fbm1';
};

function Module({ subSectionTitleClass, unitInputProps, wrapped = false }: Props): React.JSX.Element {
  const lang = useI18n();
  const [selectedModule, setSelectedModule] = useState<WorkAreaModel>(getInitialModule);
  const moduleOptions: Array<{ label: WorkAreaLabel; value: WorkAreaModel }> = [
    { label: 'Ador', value: 'ado1' },
    { label: 'beamo', value: 'fbm1' },
    { label: 'beamo II', value: 'fbm2' },
  ].filter(Boolean);

  const renderModuleSettings = () =>
    match(selectedModule)
      .with('fbm1', () => <BeamoSettings unitInputProps={unitInputProps} />)
      .with('ado1', () => <AdorSettings unitInputProps={unitInputProps} />)
      .with('fbm2', () => <Beamo2Settings />)
      .otherwise(() => null);

  if (!wrapped) {
    return (
      <>
        <SettingSelect
          defaultValue={selectedModule}
          id="module-selector"
          label={lang.settings.groups.module_type}
          onChange={(value) => setSelectedModule(value as WorkAreaModel)}
          options={moduleOptions}
        />
        {renderModuleSettings()}
      </>
    );
  }

  return (
    <>
      <SettingsCard>
        <SettingSelect
          defaultValue={selectedModule}
          id="module-selector"
          label={lang.settings.groups.module_type}
          onChange={(value) => setSelectedModule(value as WorkAreaModel)}
          options={moduleOptions}
        />
      </SettingsCard>
      <div className={subSectionTitleClass}>{lang.settings.groups.module_settings}</div>
      <SettingsCard>{renderModuleSettings()}</SettingsCard>
    </>
  );
}

export default Module;
