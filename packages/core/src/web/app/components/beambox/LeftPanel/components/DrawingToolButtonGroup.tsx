import React, { memo, use, useMemo, useRef } from 'react';

import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import FnWrapper from '@core/app/actions/beambox/svgeditor-function-wrapper';
import LeftPanelButton from '@core/app/components/beambox/LeftPanel/components/LeftPanelButton';
import LeftPanelButtonGroup from '@core/app/components/beambox/LeftPanel/components/LeftPanelButtonGroup';
import ToolbarRail from '@core/app/components/beambox/LeftPanel/components/ToolbarRail';
import { showFlux101 } from '@core/app/components/dialogs/Flux101';
import { LESSONS } from '@core/app/components/dialogs/Flux101/catalog';
import { completedCount, useFlux101Bucket } from '@core/app/components/dialogs/Flux101/progress';
import { useObjectListAvailability } from '@core/app/components/ObjectList/useObjectListAvailability';
import { showPassThrough } from '@core/app/components/pass-through';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import GeneratorIcons from '@core/app/icons/generator/GeneratorIcons';
import LeftPanelIcons from '@core/app/icons/left-panel/LeftPanelIcons';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import type { CanvasMouseMode } from '@core/app/stores/canvas/canvasStore';
import { leaveNodeEditing, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import insertDefaultTextAsStl from '@core/app/svgedit/operations/import/importStl/insertDefaultText';
import selectionManager from '@core/app/svgedit/selection';
import { useIsSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import { createParamsLabel } from '@core/app/svgedit/text/paramsLabel';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { endPreviewMode, handlePreviewClick } from '@core/helpers/device/camera/previewMode';
import useDidUpdateEffect from '@core/helpers/hooks/useDidUpdateEffect';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { isParamsLabelDev, isUvDev } from '@core/helpers/is-dev';
import useI18n from '@core/helpers/useI18n';

import styles from '../index.module.scss';

type ToolButtonProps = {
  className?: string;
  disabled?: boolean;
  expanded?: boolean;
  icon: React.JSX.Element;
  id: string;
  isToggle?: boolean;
  /** A panel that works on the current selection (Elements > My Assets) opens without clearing it */
  keepSelection?: boolean;
  label?: string;
  onClick: () => void;
  showBadge?: boolean;
  style?: React.CSSProperties;
  supportedIn3D?: boolean;
  touchTarget?: boolean;
};

const DrawingToolButtonGroup = ({ className }: { className: string }): React.JSX.Element => {
  const lang = useI18n();
  const workarea = useWorkarea();
  const {
    beambox: { left_panel: t },
    topbar: { tag_names: tTag },
  } = lang;
  const { hasPassthroughExtension } = use(CanvasContext);
  const { isDrawing, isStarting } = useCameraPreviewStore();
  const { drawerMode, mouseMode, setDrawerMode, toggleDrawerMode } = useCanvasStore();
  const lessonsLeft = LESSONS.length - completedCount(useFlux101Bucket());
  const objectList = useObjectListAvailability();
  const activeButton = useMemo(
    () =>
      match(mouseMode)
        .with('pre_preview', 'preview', () => 'Preview')
        .with('text', 'textedit', 'fit-text', () => 'Text')
        .with('rect', () => 'Rectangle')
        .with('ellipse', () => 'Ellipse')
        .with('polygon', () => 'Polygon')
        .with('line', () => 'Line')
        .with('measure', () => null)
        .with('path', 'pathedit', () => 'Pen')
        .otherwise(() => 'Cursor'),
    [mouseMode],
  );
  const isInnerEngravingMode = useInnerEngravingActive();
  const isSymbolEditing = useIsSymbolEditing();
  const modeRef = useRef(isInnerEngravingMode);
  const insertDefault3dText = (type: 'fit-text' | 'text') => {
    selectionManager.clearSelection();
    void insertDefaultTextAsStl(type);
  };

  useDidUpdateEffect(() => {
    if (modeRef.current === isInnerEngravingMode) return;

    modeRef.current = isInnerEngravingMode;

    if (!isInnerEngravingMode) return;

    setDrawerMode('none');
    endPreviewMode();
    // eslint-disable-next-line hooks/rules-of-hooks
    FnWrapper.useSelectTool();
  }, [isInnerEngravingMode]);

  // the drawer acts on the document, which is set aside while a symbol is edited
  useDidUpdateEffect(() => {
    if (isSymbolEditing && useCanvasStore.getState().drawerMode === 'symbols') setDrawerMode('none');
  }, [isSymbolEditing]);

  // leaving node editing hands the path back selected; a drawing tool still starts with nothing selected
  const startDrawing = (mode: CanvasMouseMode) => {
    leaveNodeEditing();
    selectionManager.clearSelection();
    setMouseMode(mode);
  };

  const renderToolButton = ({
    className = undefined,
    disabled = false,
    expanded = undefined,
    icon,
    id,
    isToggle = false,
    keepSelection = false,
    label = id,
    onClick,
    showBadge = false,
    style = undefined,
    supportedIn3D = false,
    touchTarget = false,
  }: ToolButtonProps) =>
    (isInnerEngravingMode && !supportedIn3D) || (workarea === 'fbg1' && id === 'Preview') ? null : (
      <LeftPanelButton
        active={activeButton === id}
        className={className}
        disabled={disabled}
        expanded={expanded}
        icon={icon}
        id={`left-${id}`}
        isToggle={isToggle}
        onClick={() => {
          if (!keepSelection) selectionManager.clearSelection();

          onClick();
        }}
        showBadge={showBadge}
        style={style}
        title={label}
        // inner engraving keeps the desktop sizes
        touchTarget={touchTarget && !isInnerEngravingMode}
      />
    );

  return (
    <ToolbarRail className={classNames(className, { [styles.touchRail]: !isInnerEngravingMode })}>
      {renderToolButton({
        disabled: isDrawing || isStarting,
        icon: <LeftPanelIcons.Camera />,
        id: 'Preview',
        isToggle: true,
        label: t.label.preview,
        onClick: async () => handlePreviewClick(),
        supportedIn3D: true,
        touchTarget: true,
      })}
      {renderToolButton({
        icon: <LeftPanelIcons.Cursor />,
        id: 'Cursor',
        isToggle: true,
        label: `${t.label.cursor} (V)`,
        onClick: FnWrapper.useSelectTool,
        supportedIn3D: true,
        touchTarget: true,
      })}
      {renderToolButton({
        icon: <LeftPanelIcons.Photo />,
        id: 'Photo',
        label: `${t.label.photo} (I)`,
        onClick: FnWrapper.importEditorImage,
        supportedIn3D: true,
        touchTarget: true,
      })}
      <LeftPanelButtonGroup
        active={activeButton === 'Text' || activeButton === 'FitText'}
        hint={t.text_tool_options_hint}
        id="left-Text"
        menuLabel={t.label.text_tools}
        options={[
          {
            icon: <LeftPanelIcons.Text />,
            id: 'Text',
            label: t.label.text,
            onClick: () => {
              if (isInnerEngravingMode) {
                insertDefault3dText('text');
              } else {
                startDrawing('text');
              }
            },
            title: t.label.text,
          },
          {
            icon: <LeftPanelIcons.TextBox />,
            id: 'FitText',
            label: t.label.fit_text,
            onClick: () => {
              if (isInnerEngravingMode) {
                insertDefault3dText('fit-text');
              } else {
                startDrawing('fit-text');
              }
            },
          },
        ]}
        shortcut="T"
        touchTarget={!isInnerEngravingMode}
      />
      {renderToolButton({
        expanded: drawerMode === 'element-panel',
        icon: <LeftPanelIcons.Element />,
        id: 'Element',
        // the E key opens the panel with the selection kept, and Save selection needs it
        keepSelection: true,
        label: `${t.label.elements} (E)`,
        onClick: () => toggleDrawerMode('element-panel'),
        supportedIn3D: true,
        touchTarget: true,
      })}
      {!isInnerEngravingMode && <div aria-hidden="true" className={styles.groupDivider} />}
      {renderToolButton({
        icon: <LeftPanelIcons.Rect />,
        id: 'Rectangle',
        isToggle: true,
        label: `${t.label.rect} (M)`,
        onClick: () => startDrawing('rect'),
        touchTarget: true,
      })}
      {renderToolButton({
        icon: <LeftPanelIcons.Oval />,
        id: 'Ellipse',
        isToggle: true,
        label: `${t.label.oval} (C)`,
        onClick: () => startDrawing('ellipse'),
        touchTarget: true,
      })}
      {renderToolButton({
        icon: <LeftPanelIcons.Polygon />,
        id: 'Polygon',
        isToggle: true,
        label: t.label.polygon,
        onClick: () => startDrawing('polygon'),
        touchTarget: true,
      })}
      {renderToolButton({
        icon: <LeftPanelIcons.Line />,
        id: 'Line',
        isToggle: true,
        label: `${t.label.line} (\\)`,
        onClick: () => startDrawing('line'),
        touchTarget: true,
      })}
      {renderToolButton({
        icon: <LeftPanelIcons.Draw />,
        id: 'Pen',
        isToggle: true,
        label: `${t.label.pen} (P)`,
        onClick: () => startDrawing('path'),
        touchTarget: true,
      })}
      {!isInnerEngravingMode && <div aria-hidden="true" className={styles.groupDivider} />}
      {renderToolButton({
        expanded: drawerMode === 'ai-generate',
        icon: <LeftPanelIcons.AiGenerate />,
        id: 'AiGenerate',
        label: lang.beambox.ai_generate.header.title,
        onClick: () => toggleDrawerMode('ai-generate'),
        touchTarget: true,
      })}
      {renderToolButton({
        expanded: drawerMode === 'generator',
        icon: <GeneratorIcons.Generator />,
        id: 'Generator',
        label: lang.generators.title,
        onClick: () => toggleDrawerMode('generator'),
        // only the material test generator has a 3D version, and it is still in development
        supportedIn3D: isUvDev(),
        touchTarget: true,
      })}
      {renderToolButton({
        disabled: isSymbolEditing,
        expanded: drawerMode === 'symbols',
        icon: <LeftPanelIcons.Symbols />,
        id: 'Symbols',
        label: lang.symbol.symbols,
        onClick: () => toggleDrawerMode('symbols'),
        touchTarget: true,
      })}
      {hasPassthroughExtension &&
        renderToolButton({
          icon: <LeftPanelIcons.PassThrough />,
          id: 'PassThrough',
          label: t.label.pass_through,
          onClick: () => showPassThrough(FnWrapper.useSelectTool),
        })}
      {isParamsLabelDev() &&
        renderToolButton({
          icon: <LeftPanelIcons.Text />,
          id: 'ParamsLabel',
          label: tTag.params_label,
          onClick: () => createParamsLabel(100, 250),
        })}

      <div className={styles.separator} />

      {renderToolButton({
        disabled: !objectList.isAvailable,
        expanded: drawerMode === 'object-list',
        icon: <LeftPanelIcons.ObjectList />,
        // OBJECT_LIST_TRIGGER_ID: the panel returns focus here when it closes
        id: 'ObjectList',
        // finding and selecting artwork works on the current selection
        keepSelection: true,
        label: objectList.reason ?? lang.object_list.title,
        onClick: () => toggleDrawerMode('object-list'),
        touchTarget: true,
      })}
      {renderToolButton({
        icon: (
          <>
            <LeftPanelIcons.Book />
            {lessonsLeft > 0 && (
              <span className={styles.courseCount} data-course-count>
                {lessonsLeft}
              </span>
            )}
          </>
        ),
        id: 'Flux101',
        label:
          lessonsLeft > 0
            ? sprintf(lang.flux_101.toolbar_label, { count: lessonsLeft, total: LESSONS.length })
            : lang.flux_101.title,
        onClick: () => showFlux101(),
        touchTarget: true,
      })}
      {renderToolButton({
        className: styles.beamy,
        expanded: drawerMode === 'ai-chat',
        icon: <LeftPanelIcons.Beamy />,
        id: 'Beamy',
        label: lang.beamy.ask_assistant,
        onClick: () => toggleDrawerMode('ai-chat'),
        supportedIn3D: true,
        touchTarget: true,
      })}
    </ToolbarRail>
  );
};

export default memo(DrawingToolButtonGroup);
