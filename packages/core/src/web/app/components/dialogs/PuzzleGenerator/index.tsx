import React, { useCallback, useMemo, useState } from 'react';

import { Button } from 'antd';
import { ErrorBoundary } from 'react-error-boundary';

import alertCaller from '@core/app/actions/alert-caller';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import useBoxgenWorkarea from '@core/app/components/boxgen/useBoxgenWorkarea';
import GeneratorDialog, { GeneratorWorkspace } from '@core/app/components/Generators/GeneratorDialog';
import GeneratorFooter from '@core/app/components/Generators/GeneratorFooter';
import GeneratorTitle from '@core/app/components/Generators/GeneratorTitle';
import {
  getRememberedSettings,
  isSameSettings,
  rememberSettings,
} from '@core/app/components/Generators/rememberedSettings';
import ResetToDefaultButton from '@core/app/components/Generators/ResetToDefaultButton';
import alertConstants from '@core/app/constants/alert-constants';
import useI18n from '@core/helpers/useI18n';

import OptionsPanel from './components/OptionsPanel';
import Preview from './components/Preview';
import TypeSelector from './components/TypeSelector';
import type { ViewMode } from './constants';
import { computeExportLayout, exportToCanvas } from './geometry';
import { getHexBoardRadiusLimit } from './geometry/shapes/hexagon';
import styles from './index.module.scss';
import { getDefaultPuzzleStateById, getDefaultPuzzleType, getPuzzleTypeById, PUZZLE_TYPES } from './puzzleTypes.config';
import type { NestedStateKey, PuzzleGeometry, PuzzleState, PuzzleStateUpdate, ShapeType } from './types';

const DIALOG_ID = 'puzzle-generator';

interface PuzzleGeneratorProps {
  onClose: () => void;
}

