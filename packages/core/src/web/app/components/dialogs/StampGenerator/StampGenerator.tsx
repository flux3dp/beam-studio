import React, { useCallback, useState } from 'react';

import { Button } from 'antd';

import alertCaller from '@core/app/actions/alert-caller';
import type { Mode } from '@core/app/components/common/StampPreview/Modes';
import GeneratorDialog, { GeneratorWorkspace } from '@core/app/components/Generators/GeneratorDialog';
import GeneratorFooter from '@core/app/components/Generators/GeneratorFooter';
import GeneratorTitle from '@core/app/components/Generators/GeneratorTitle';
import { isSameSettings, rememberSettings } from '@core/app/components/Generators/rememberedSettings';
import ResetToDefaultButton from '@core/app/components/Generators/ResetToDefaultButton';
import alertConstants from '@core/app/constants/alert-constants';
import useI18n from '@core/helpers/useI18n';

import CategoryIcon from './components/CategoryIcon';
import OptionsPanel from './components/OptionsPanel';
import Preview from './components/Preview';
import ScrollableTabs from './components/ScrollableTabs';
import TemplatePicker from './components/TemplatePicker';
import { exportToCanvas } from './exportToCanvas';
import styles from './StampGenerator.module.scss';
import { getTemplateById, getVisibleTemplates } from './templates';
import { TEMPLATE_CATEGORIES } from './types';
import type { TemplateCategory } from './types';
import useStampStore from './useStampStore';

interface StampGeneratorProps {
  onClose: () => void;
}

const StampGenerator = ({ onClose }: StampGeneratorProps): React.JSX.Element => {
  const { generators: tGenerators, global: tGlobal, recipe_generator, stamp_generator: t } = useI18n();
  const [mode, setMode] = useState<Mode>('design');
  const [isExporting, setIsExporting] = useState(false);
  // While a template's font probe is pending, the bar and picker already show that template as current.
  const pendingTemplateId = useStampStore((s) => s.pendingTemplateId);
  const committedTemplate = useStampStore((s) => s.template);
  const current = pendingTemplateId ? getTemplateById(pendingTemplateId) : committedTemplate;
  const templateId = current?.id;
  const category = current?.category;
  const isModified = useStampStore((s) => s.isModified);
  // User edits are debounced. The old shape may still be on screen during the next build.
  const canImport = useStampStore((s) => !s.pendingTemplateId && s.shape !== null && s.builtState === s.state);
  const missingText = useStampStore((s) => s.shape?.missingText);
  const outsideCut = useStampStore((s) => s.shape?.outsideCut);
  const selectTemplate = useStampStore((s) => s.selectTemplate);
  const canReset = useStampStore((s) => Boolean(s.defaults && s.state && !isSameSettings(s.defaults, s.state)));
  const resetState = useStampStore((s) => s.resetState);
  const templates = getVisibleTemplates();
  const categories = TEMPLATE_CATEGORIES.filter((value) => templates.some((template) => template.category === value));

  const handleTemplateChange = useCallback(
    (newTemplateId: string) => {
      if (newTemplateId === templateId) return;

      if (!isModified) {
        selectTemplate(newTemplateId);

        return;
      }

      alertCaller.popUp({
        buttonType: alertConstants.YES_NO,
        message: t.switch_template_warning,
        onYes: () => selectTemplate(newTemplateId),
        type: alertConstants.SHOW_POPUP_WARNING,
      });
    },
    [templateId, isModified, selectTemplate, t.switch_template_warning],
  );

  const handleCategoryChange = useCallback(
    (value: TemplateCategory) => {
      if (value === category) return;

      const first = templates.find((template) => template.category === value);

      if (first) handleTemplateChange(first.id);
    },
    [category, templates, handleTemplateChange],
  );

  const handleImport = useCallback(async () => {
    setIsExporting(true);

    try {
      await exportToCanvas();

      const { state } = useStampStore.getState();

      if (state) rememberSettings('stamp', state);

      onClose();
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);

      console.error('Failed to export stamp to canvas:', error);
      alertCaller.popUpError({ message: `${t.export_failed}\n\n${detail}` });
    } finally {
      setIsExporting(false);
    }
  }, [onClose, t.export_failed]);

  return (
    <GeneratorDialog
      footer={
        <GeneratorFooter
          reset={
            <ResetToDefaultButton disabled={!canReset || isExporting || !!pendingTemplateId} onReset={resetState} />
          }
        >
          <Button disabled={isExporting} onClick={onClose}>
            {tGlobal.cancel}
          </Button>
          {canImport && missingText && <span role="alert">{recipe_generator.errors.font_unavailable}</span>}
          {canImport && outsideCut && <span role="alert">{t.outside_cut}</span>}
          <Button
            disabled={!canImport || missingText || outsideCut}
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
      title={<GeneratorTitle id="stamp" />}
    >
      <GeneratorWorkspace
        preview={<Preview mode={mode} onChange={setMode} />}
        tabs={
          <ScrollableTabs
            activeKey={category}
            className={styles.categories}
            items={categories.map((value) => ({
              icon: <CategoryIcon category={value} />,
              key: value,
              label: t.categories[value],
            }))}
            onChange={(value) => handleCategoryChange(value as TemplateCategory)}
            size="small"
          />
        }
        templates={
          <TemplatePicker category={category} currentTemplateId={templateId} onSelect={handleTemplateChange} />
        }
      >
        <OptionsPanel onEnlarge={() => setMode('imprint')} showProof={mode === 'design'} />
      </GeneratorWorkspace>
    </GeneratorDialog>
  );
};

export default StampGenerator;
