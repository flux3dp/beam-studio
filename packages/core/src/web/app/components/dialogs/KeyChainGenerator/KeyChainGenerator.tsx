import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from 'antd';

import alertCaller from '@core/app/actions/alert-caller';
import useBoxgenWorkarea from '@core/app/components/boxgen/useBoxgenWorkarea';
import GeneratorDialog, { GeneratorWorkspace } from '@core/app/components/Generators/GeneratorDialog';
import GeneratorFooter from '@core/app/components/Generators/GeneratorFooter';
import GeneratorTitle from '@core/app/components/Generators/GeneratorTitle';
import { isSameSettings, rememberSettings } from '@core/app/components/Generators/rememberedSettings';
import ResetToDefaultButton from '@core/app/components/Generators/ResetToDefaultButton';
import alertConstants from '@core/app/constants/alert-constants';
import useI18n from '@core/helpers/useI18n';

import { getCategoryById, getDefaultCategory, getStateForCategory, KEYCHAIN_CATEGORIES } from './categories';
import CategorySelector from './components/CategorySelector';
import OptionsPanel from './components/OptionsPanel';
import Preview from './components/Preview';
import { PX_TO_MM_RATIO } from './constants';
import { exportSize } from './exportSize';
import { exportToCanvas } from './exportToCanvas';
import useKeychainShapeStore from './useKeychainShapeStore';

interface KeyChainGeneratorProps {
  onClose: () => void;
}

const KeyChainGenerator = ({ onClose }: KeyChainGeneratorProps): React.JSX.Element => {
  const { generators: tGenerators, global: tGlobal, keychain_generator: t, recipe_generator, topbar } = useI18n();
  const defaultCategory = getDefaultCategory();
  const [isExporting, setIsExporting] = useState(false);

  const categoryId = useKeychainShapeStore((s) => s.state.categoryId);
  const shape = useKeychainShapeStore((s) => s.shape);
  const sizeRatio = useKeychainShapeStore((s) => s.sizeRatio);
  const {
    workarea: { canvasHeight, canvasWidth },
  } = useBoxgenWorkarea();
  const layout = shape && exportSize(shape, sizeRatio);
  const outside =
    layout && (layout.width > canvasWidth * PX_TO_MM_RATIO || layout.height > canvasHeight * PX_TO_MM_RATIO);
  const invalidPunch = shape?.invalidPunch;
  const textPending = useKeychainShapeStore(
    (s) => s.category?.isCustomShape && s.state.customShapeText !== s.builtText,
  );
  const empty = shape && !(shape.bounds.width > 0 && shape.bounds.height > 0);
  const setCategoryState = useKeychainShapeStore((s) => s.setCategoryState);
  const keychainState = useKeychainShapeStore((s) => s.state);
  const isDefault = useMemo(
    () =>
      !keychainState || isSameSettings(keychainState, getStateForCategory(getCategoryById(keychainState.categoryId))),
    [keychainState],
  );

  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    settingsRef.current?.scrollTo?.({ behavior: 'smooth', top: 0 });
  }, [categoryId]);

  const handleReset = useCallback(() => {
    setCategoryState(getCategoryById(categoryId));
  }, [categoryId, setCategoryState]);

  const handleCategoryChange = useCallback(
    (newCategoryId: string) => {
      if (newCategoryId === categoryId) return;

      const applyCategoryChange = () => {
        const newCategory = getCategoryById(newCategoryId) ?? defaultCategory;

        setCategoryState(newCategory);
      };

      const { baseline, state } = useKeychainShapeStore.getState();

      if (!isSameSettings(state, baseline ?? getStateForCategory(getCategoryById(categoryId)))) {
        alertCaller.popUp({
          buttonType: alertConstants.YES_NO,
          message: t.switch_type_warning,
          onYes: applyCategoryChange,
          type: alertConstants.SHOW_POPUP_WARNING,
        });
      } else {
        applyCategoryChange();
      }
    },
    [categoryId, t.switch_type_warning, defaultCategory, setCategoryState],
  );

  const handleImport = useCallback(async () => {
    setIsExporting(true);

    try {
      await exportToCanvas();
      rememberSettings('keychain', useKeychainShapeStore.getState().state);
      onClose();
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);

      console.error('Failed to export keychain to canvas:', error);
      alertCaller.popUpError({ message: `${t.export_failed}\n\n${detail}` });
    } finally {
      setIsExporting(false);
    }
  }, [onClose, t]);

  return (
    <GeneratorDialog
      footer={
        <GeneratorFooter reset={<ResetToDefaultButton disabled={isDefault || isExporting} onReset={handleReset} />}>
          <Button disabled={isExporting} onClick={onClose}>
            {tGlobal.cancel}
          </Button>
          {outside && <span role="alert">{topbar.alerts.outside_work_area_message}</span>}
          {invalidPunch && <span role="alert">{t.hole_fit_warning}</span>}
          {shape?.missingText && !textPending && <span role="alert">{recipe_generator.errors.font_unavailable}</span>}
          {empty && !shape.missingText && <span role="alert">{topbar.alerts.add_content_first}</span>}
          <Button
            disabled={!shape || Boolean(empty) || invalidPunch || textPending || shape.missingText}
            loading={isExporting}
            onClick={handleImport}
            type="primary"
          >
            {tGenerators.general.import_to_canvas}
          </Button>
        </GeneratorFooter>
      }
      large
      maskClosable={false}
      onCancel={onClose}
      open
      recenterOnResize
      title={<GeneratorTitle id="keychain" />}
    >
      <GeneratorWorkspace
        preview={<Preview />}
        settingsRef={settingsRef}
        templates={
          <CategorySelector
            categories={KEYCHAIN_CATEGORIES}
            currentCategoryId={categoryId}
            onCategoryChange={handleCategoryChange}
          />
        }
      >
        <OptionsPanel />
      </GeneratorWorkspace>
    </GeneratorDialog>
  );
};

export default KeyChainGenerator;