const PuzzleGenerator = ({ onClose }: PuzzleGeneratorProps): React.JSX.Element => {
  const { generators: tGenerators, global: tGlobal, puzzle_generator: t, recipe_generator, topbar } = useI18n();

  const defaultType = getDefaultPuzzleType();
  // the settings of the last import in this tab, if its puzzle type still exists, in the initial view
  const [state, setState] = useState<PuzzleState>(() => {
    const remembered = getRememberedSettings<PuzzleState>('puzzle');

    if (!remembered || !getPuzzleTypeById(remembered.typeId)) return getDefaultPuzzleStateById(defaultType.id);

    return { ...remembered, viewMode: getDefaultPuzzleStateById(remembered.typeId).viewMode };
  });
  const [baseline, setBaseline] = useState(state);
  const isModified = !isSameSettings({ ...state, viewMode: baseline.viewMode }, baseline);
  const [isExporting, setIsExporting] = useState(false);

  // Reuse the preview's cached geometry, including any board and bleed.
  const [geometry, setGeometry] = useState<PuzzleGeometry>();
  const {
    workarea: { canvasHeight, canvasWidth },
  } = useBoxgenWorkarea();
  const layout = geometry && computeExportLayout(geometry, state.border.enabled);
  const outside = layout && (layout.totalWidth > canvasWidth || layout.totalHeight > canvasHeight);
  // Separate pieces can be rearranged after import. Only block a single oversized panel.
  const panelTooLarge = geometry && (geometry.frameWidth > canvasWidth || geometry.frameHeight > canvasHeight);

  const currentTypeConfig = useMemo(() => getPuzzleTypeById(state.typeId) ?? defaultType, [state.typeId, defaultType]);

  const puzzleDimensions = useMemo(
    () => ({ height: state.rows * state.pieceSize, width: state.columns * state.pieceSize }),
    [state.columns, state.rows, state.pieceSize],
  );

  const halfSide = Math.min(puzzleDimensions.width, puzzleDimensions.height) / 2;
  const invalidRadius = state.typeId === 'rectangle' && state.radius > halfSide;

  // Along the 45° diagonal a rounded corner loses (sqrt(2) - 1) * radius.
  // The outer arc must stay strictly outside the puzzle even at that point.
  const maxBoardRadius = useMemo(() => {
    if (!state.border.enabled) return null;

    if (state.typeId === 'hexagon') {
      return getHexBoardRadiusLimit(puzzleDimensions.width, puzzleDimensions.height, state.radius, state.border.width);
    }

    if (state.typeId !== 'rectangle') return null;

    const radiusLimit = Math.min(state.radius, halfSide) + (2 + Math.SQRT2) * state.border.width;

    // The SVG generator already caps both radii at their shortest half-side.
    if (halfSide + state.border.width < radiusLimit) return null;

    return (Math.ceil(radiusLimit * 100) - 1) / 100;
  }, [halfSide, state, puzzleDimensions]);
  const invalidBoard = maxBoardRadius !== null && state.border.radius > maxBoardRadius;

  const handleTypeChange = useCallback(
    (typeId: ShapeType) => {
      // If switching to the same type, do nothing
      if (typeId === state.typeId) return;

      const applyTypeChange = () => {
        const next = getDefaultPuzzleStateById(typeId);

        setState(next);
        setBaseline(next);
      };

      // If state has been modified, show confirmation dialog
      if (isModified) {
        alertCaller.popUp({
          buttonType: alertConstants.YES_NO,
          message: t.switch_type_warning,
          onYes: applyTypeChange,
          type: alertConstants.SHOW_POPUP_WARNING,
        });
      } else {
        applyTypeChange();
      }
    },
    [state.typeId, isModified, t.switch_type_warning],
  );

  const isDefault = useMemo(() => {
    const defaults = getDefaultPuzzleStateById(state.typeId);

    // the view mode is how the preview is shown, not a setting
    return isSameSettings({ ...state, viewMode: defaults.viewMode }, defaults);
  }, [state]);

  const handleReset = useCallback(() => {
    const defaults = getDefaultPuzzleStateById(state.typeId);

    setState((prev) => ({ ...defaults, viewMode: prev.viewMode }));
    setBaseline(defaults);
  }, [state.typeId]);

  const handleStateChange = useCallback((updates: PuzzleStateUpdate) => {
    setState((prev) => ({ ...prev, ...updates }) as PuzzleState);
  }, []);

  const handleNestedStateChange = useCallback(<K extends NestedStateKey>(key: K, updates: Partial<PuzzleState[K]>) => {
    setState((prev) => ({ ...prev, [key]: { ...prev[key], ...updates } }) as PuzzleState);
  }, []);

  const handleViewModeChange = useCallback((viewMode: ViewMode) => {
    setState((prev) => ({ ...prev, viewMode }));
  }, []);

  const handleImport = useCallback(async () => {
    setIsExporting(true);

    try {
      // Pass geometry from Preview to avoid recomputation
      await exportToCanvas(state, currentTypeConfig, geometry);
      rememberSettings('puzzle', state);
      onClose();
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);

      console.error('Failed to export puzzle to canvas:', error);
      alertCaller.popUpError({ message: `${t.export_failed}\n\n${detail}` });
    } finally {
      setIsExporting(false);
    }
  }, [state, currentTypeConfig, geometry, onClose, t]);

  return (
    <GeneratorDialog
      footer={
        <GeneratorFooter reset={<ResetToDefaultButton disabled={isDefault || isExporting} onReset={handleReset} />}>
          {outside && <span role="alert">{topbar.alerts.outside_work_area_message}</span>}
          {invalidRadius && (
            <span role="alert">
              {t.radius} ≤ {halfSide} mm
            </span>
          )}
          {invalidBoard && (
            <span role="alert">
              {t.board_radius} ≤ {maxBoardRadius} mm
            </span>
          )}
          <Button disabled={isExporting} onClick={onClose}>
            {tGlobal.cancel}
          </Button>
          <Button
            disabled={invalidBoard || invalidRadius || panelTooLarge}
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
      title={<GeneratorTitle id="puzzle" />}
    >
      <GeneratorWorkspace
        preview={
          <ErrorBoundary
            fallbackRender={({ error }) => (
              <div className={styles['preview-error']}>
                <p>{recipe_generator.errors.build_failed}</p>
                <pre>{error.message}</pre>
              </div>
            )}
          >
            <Preview
              onGeometryComputed={setGeometry}
              onViewModeChange={handleViewModeChange}
              state={state}
              typeConfig={currentTypeConfig}
              viewMode={state.viewMode}
            />
          </ErrorBoundary>
        }
        templates={
          <TypeSelector currentTypeId={state.typeId} onTypeChange={handleTypeChange} puzzleTypes={PUZZLE_TYPES} />
        }
      >
        <OptionsPanel
          onNestedStateChange={handleNestedStateChange}
          onStateChange={handleStateChange}
          state={state}
          typeConfig={currentTypeConfig}
        />
      </GeneratorWorkspace>
    </GeneratorDialog>
  );
};

export const showPuzzleGenerator = (onClose: () => void = () => {}): void => {
  if (isIdExist(DIALOG_ID)) {
    return;
  }

  addDialogComponent(
    DIALOG_ID,
    <PuzzleGenerator
      onClose={() => {
        popDialogById(DIALOG_ID);
        onClose();
      }}
    />,
  );
};

export default PuzzleGenerator;
