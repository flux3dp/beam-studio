import React, { useCallback, useEffect } from 'react';

import { AuditOutlined, PartitionOutlined, ScissorOutlined, SlidersOutlined } from '@ant-design/icons';
import { Button, ConfigProvider } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match, P } from 'ts-pattern';

import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import textPathEdit from '@core/app/actions/beambox/textPathEdit';
import Dialog from '@core/app/actions/dialog-caller';
import {
  addCanvasImageAsReference,
  USE_IN_AI_CREATE_ID,
} from '@core/app/components/AiGenerate/utils/addCanvasImageAsReference';
import { craftLabel, openCraft } from '@core/app/components/CraftTools/store';
import { labels as gradientLabels } from '@core/app/components/dialogs/ApplyGradientProfile/copy';
import { showArrayModal } from '@core/app/components/dialogs/ArrayModal';
import {
  showCurvePanel,
  showRotaryWarped,
  showSharpenPanel,
  showUpscaleModal,
} from '@core/app/components/dialogs/image';
import { showIntersectionTrim } from '@core/app/components/dialogs/IntersectionTrim';
import { captureTrim } from '@core/app/components/dialogs/IntersectionTrim/session';
import { showOffsetModal } from '@core/app/components/dialogs/OffsetModal';
import { showSimplifyPreview } from '@core/app/components/dialogs/SimplifyPreview';
import { showTracePreview } from '@core/app/components/dialogs/TracePreview';
import { maskPair } from '@core/app/components/ImageEditPanel/shapeMask/geometry';
import SelectionPreview from '@core/app/components/ImageEditPanel/shapeMask/SelectionPreview';
import ShapeMaskIcon from '@core/app/components/ImageEditPanel/shapeMask/ShapeMaskIcon';
import { canMakeStamp, stampMembers } from '@core/app/components/StampMakerPanel/selection';
import { textButtonTheme } from '@core/app/constants/antd-config';
import { CanvasElements } from '@core/app/constants/canvasElements';
import ActionPanelIcons from '@core/app/icons/action-panel/ActionPanelIcons';
import * as ImageActionIcons from '@core/app/icons/action-panel/image';
import { isMobile } from '@core/app/stores/screenStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { bitmapSource, isBitmap, isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { BatchCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { autoFit } from '@core/app/svgedit/operations/autoFit';
import disassembleUse from '@core/app/svgedit/operations/disassembleUse';
import selectionManager from '@core/app/svgedit/selection';
import { SymbolAttr } from '@core/app/svgedit/symbolDef/constants';
import { getConvertBlockReason } from '@core/app/svgedit/symbolDef/convertCheck';
import { convertSelectedToSymbol, getConvertBlockMessage } from '@core/app/svgedit/symbolDef/convertToSymbol';
import { enterSymbolEditMode } from '@core/app/svgedit/symbolDef/editMode/session';
import { getSelectedInstanceParts } from '@core/app/svgedit/symbolDef/getters';
import { addFileSymbolToLibrary } from '@core/app/svgedit/symbolDef/library/actions';
import { unlinkSelectedSymbols } from '@core/app/svgedit/symbolDef/unlinkSymbol';
import { supportsCurve } from '@core/app/svgedit/text/curve/model';
import textEdit from '@core/app/svgedit/text/textedit';
import { isNounProjectElement } from '@core/app/svgedit/utils/nounProject';
import { fluxIDEvents, getCurrentUser } from '@core/helpers/api/flux-id';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { convertSvgToImage } from '@core/helpers/convertToImage';
import { isSingleLineFont, SINGLE_LINE_FONT_ATTR } from '@core/helpers/fonts/singleLineFont';
import { onGradientLayer } from '@core/helpers/gradient-calibration/eligibility';
import { canUseSelectedBitmap, replaceImageToFit, saveProcessedPng } from '@core/helpers/image/selectedBitmap';
import imageEdit from '@core/helpers/image-edit';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import {
  ARRAY_SUPPORTED_IN_3D,
  getActionsPanelType,
  SMART_NEST_SUPPORTED_IN_3D,
} from '@core/helpers/menubar/arrayNestAvailability';
import {
  convertSvgToPath,
  convertTempGroupToPath,
  convertTextToPath,
  dispatchConvertToPath,
} from '@core/helpers/path/convertToPath';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useForceUpdate from '@core/helpers/use-force-update';
import useI18n from '@core/helpers/useI18n';
import { getVariableTextType } from '@core/helpers/variableText';
import dialog from '@core/implementations/dialog';
import type { ICommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';
import { VariableTextType } from '@core/interfaces/ObjectPanel';

import styles from './ActionsPanel.module.scss';
import ObjectPanelController from './contexts/ObjectPanelController';
import HintTooltip, { type DockHintGeometry } from './HintTooltip';
import ObjectPanelItem from './ObjectPanelItem';
import OutlineOptions from './OutlineOptions';
import notifyTextMovedToPathLayers from './utils/notifyTextMovedToPathLayers';

let svgCanvas: ISVGCanvas;
let svgEditor: ISVGEditor;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
  svgEditor = globalSVG.Editor;
});

interface Props {
  dockGeometry?: DockHintGeometry;
  elem: SVGElement;
  is3d?: boolean;
  onCurveText?: () => void;
  typeOverride?: string;
}

