import React, { useEffect, useState } from 'react';

import { Button } from 'antd';

import GeneratorDialog, { GeneratorWorkspace, PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';
import GeneratorFooter from '@core/app/components/Generators/GeneratorFooter';
import { isSameSettings } from '@core/app/components/Generators/rememberedSettings';
import ResetToDefaultButton from '@core/app/components/Generators/ResetToDefaultButton';
import {
  DEFAULT_EXPORT_OPTIONS,
  getInitialBoxData,
  getInitialPrismData,
  useBoxgenStore,
} from '@core/app/stores/boxgenStore';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import useI18n from '@core/helpers/useI18n';

import BoxCanvas from './BoxCanvas';
import styles from './Boxgen.module.scss';
import BoxSelector from './BoxSelector';
import Controller from './Controller';
import ExportButton from './ExportButton';

interface Props {
  onClose: () => void;
}

const Boxgen = ({ onClose }: Props): React.JSX.Element => {
  const lang = useI18n();
  const [isModalReady, setIsModalReady] = useState(false);
  const resetBoxgen = useBoxgenStore((state) => state.reset);
  // remounts the box form, which reads the store only when it mounts
  const [controllerKey, setControllerKey] = useState(0);
  // The form, export button and preview subscribe to their own data. Only
  // re-render the modal when the Reset button actually changes state.
  const isDefault = useBoxgenStore(
    ({ boxData, exportOptions, otherBox }) =>
      isSameSettings(boxData, getInitialBoxData()) &&
      (!otherBox || isSameSettings(otherBox, getInitialPrismData())) &&
      isSameSettings(exportOptions, DEFAULT_EXPORT_OPTIONS),
  );

  const handleReset = () => {
    resetBoxgen();
    setControllerKey((key) => key + 1);
  };

  useNewShortcutsScope();

  useEffect(() => {
    // Delay rendering the modal to avoid issues with shortcut scopes
    const timer = setTimeout(() => setIsModalReady(true), 500);

    return () => clearTimeout(timer);
  }, []);

  return (
    <GeneratorDialog
      footer={
        <GeneratorFooter reset={<ResetToDefaultButton disabled={isDefault} onReset={handleReset} />}>
          <Button onClick={onClose}>{lang.global.cancel}</Button>
          <ExportButton onClose={onClose} />
        </GeneratorFooter>
      }
      maskClosable={false}
      onCancel={onClose}
      open
      title={lang.generators.box_generator}
    >
      <GeneratorWorkspace
        preview={
          <div className={styles.canvas}>
            <PreviewHeading />
            {isModalReady && <BoxCanvas />}
          </div>
        }
      >
        <BoxSelector />
        <Controller key={controllerKey} />
      </GeneratorWorkspace>
    </GeneratorDialog>
  );
};

export default Boxgen;