interface ButtonOpts {
  /** Mobile only: accessible name when mobileLabel shortens the label */
  ariaLabel?: string;
  autoClose?: boolean;
  /** Shown as a tooltip on desktop while the button is enabled; replaces the native title */
  description?: string;
  isDisabled?: boolean;
  isFullLine?: boolean;
  mobileLabel?: string;
  /** Put the full command name above the description in the tooltip */
  nameInTooltip?: boolean;
  preview?: React.ReactNode;
  supportedIn3D?: boolean;
  tooltipIfDisabled?: string;
}

interface Section {
  buttons: React.JSX.Element[];
  title?: string;
}

const ActionsPanel = ({ dockGeometry, elem, is3d, onCurveText, typeOverride }: Props): React.JSX.Element => {
  const i18n = useI18n();
  const forceUpdate = useForceUpdate();
  const panelType = getActionsPanelType(elem, typeOverride);
  const tab = i18n.tab_panel.title;
  const lang = i18n.beambox.right_panel.object_panel.actions_panel;
  const sectionTitle = i18n.beambox.right_panel.object_panel.section_title;
  const tSymbol = i18n.symbol;
  const canConvertToSymbol = useSelectedElementStore((state) => state.canConvertToSymbol);
  const pickImage = () => {
    setTimeout(() => ObjectPanelController.updateActiveKey(null), 300);

    const option = {
      filters: [
        {
          extensions: ['png', 'jpg', 'jpeg', 'jpe', 'jif', 'jfif', 'jfi', 'bmp', 'jp2', 'j2k', 'jpf', 'jpx', 'jpm'],
          name: 'Images',
        },
      ],
    };

    return dialog.getFileFromDialog(option);
  };

  const replaceImage = async (): Promise<void> => {
    const fileBlob = await pickImage();

    if (fileBlob) svgEditor.replaceBitmap(fileBlob, elem);
  };

  const renderButtons = useCallback(
    (
      id: string,
      label: string,
      onClick: () => void,
      icon: React.JSX.Element,
      mobileIcon: React.JSX.Element,
      {
        ariaLabel,
        autoClose,
        description,
        isDisabled,
        isFullLine,
        mobileLabel,
        nameInTooltip = false,
        preview,
        supportedIn3D = false,
        tooltipIfDisabled,
      }: ButtonOpts = {},
    ): React.JSX.Element => {
      const disabled = isDisabled || (is3d && !supportedIn3D);
      const disabledReason = isDisabled ? tooltipIfDisabled : undefined;

      return isMobile() ? (
        <ObjectPanelItem.Item
          ariaLabel={ariaLabel}
          autoClose={autoClose}
          content={mobileIcon}
          disabled={disabled}
          id={id}
          key={id}
          label={mobileLabel || label}
          onClick={onClick}
        />
      ) : (
        <HintTooltip
          className={classNames(styles['btn-container'], { [styles.half]: !isFullLine })}
          dockGeometry={dockGeometry}
          key={id}
          panelEdge
          preview={preview}
          title={
            disabled ? (
              disabledReason
            ) : description && nameInTooltip ? (
              <>
                <div>{label}</div>
                <div>{description}</div>
              </>
            ) : (
              description
            )
          }
        >
          <Button
            aria-description={disabled ? disabledReason : description}
            block
            className={styles.btn}
            disabled={disabled}
            icon={icon}
            id={id}
            onClick={onClick}
            title={description ? undefined : label}
          >
            <span className={styles.label}>{label}</span>
          </Button>
        </HintTooltip>
      );
    },
    [dockGeometry, is3d],
  );

  const renderAutoFitButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons(
      'auto-fit',
      lang.auto_fit,
      () => autoFit(elem as SVGElement),
      <ActionPanelIcons.AutoFit />,
      <ActionPanelIcons.AutoFit />,
      { autoClose: false, description: lang.auto_fit_desc, isFullLine: true, ...opts },
    );

  const renderArrayButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons('array', lang.array, showArrayModal, <ActionPanelIcons.Array />, <ActionPanelIcons.ArrayMobile />, {
      autoClose: false,
      supportedIn3D: ARRAY_SUPPORTED_IN_3D,
      ...opts,
    });

  const renderOffsetButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons(
      'offset',
      lang.offset,
      showOffsetModal,
      <ImageActionIcons.Offset aria-hidden />,
      <ActionPanelIcons.Offset />,
      { autoClose: false, description: lang.offset_desc, ...opts },
    );

  const renderConvertToPathButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons(
      'to_path',
      lang.to_path,
      () => dispatchConvertToPath(elem, { isToSelect: true, splitText: true }),
      <ActionPanelIcons.ConvertToPath />,
      <ActionPanelIcons.ConvertToPathMobile />,
      { isFullLine: true, ...opts },
    );

  const renderConvertToImageButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons(
      'to_image',
      lang.to_image,
      () => convertSvgToImage({ svgElement: elem as SVGGElement }),
      <ActionPanelIcons.ConvertToImage />,
      <ActionPanelIcons.ConvertToImage />,
      { isFullLine: true, ...opts },
    );

  const renderSmartNestButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons(
      'smart-nest',
      lang.smart_nest,
      () => Dialog.showSvgNestButtons(),
      <ActionPanelIcons.SmartNest />,
      <ActionPanelIcons.SmartNest />,
      { description: lang.smart_nest_desc, isFullLine: true, supportedIn3D: SMART_NEST_SUPPORTED_IN_3D, ...opts },
    );

  const renderTabButton = (opts: ButtonOpts = {}): React.JSX.Element => {
    const isFilled = match(elem.getAttribute('fill'))
      // 'none' for SVG elements
      // 'nullish' for use elements
      .with(P.union('none', P.nullish), () => false)
      .otherwise(() => true);
    const isVariableText = getVariableTextType(elem) !== VariableTextType.NONE;
    const tooltipIfDisabled =
      isFilled && isVariableText
        ? lang.disabled_by_infilled_and_variable_text
        : isFilled
          ? lang.disabled_by_infilled
          : lang.disabled_by_variable_text;

    return renderButtons(
      'tab',
      tab,
      async () => {
        let bbox = (elem as SVGSVGElement).getBBox();
        let command: ICommand | undefined;

        // Convert to path if it's not a path
        if (!(elem instanceof SVGPathElement)) {
          const { bbox: newBbox, command: subCommand } = (await dispatchConvertToPath(elem, {
            addToHistory: false,
            isToSelect: true,
          }))!;

          bbox = newBbox;
          command = subCommand;
        }

        Dialog.showTabPanel({
          bbox,
          command,
          onClose: () => {
            selectionManager.clearSelection();
          },
        });
      },
      <ActionPanelIcons.Tab />,
      <ActionPanelIcons.Tab />,
      {
        description: lang.tab_desc,
        isDisabled: isFilled || isVariableText,
        isFullLine: true,
        ...opts,
        tooltipIfDisabled,
      },
    );
  };

  const renderImageActions = (): Section[] => {
    const isShading = elem.getAttribute('data-shading') === 'true';
    // Signed out, the AI tools open the sign-in dialog first; say so before the click
    const aiSignInHint = (label: string) =>
      getCurrentUser() ? undefined : sprintf(i18n.flux_id_login.ai_image_sign_in, label);
    const content = {
      array: renderArrayButton(),
      autoFit: renderAutoFitButton(),
      'bg-removal': renderButtons(
        'bg-removal',
        lang.ai_bg_removal,
        () => imageEdit.removeBackground(elem as SVGImageElement),
        <ActionPanelIcons.BackgroundRemoval />,
        <ActionPanelIcons.BackgroundRemoval />,
        {
          description: aiSignInHint(lang.ai_bg_removal),
          isFullLine: true,
          mobileLabel: lang.ai_bg_removal_short,
          supportedIn3D: true,
        },
      ),
      crop: renderButtons(
        'crop',
        lang.crop,
        () => Dialog.showCropPanel(),
        <ActionPanelIcons.Crop />,
        <ActionPanelIcons.Crop />,
        { autoClose: false },
      ),
      grading: renderButtons(
        'grading',
        lang.grading,
        showCurvePanel,
        <ActionPanelIcons.Grading />,
        <ActionPanelIcons.Brightness />,
        { autoClose: false, isFullLine: true, mobileLabel: lang.brightness, supportedIn3D: true },
      ),
      imageEditPanel: renderButtons(
        'imageEditPanel',
        i18n.image_edit_panel.title,
        () => Dialog.showImageEditPanel(),
        <ActionPanelIcons.EditImage />,
        <ActionPanelIcons.EditImage />,
        { mobileLabel: lang.ai_bg_removal_short, supportedIn3D: true },
      ),
      invert: renderButtons(
        'invert',
        lang.invert,
        () => imageEdit.colorInvert(elem as SVGImageElement),
        <ImageActionIcons.Invert aria-hidden />,
        <ActionPanelIcons.Invert />,
        { supportedIn3D: true },
      ),
      offset: renderOffsetButton(),
      potrace: renderButtons(
        'potrace',
        lang.outline,
        () => imageEdit.potrace(elem as SVGImageElement),
        <ImageActionIcons.Outline aria-hidden />,
        <ActionPanelIcons.Outline />,
        { description: lang.outline_desc, mobileLabel: lang.outline_mobile },
      ),
      replace_with: renderButtons(
        'replace_with',
        lang.replace_with,
        replaceImage,
        <ActionPanelIcons.Replace />,
        <ActionPanelIcons.ReplaceMobile />,
        { autoClose: false, isFullLine: true, mobileLabel: lang.replace_with_short, supportedIn3D: true },
      ),
      sharpen: renderButtons(
        'sharpen',
        lang.sharpen,
        showSharpenPanel,
        <ActionPanelIcons.Sharpen />,
        <ActionPanelIcons.SharpenMobile />,
        { autoClose: false, supportedIn3D: true },
      ),
      smartNest: renderSmartNestButton(),
      trace: renderButtons(
        'trace',
        lang.trace,
        () => imageEdit.traceImage(elem as SVGImageElement),
        <ImageActionIcons.Trace aria-hidden />,
        <ActionPanelIcons.Trace />,
        {
          description: lang.trace_desc,
          isDisabled: isShading,
          mobileLabel: lang.trace_mobile,
          tooltipIfDisabled: lang.disabled_by_gradient,
        },
      ),
      trapezoid: renderButtons(
        'trapezoid',
        i18n.beambox.photo_edit_panel.rotary_warped,
        () => showRotaryWarped(elem as SVGImageElement),
        <ImageActionIcons.RotaryWarped aria-hidden />,
        <ActionPanelIcons.RotaryWarped />,
        { isFullLine: true },
      ),
      upscale: renderButtons(
        'upscale',
        lang.ai_upscale,
        () => showUpscaleModal(elem as SVGImageElement),
        <ActionPanelIcons.Upscale />,
        <ActionPanelIcons.Upscale />,
        { description: aiSignInHint(lang.ai_upscale), isFullLine: true, mobileLabel: lang.ai_upscale_short },
      ),
      useInAiCreate: renderButtons(
        USE_IN_AI_CREATE_ID,
        lang.use_in_ai_create,
        () => addCanvasImageAsReference(elem),
        <ActionPanelIcons.AiCreate />,
        <ActionPanelIcons.AiCreate />,
        { ariaLabel: lang.use_in_ai_create, isFullLine: true, mobileLabel: i18n.beambox.ai_generate.header.title },
      ),
    };

    if (isMobile()) {
      const contentOrder: Array<keyof typeof content> = [
        'autoFit',
        'replace_with',
        'potrace',
        'grading',
        'sharpen',
        'crop',
        'offset',
        'invert',
        'array',
        'trace',
        'bg-removal',
        'upscale',
        // an ordinary 2D bitmap only, not a 3D projection
        ...(is3d ? [] : (['useInAiCreate'] as const)),
        'smartNest',
        'trapezoid',
      ];

      return [{ buttons: contentOrder.map((key) => content[key]) }];
    }

    const bitmapActions: React.JSX.Element[] = [];
    const conversions = [content.trace];
    const canPreview = !is3d && isBitmap(elem) && canUseSelectedBitmap(elem);

    conversions.push(
      canPreview ? (
        <div className={classNames(styles['btn-container'], styles.half, styles.outline)} key="outline">
          {content.potrace}
          <OutlineOptions element={elem} />
        </div>
      ) : (
        content.potrace
      ),
    );

    if (!is3d && isBitmap(elem)) {
      const opts = {
        isDisabled: !canPreview,
        isFullLine: true,
        tooltipIfDisabled: lang.bitmap_unavailable,
      };

      conversions.push(
        renderButtons(
          'trace-preview',
          i18n.trace_preview.title,
          () => showTracePreview(elem),
          <ImageActionIcons.TracePreview aria-hidden />,
          <ImageActionIcons.TracePreview aria-hidden />,
          { ...opts, description: i18n.trace_preview.description, isFullLine: false, nameInTooltip: true },
        ),
        renderButtons(
          'trace-centerline',
          i18n.trace_preview.centerline,
          () => showTracePreview(elem, 'centerline'),
          <ImageActionIcons.Centerline aria-hidden />,
          <ImageActionIcons.Centerline aria-hidden />,
          { ...opts, description: i18n.trace_preview.centerline_description, isFullLine: false, nameInTooltip: true },
        ),
      );

      if (!isMobile()) {
        conversions.push(
          renderButtons(
            'apply-gradient-profile',
            gradientLabels().action,
            () =>
              void import('@core/app/components/dialogs/ApplyGradientProfile').then(({ showApplyGradientProfile }) =>
                showApplyGradientProfile(elem),
              ),
            <SlidersOutlined />,
            <SlidersOutlined />,
            {
              ...opts,
              isDisabled: !canPreview || !onGradientLayer(elem),
              tooltipIfDisabled: canPreview ? gradientLabels().image : lang.bitmap_unavailable,
            },
          ),
        );
      }

      bitmapActions.push(
        renderButtons(
          'replace-to-fit',
          lang.replace_fit,
          () => replaceImageToFit(elem, pickImage),
          <ImageActionIcons.ReplaceFit aria-hidden />,
          <ImageActionIcons.ReplaceFit aria-hidden />,
          { ...opts, description: lang.replace_fit_desc },
        ),
        renderButtons(
          'save-processed-png',
          lang.save_processed_png,
          () => saveProcessedPng(elem),
          <ImageActionIcons.SavePng aria-hidden />,
          <ImageActionIcons.SavePng aria-hidden />,
          { ...opts, description: lang.save_processed_png_desc },
        ),
      );
    }

    return [
      {
        buttons: [
          content.replace_with,
          content.offset,
          content.array,
          content.imageEditPanel,
          content.crop,
          content.sharpen,
          content.invert,
          content.grading,
          ...bitmapActions,
        ],
        title: sectionTitle.actions,
      },
      {
        buttons: conversions,
        title: sectionTitle.conversions,
      },
      {
        buttons: [content['bg-removal'], content.upscale, ...(is3d ? [] : [content.useInAiCreate]), content.trapezoid],
        title: sectionTitle.optimizations,
      },
    ];
  };

  const renderTextActions = (): Section[] => {
    const isVariableText = getVariableTextType(elem) !== VariableTextType.NONE;
    const tooltipIfDisabled = lang.disabled_by_variable_text;
    // welding unites filled areas, which open single-line strokes do not have
    const isSingleLine = isSingleLineFont(elem);
    const curve = i18n.beambox.right_panel.object_panel.text_curve;

    return [
      {
        buttons: [
          renderOffsetButton(),
          renderArrayButton(),
          ...(is3d || !onCurveText
            ? []
            : [
                renderButtons(
                  'curve-text',
                  curve.title,
                  onCurveText,
                  <ActionPanelIcons.CreateTextpath />,
                  <ActionPanelIcons.CreateTextpath />,
                  {
                    autoClose: false,
                    isDisabled: isVariableText || !supportsCurve(elem),
                    tooltipIfDisabled: curve.unsupported,
                  },
                ),
              ]),
          renderButtons(
            'weld',
            lang.weld_text,
            () => convertTextToPath(elem, { isToSelect: true, weldingTexts: true }),
            <ActionPanelIcons.WeldText />,
            <ActionPanelIcons.WeldText />,
            {
              description: lang.weld_text_desc,
              isDisabled: isVariableText || isSingleLine,
              isFullLine: !onCurveText,
              nameInTooltip: true,
              tooltipIfDisabled: isVariableText ? tooltipIfDisabled : lang.disabled_by_single_line_font,
            },
          ),
        ],
        title: sectionTitle.actions,
      },
      {
        buttons: [
          renderConvertToPathButton({ isDisabled: isVariableText, isFullLine: false, tooltipIfDisabled }),
          renderConvertToImageButton({ isDisabled: isVariableText, isFullLine: false, tooltipIfDisabled }),
        ],
        title: sectionTitle.conversions,
      },
      {
        buttons: [
          renderSmartNestButton(),
          renderAutoFitButton({ isFullLine: false }),
          renderTabButton({ isFullLine: false }),
        ],
        title: sectionTitle.optimizations,
      },
    ];
  };

  const renderTextOnPathActions = (): Section[] => [
    {
      buttons: [
        renderButtons(
          'edit_path',
          lang.edit_path,
          () => textPathEdit.editPath(elem as SVGGElement),
          <ActionPanelIcons.EditPath />,
          <ActionPanelIcons.EditPathMobile />,
          { isFullLine: true },
        ),
        renderButtons(
          'detach_path',
          lang.detach_path,
          () => {
            const { path, text } = textPathEdit.detachText(elem as SVGGElement);

            textEdit.renderText(text);

            if (path) selectionManager.multiSelect([text, path]);
            else selectionManager.selectOnly([text], true);
          },
          <ActionPanelIcons.DecomposeTextpath />,
          <ActionPanelIcons.DecomposeTextpath />,
          { isFullLine: true, mobileLabel: lang.detach_path_short },
        ),
        renderArrayButton({ isFullLine: true }),
      ],
      title: sectionTitle.actions,
    },
    {
      buttons: [renderConvertToPathButton({ isFullLine: false }), renderConvertToImageButton({ isFullLine: false })],
      title: sectionTitle.conversions,
    },
    {
      buttons: [renderSmartNestButton(), renderAutoFitButton()],
      title: sectionTitle.optimizations,
    },
  ];

  const renderPathActions = (): Section[] => [
    {
      buttons: [
        renderOffsetButton(),
        renderArrayButton(),
        renderButtons(
          'edit_path',
          lang.edit_path,
          () => svgCanvas.pathActions.toEditMode(elem),
          <ActionPanelIcons.EditPath />,
          <ActionPanelIcons.EditPathMobile />,
          {
            isDisabled: isNounProjectElement(elem),
            tooltipIfDisabled: lang.disabled_by_noun_project,
          },
        ),
        renderButtons(
          'decompose_path',
          lang.decompose_path,
          () => svgCanvas.decomposePath(),
          <ActionPanelIcons.Decompose />,
          <ActionPanelIcons.DecomposeMobile />,
          { description: lang.decompose_path_desc, nameInTooltip: true },
        ),
      ],
      title: sectionTitle.actions,
    },
    {
      buttons: [renderConvertToImageButton()],
      title: sectionTitle.conversions,
    },
    {
      buttons: [
        renderButtons(
          'simplify',
          lang.simplify,
          () => svgCanvas.simplifyPath(),
          <ActionPanelIcons.Simplify />,
          <ActionPanelIcons.SimplifyMobile />,
          { description: lang.simplify_desc, isFullLine: true, nameInTooltip: true },
        ),
        ...(is3d || isMobile()
          ? []
          : [
              renderButtons(
                'simplify-preview',
                i18n.simplify_preview.button,
                () => showSimplifyPreview(elem as SVGPathElement),
                <ImageActionIcons.TracePreview aria-hidden />,
                <ImageActionIcons.TracePreview aria-hidden />,
                {
                  description: i18n.simplify_preview.description,
                  isDisabled: isNounProjectElement(elem),
                  isFullLine: true,
                  tooltipIfDisabled: lang.disabled_by_noun_project,
                },
              ),
            ]),
        renderSmartNestButton(),
        renderAutoFitButton({ isFullLine: false }),
        renderTabButton({ isFullLine: false }),
      ],
      title: sectionTitle.optimizations,
    },
  ];

  const renderCommonSvgActions = (): Section[] => [
    {
      buttons: [renderOffsetButton(), renderArrayButton()],
      title: sectionTitle.actions,
    },
    {
      buttons: [renderConvertToPathButton({ isFullLine: false }), renderConvertToImageButton({ isFullLine: false })],
      title: sectionTitle.conversions,
    },
    {
      buttons: [
        renderSmartNestButton(),
        renderAutoFitButton({ isFullLine: false }),
        renderTabButton({ isFullLine: false }),
      ],
      title: sectionTitle.optimizations,
    },
  ];

  const renderUseActions = (): Section[] => {
    const isVariableText = getVariableTextType(elem) !== VariableTextType.NONE;
    const tooltipIfDisabled = lang.disabled_by_variable_text;

    return [
      {
        buttons: [
          renderOffsetButton(),
          renderArrayButton(),
          renderButtons(
            'disassemble_use',
            lang.disassemble_use,
            () => disassembleUse(),
            <ActionPanelIcons.Disassemble />,
            <ActionPanelIcons.DisassembleMobile />,
            {
              description: lang.disassemble_use_desc,
              isDisabled: isVariableText,
              isFullLine: true,
              nameInTooltip: true,
              tooltipIfDisabled,
            },
          ),
        ],
        title: sectionTitle.actions,
      },
      {
        buttons: [renderConvertToImageButton({ isDisabled: isVariableText, tooltipIfDisabled })],
        title: sectionTitle.conversions,
      },
      {
        buttons: [
          renderSmartNestButton(),
          renderAutoFitButton({ isFullLine: false }),
          renderTabButton({ isFullLine: false }),
        ],
        title: sectionTitle.optimizations,
      },
    ];
  };

  const renderSymbolInstanceActions = (): Section[] => {
    // a part of the instance: all parts share the definition and the transform
    const part = getSelectedInstanceParts(elem)![0];

    return [
      {
        buttons: [
          renderButtons(
            'edit_symbol',
            tSymbol.edit,
            () => enterSymbolEditMode(part.getAttribute(SymbolAttr.ref)!, part),
            <ActionPanelIcons.SymbolEdit />,
            <ActionPanelIcons.SymbolEditMobile />,
            { isFullLine: true },
          ),
          renderArrayButton({ isFullLine: true }),
          renderButtons(
            'unlink_symbol',
            tSymbol.unlink,
            () => unlinkSelectedSymbols(),
            <ActionPanelIcons.SymbolUnlink viewBox="1 1 20 20" />,
            <ActionPanelIcons.SymbolUnlinkMobile />,
            { isFullLine: true },
          ),
          renderButtons(
            'add_symbol_to_library',
            tSymbol.add_to_library,
            () => addFileSymbolToLibrary(part.getAttribute(SymbolAttr.ref)!),
            <ActionPanelIcons.SymbolAddToLibrary />,
            <ActionPanelIcons.SymbolAddToLibraryMobile />,
            { isFullLine: true },
          ),
        ],
        title: sectionTitle.actions,
      },
    ];
  };

  const renderGroupActions = (): Section[] => [
    {
      buttons: [renderOffsetButton(), renderArrayButton()],
      title: sectionTitle.actions,
    },
    {
      buttons: [renderConvertToImageButton()],
      title: sectionTitle.conversions,
    },
    {
      buttons: [renderSmartNestButton(), renderAutoFitButton()],
      title: sectionTitle.optimizations,
    },
  ];

  const renderMultiSelectActions = (): Section[] => {
    const children = Array.from(elem.childNodes) as SVGElement[];
    const onlyPaths = children.every((child) => child.nodeName === 'path');
    const onlyTexts = children.every((child) => child.nodeName === 'text');
    const isAllConvertible = children.every(
      (child) =>
        child.nodeName === 'text' ||
        CanvasElements.basicPaths.includes(child.nodeName) ||
        (child.nodeName === 'g' && child.getAttribute('data-textpath-g')),
    );
    const actionButtons: React.JSX.Element[] = [renderOffsetButton(), renderArrayButton()];
    const conversionButtons: React.JSX.Element[] = [];
    const optimizationButtons: React.JSX.Element[] = [];
    const mask = !is3d && maskPair(elem);

    if (mask) {
      const labels = i18n.image_edit_panel.shape_mask;
      const icon = <ShapeMaskIcon />;

      actionButtons.push(
        renderButtons(
          'shape-mask',
          labels.title,
          async () => {
            const { applySelectionMask } = await import('@core/app/components/ImageEditPanel/shapeMask/commit');

            await applySelectionMask(elem);
          },
          icon,
          icon,
          { description: labels.hint, isFullLine: true, preview: <SelectionPreview {...mask} /> },
        ),
      );
    }

    if (children.some((child) => child.nodeName === 'use' && !isBitmapUse(child))) {
      const isDisassembleDisabled = children.every((child) => getVariableTextType(child) !== VariableTextType.NONE);

      actionButtons.push(
        renderButtons(
          'disassemble_use',
          lang.disassemble_use,
          () => disassembleUse(),
          <ActionPanelIcons.Disassemble />,
          <ActionPanelIcons.DisassembleMobile />,
          {
            description: lang.disassemble_use_desc,
            isDisabled: isDisassembleDisabled,
            isFullLine: true,
            nameInTooltip: true,
            tooltipIfDisabled: lang.disabled_by_variable_text,
          },
        ),
      );
    }

    const texts = children.filter((child) => child.nodeName === 'text');
    const textCount = texts.length;
    const pathLikeCount = children.filter((child) => CanvasElements.basicPaths.includes(child.nodeName)).length;

    if (textCount >= 1 && pathLikeCount >= 1) {
      const isVariableText = texts.some((text) => getVariableTextType(text) !== VariableTextType.NONE);

      actionButtons.push(
        renderButtons(
          'create_textpath',
          lang.create_textpath,
          () => {
            // Note: ungroupTempGroup returns elements in reverse order
            const elements = selectionManager.ungroupTempGroup(elem);
            const textElements = elements.filter((el) => el.nodeName === 'text').reverse();
            const pathLikeElements = elements.filter((el) => CanvasElements.basicPaths.includes(el.nodeName)).reverse();
            const pairCount = Math.min(textElements.length, pathLikeElements.length);
            const batchCommand = new BatchCommand('Create Text on Path');
            const resultGroups: SVGElement[] = [];
            // the text joins the path's layer: collect where it moved to tell the user once
            const movedTo: string[] = [];

            for (let i = 0; i < pairCount; i++) {
              let path = pathLikeElements[i];
              const textLayer = getObjectLayer(textElements[i] as SVGElement);
              const pathLayer = getObjectLayer(path as SVGElement);

              if (pathLayer && textLayer?.elem !== pathLayer.elem) movedTo.push(pathLayer.title);

              if (path.nodeName !== 'path') {
                path = convertSvgToPath(path, { parentCmd: batchCommand }).path!;
              }

              textPathEdit.attachTextToPath(textElements[i], path, { parentCmd: batchCommand });
              updateElementColor(textElements[i]);
              resultGroups.push(selectionManager.getSelectedElements()[0]);
            }

            if (!batchCommand.isEmpty()) {
              undoManager.addCommandToHistory(batchCommand);
            }

            if (resultGroups.length > 0) {
              selectionManager.multiSelect(resultGroups);
            }

            notifyTextMovedToPathLayers(movedTo);
          },
          <ActionPanelIcons.CreateTextpath />,
          <ActionPanelIcons.CreateTextpath />,
          {
            isDisabled: isVariableText,
            isFullLine: true,
            mobileLabel: lang.create_textpath_short,
            tooltipIfDisabled: lang.disabled_by_variable_text,
          },
        ),
      );
    }

    if (isAllConvertible) {
      const hasVariableText = children.some((child) => getVariableTextType(child) !== VariableTextType.NONE);

      conversionButtons.push(
        renderConvertToPathButton({
          isDisabled: hasVariableText,
          isFullLine: false,
          tooltipIfDisabled: lang.disabled_by_variable_text,
        }),
        renderConvertToImageButton({ isFullLine: false }),
      );
    } else {
      conversionButtons.push(renderConvertToImageButton());
    }

    if (onlyTexts) {
      const hasVariableText = children.some((child) => getVariableTextType(child) !== VariableTextType.NONE);

      actionButtons.push(
        renderButtons(
          'weld',
          lang.weld_text,
          () => convertTempGroupToPath({ element: elem, isToSelect: true, weldingTexts: true }),
          <ActionPanelIcons.WeldText />,
          <ActionPanelIcons.WeldText />,
          {
            description: lang.weld_text_desc,
            isDisabled: hasVariableText,
            isFullLine: true,
            nameInTooltip: true,
            tooltipIfDisabled: lang.disabled_by_variable_text,
          },
        ),
      );
    }

    if (!is3d && !isMobile() && captureTrim(elem)) {
      actionButtons.push(
        renderButtons(
          'trim-intersections',
          i18n.trim_intersections.title,
          () => showIntersectionTrim(elem),
          <ScissorOutlined aria-hidden />,
          <ScissorOutlined aria-hidden />,
          { isFullLine: true },
        ),
      );
    }

    if (onlyPaths) {
      optimizationButtons.push(
        renderButtons(
          'simplify',
          lang.simplify,
          () => svgCanvas.simplifyPath(),
          <ActionPanelIcons.Simplify />,
          <ActionPanelIcons.SimplifyMobile />,
          { description: lang.simplify_desc, isFullLine: true, nameInTooltip: true },
        ),
      );
    }

    return [
      { buttons: actionButtons, title: sectionTitle.actions },
      { buttons: conversionButtons, title: sectionTitle.conversions },
      {
        buttons: [...optimizationButtons, renderSmartNestButton(), renderAutoFitButton()],
        title: sectionTitle.optimizations,
      },
    ];
  };

  // the same dispatch decides Edit > Array / Smart Nest (helpers/menubar/arrayNestAvailability.ts)
  const stampAvailable = !is3d && !isMobile() && canMakeStamp(elem);
  const sections = match(panelType)
    .with('image', renderImageActions)
    .with('text', renderTextActions)
    .with('path', renderPathActions)
    .with('shape', renderCommonSvgActions)
    .with('use', renderUseActions)
    .with('multi', 'group', (kind) => {
      if (getSelectedInstanceParts(elem)) return renderSymbolInstanceActions();

      return kind === 'multi' ? renderMultiSelectActions() : renderGroupActions();
    })
    .with('textpath', renderTextOnPathActions)
    .with(null, () => (stampAvailable ? ([] as Section[]) : null))
    .exhaustive();

  if (
    sections?.length &&
    !is3d &&
    !isMobile() &&
    (panelType === 'shape' ||
      panelType === 'path' ||
      panelType === 'multi' ||
      panelType === 'group' ||
      (panelType === 'use' && elem.getAttribute('data-svg') === 'true' && !isBitmapUse(elem)))
  ) {
    sections[0].buttons.unshift(
      renderButtons(
        'check-cutouts',
        craftLabel('inspect'),
        () => openCraft('inspect'),
        <AuditOutlined aria-hidden />,
        <AuditOutlined />,
        { isFullLine: true },
      ),
    );
    sections[0].buttons.push(
      renderButtons(
        'resize-slots',
        craftLabel('slots'),
        () => openCraft('slots'),
        <PartitionOutlined aria-hidden />,
        <PartitionOutlined />,
        { isFullLine: true },
      ),
    );
  }

  if (sections && stampAvailable) {
    const stamp = renderButtons(
      'stampMakerPanel',
      i18n.stamp_maker_panel.title,
      () => Dialog.showStampMakerPanel(),
      <ImageActionIcons.Stamp aria-hidden />,
      <ActionPanelIcons.Stamp />,
      { isFullLine: true },
    );
    const conversions = sections.find(({ title }) => title === sectionTitle.conversions);

    if (conversions) conversions.buttons.push(stamp);
    else sections.push({ buttons: [stamp], title: sectionTitle.conversions });
  }

  // every 2D type and the multi-selection offer "Convert to Symbol" (docs/prd/symbol.md §5.5)
  if (sections && canConvertToSymbol && !is3d) {
    // a temp group holding an image also holds its selection border rect, which is not content
    const elems =
      elem.getAttribute('data-tempgroup') === 'true'
        ? Array.from(elem.children).filter((child) => child.getAttribute('data-imageborder') !== 'true')
        : [elem];
    const blocked = getConvertBlockReason(elems) !== null;
    const button = renderButtons(
      'convert_to_symbol',
      tSymbol.convert_to_symbol,
      () => convertSelectedToSymbol(),
      // The shared mark is centred at (11, 11) with generous padding in the 24 px asset.
      <ActionPanelIcons.ConvertToSymbol viewBox="1 1 20 20" />,
      <ActionPanelIcons.ConvertToSymbolMobile />,
      { isDisabled: blocked, isFullLine: true, tooltipIfDisabled: getConvertBlockMessage(elems) },
    );
    const conversions = sections.find(({ title }) => title === sectionTitle.conversions);

    if (conversions) conversions.buttons.push(button);
    else sections.splice(Math.min(1, sections.length), 0, { buttons: [button], title: sectionTitle.conversions });
  }

  const imageSource = isBitmap(elem) ? bitmapSource(elem) : null;

  // Watch for changes in the `fill` attribute for path, `data-shading` for image, and variable text and
  // single-line font for text (both disable welding)
  useEffect(() => {
    const attributes = new Set(['fill', 'data-shading', 'data-vt-type', SINGLE_LINE_FONT_ATTR]);

    if (isBitmap(elem)) {
      for (const key of ['href', 'xlink:href', 'mask', 'clip-path', 'data-np', 'filter']) attributes.add(key);
    }

    // MutationObserver's attributeFilter excludes namespaced xlink:href on newly imported images.
    const observer = new MutationObserver((records) => {
      if (records.some(({ attributeName }) => attributeName && attributes.has(attributeName))) forceUpdate();
    });

    if (elem) {
      observer.observe(elem, { attributes: true });
      attributes.add('data-module');

      // A layer can switch between printing and laser while its object stays selected.
      const layers = new Set(stampMembers(elem).map((member) => getObjectLayer(member)?.elem));

      for (const layer of layers) {
        if (layer) observer.observe(layer, { attributeFilter: ['data-module'] });
      }
    }

    if (imageSource && imageSource !== elem) observer.observe(imageSource, { attributes: true });

    // The dash and fill controls edit members inside the temporary selection group.
    if (elem?.matches('g[data-tempgroup="true"]') && elem.childElementCount === 3) {
      for (const name of ['d', 'x1', 'x2', 'y1', 'y2', 'transform', 'stroke-dasharray', 'style']) attributes.add(name);
      for (const member of elem.children) observer.observe(member, { attributes: true });
    }

    return () => observer.disconnect();
  }, [elem, forceUpdate, imageSource]);

  // The AI image tools' sign-in hint depends on the account
  useEffect(() => {
    fluxIDEvents.on('update-user', forceUpdate);

    return () => {
      fluxIDEvents.off('update-user', forceUpdate);
    };
  }, [forceUpdate]);

  if (isMobile()) {
    const content = sections?.flatMap((s) => s.buttons) ?? null;

    return (
      <div className={styles.container}>
        <ObjectPanelItem.Divider />
        {content}
      </div>
    );
  }

  return (
    <div className={styles.panel}>
      <ConfigProvider theme={textButtonTheme}>
        {sections
          ?.filter((s) => s.buttons.length > 0)
          .map(({ buttons, title }, index) => (
            <div className={styles.section} key={title || index}>
              {title && (
                <div aria-level={2} className={styles['section-title']} role="heading">
                  {title}
                </div>
              )}
              <div aria-label={title} className={styles['btns-container']} role="group">
                {buttons}
              </div>
            </div>
          ))}
      </ConfigProvider>
    </div>
  );
};

export default ActionsPanel;
