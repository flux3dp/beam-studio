import React, { useCallback, useEffect } from 'react';

import { Button, ConfigProvider, Tooltip } from 'antd';
import classNames from 'classnames';
import { match, P } from 'ts-pattern';

import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import textPathEdit from '@core/app/actions/beambox/textPathEdit';
import Dialog from '@core/app/actions/dialog-caller';
import { showArrayModal } from '@core/app/components/dialogs/ArrayModal';
import {
  showCurvePanel,
  showRotaryWarped,
  showSharpenPanel,
  showUpscaleModal,
} from '@core/app/components/dialogs/image';
import { showOffsetModal } from '@core/app/components/dialogs/OffsetModal';
import { textButtonTheme } from '@core/app/constants/antd-config';
import { CanvasElements } from '@core/app/constants/canvasElements';
import ActionPanelIcons from '@core/app/icons/action-panel/ActionPanelIcons';
import { isMobile } from '@core/app/stores/screenStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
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
import textEdit from '@core/app/svgedit/text/textedit';
import { isNounProjectElement } from '@core/app/svgedit/utils/nounProject';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { convertSvgToImage } from '@core/helpers/convertToImage';
import { isSingleLineFont, SINGLE_LINE_FONT_ATTR } from '@core/helpers/fonts/singleLineFont';
import imageEdit from '@core/helpers/image-edit';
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
import ObjectPanelItem from './ObjectPanelItem';

let svgCanvas: ISVGCanvas;
let svgEditor: ISVGEditor;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
  svgEditor = globalSVG.Editor;
});

interface Props {
  elem: SVGElement;
  is3d?: boolean;
  typeOverride?: string;
}

interface ButtonOpts {
  autoClose?: boolean;
  isDisabled?: boolean;
  isFullLine?: boolean;
  mobileLabel?: string;
  supportedIn3D?: boolean;
  tooltipIfDisabled?: string;
}

interface Section {
  buttons: React.JSX.Element[];
  title?: string;
}

const ActionsPanel = ({ elem, is3d, typeOverride }: Props): React.JSX.Element => {
  const i18n = useI18n();
  const forceUpdate = useForceUpdate();
  const tab = i18n.tab_panel.title;
  const lang = i18n.beambox.right_panel.object_panel.actions_panel;
  const tSymbol = i18n.symbol;
  const canConvertToSymbol = useSelectedElementStore((state) => state.canConvertToSymbol);
  const replaceImage = async (): Promise<void> => {
    setTimeout(() => ObjectPanelController.updateActiveKey(null), 300);

    const option = {
      filters: [
        {
          extensions: ['png', 'jpg', 'jpeg', 'jpe', 'jif', 'jfif', 'jfi', 'bmp', 'jp2', 'j2k', 'jpf', 'jpx', 'jpm'],
          name: 'Images',
        },
      ],
    };
    const fileBlob = await dialog.getFileFromDialog(option);

    if (fileBlob) svgEditor.replaceBitmap(fileBlob, elem);
  };

  const renderButtons = useCallback(
    (
      id: string,
      label: string,
      onClick: () => void,
      icon: React.JSX.Element,
      mobileIcon: React.JSX.Element,
      { autoClose, isDisabled, isFullLine, mobileLabel, supportedIn3D = false, tooltipIfDisabled }: ButtonOpts = {},
    ): React.JSX.Element => {
      const disabled = isDisabled || (is3d && !supportedIn3D);

      return isMobile() ? (
        <ObjectPanelItem.Item
          autoClose={autoClose}
          content={mobileIcon}
          disabled={disabled}
          id={id}
          key={id}
          label={mobileLabel || label}
          onClick={onClick}
        />
      ) : (
        <Tooltip key={label} title={disabled ? tooltipIfDisabled : undefined}>
          <div className={classNames(styles['btn-container'], { [styles.half]: !isFullLine })}>
            <Button
              block
              className={styles.btn}
              disabled={disabled}
              icon={icon}
              id={id}
              onClick={onClick}
              title={label}
            >
              <span className={styles.label}>{label}</span>
            </Button>
          </div>
        </Tooltip>
      );
    },
    [is3d],
  );

  const renderAutoFitButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons(
      'auto-fit',
      lang.auto_fit,
      () => autoFit(elem as SVGElement),
      <ActionPanelIcons.AutoFit />,
      <ActionPanelIcons.AutoFit />,
      { autoClose: false, isFullLine: true, ...opts },
    );

  const renderArrayButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons('array', lang.array, showArrayModal, <ActionPanelIcons.Array />, <ActionPanelIcons.ArrayMobile />, {
      autoClose: false,
      supportedIn3D: true,
      ...opts,
    });

  const renderOffsetButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons('offset', lang.offset, showOffsetModal, <ActionPanelIcons.Offset />, <ActionPanelIcons.Offset />, {
      autoClose: false,
      ...opts,
    });

  const renderConvertToPathButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons(
      'to_path',
      lang.to_path,
      () => dispatchConvertToPath(elem, { isToSelect: true }),
      <ActionPanelIcons.ConvertToPath />,
      <ActionPanelIcons.ConvertToPathMobile />,
      { isFullLine: true, mobileLabel: lang.outline, ...opts },
    );

  const renderConvertToImageButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons(
      'to_image',
      lang.to_image,
      () => convertSvgToImage({ svgElement: elem as SVGGElement }),
      <ActionPanelIcons.ConvertToImage />,
      <ActionPanelIcons.ConvertToImage />,
      { isFullLine: true, mobileLabel: lang.outline, ...opts },
    );

  const renderSmartNestButton = (opts: ButtonOpts = {}): React.JSX.Element =>
    renderButtons(
      'smart-nest',
      lang.smart_nest,
      () => Dialog.showSvgNestButtons(),
      <ActionPanelIcons.SmartNest />,
      <ActionPanelIcons.SmartNest />,
      { isFullLine: true, ...opts },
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
        isDisabled: isFilled || isVariableText,
        isFullLine: true,
        ...opts,
        tooltipIfDisabled,
      },
    );
  };

  const renderImageActions = (): Section[] => {
    const isShading = elem.getAttribute('data-shading') === 'true';
    const content = {
      array: renderArrayButton(),
      autoFit: renderAutoFitButton(),
      'bg-removal': renderButtons(
        'bg-removal',
        lang.ai_bg_removal,
        () => imageEdit.removeBackground(elem as SVGImageElement),
        <ActionPanelIcons.BackgroundRemoval />,
        <ActionPanelIcons.BackgroundRemovalMobile />,
        { isFullLine: true, mobileLabel: lang.ai_bg_removal_short, supportedIn3D: true },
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
        <ActionPanelIcons.Invert />,
        <ActionPanelIcons.Invert />,
        { supportedIn3D: true },
      ),
      offset: renderOffsetButton(),
      potrace: renderButtons(
        'potrace',
        lang.outline,
        () => imageEdit.potrace(elem as SVGImageElement),
        <ActionPanelIcons.Outline />,
        <ActionPanelIcons.Outline />,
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
      stampMakerPanel: renderButtons(
        'stampMakerPanel',
        i18n.stamp_maker_panel.title,
        () => Dialog.showStampMakerPanel(),
        <ActionPanelIcons.Stamp />,
        <ActionPanelIcons.Stamp />,
        { isFullLine: true },
      ),
      trace: renderButtons(
        'trace',
        lang.trace,
        () => imageEdit.traceImage(elem as SVGImageElement),
        <ActionPanelIcons.Trace />,
        <ActionPanelIcons.Trace />,
        { isDisabled: isShading, tooltipIfDisabled: lang.disabled_by_gradient },
      ),
      trapezoid: renderButtons(
        'trapezoid',
        i18n.beambox.photo_edit_panel.rotary_warped,
        () => showRotaryWarped(elem as SVGImageElement),
        <ActionPanelIcons.RotaryWarped />,
        <ActionPanelIcons.RotaryWarped />,
        { isFullLine: true },
      ),
      upscale: renderButtons(
        'upscale',
        lang.ai_upscale,
        () => showUpscaleModal(elem as SVGImageElement),
        <ActionPanelIcons.Upscale />,
        <ActionPanelIcons.Upscale />,
        { isFullLine: true, mobileLabel: lang.ai_upscale_short },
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
        'smartNest',
        'trapezoid',
      ];

      return [{ buttons: contentOrder.map((key) => content[key]) }];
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
        ],
        title: 'ACTIONS',
      },
      {
        buttons: [content.trace, content.potrace],
        title: 'CONVERSIONS',
      },
      {
        buttons: [content.stampMakerPanel, content['bg-removal'], content.upscale, content.trapezoid],
        title: 'OPTIMIZATIONS',
      },
    ];
  };

  const renderTextActions = (): Section[] => {
    const isVariableText = getVariableTextType(elem) !== VariableTextType.NONE;
    const tooltipIfDisabled = lang.disabled_by_variable_text;
    // welding unites filled areas, which open single-line strokes do not have
    const isSingleLine = isSingleLineFont(elem);

    return [
      {
        buttons: [
          renderOffsetButton(),
          renderArrayButton(),
          renderButtons(
            'weld',
            lang.weld_text,
            () => convertTextToPath(elem, { isToSelect: true, weldingTexts: true }),
            <ActionPanelIcons.WeldText />,
            <ActionPanelIcons.WeldText />,
            {
              isDisabled: isVariableText || isSingleLine,
              isFullLine: true,
              tooltipIfDisabled: isVariableText ? tooltipIfDisabled : lang.disabled_by_single_line_font,
            },
          ),
        ],
        title: 'ACTIONS',
      },
      {
        buttons: [
          renderConvertToPathButton({ isDisabled: isVariableText, isFullLine: false, tooltipIfDisabled }),
          renderConvertToImageButton({ isDisabled: isVariableText, isFullLine: false, tooltipIfDisabled }),
        ],
        title: 'CONVERSIONS',
      },
      {
        buttons: [
          renderSmartNestButton(),
          renderAutoFitButton({ isFullLine: false }),
          renderTabButton({ isFullLine: false }),
        ],
        title: 'OPTIMIZATIONS',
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
            selectionManager.multiSelect([text, path]);
          },
          <ActionPanelIcons.DecomposeTextpath />,
          <ActionPanelIcons.DecomposeTextpath />,
          { isFullLine: true, mobileLabel: lang.detach_path_short },
        ),
        renderArrayButton({ isFullLine: true }),
      ],
      title: 'ACTIONS',
    },
    {
      buttons: [renderConvertToPathButton({ isFullLine: false }), renderConvertToImageButton({ isFullLine: false })],
      title: 'CONVERSIONS',
    },
    {
      buttons: [renderSmartNestButton(), renderAutoFitButton()],
      title: 'OPTIMIZATIONS',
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
        ),
      ],
      title: 'ACTIONS',
    },
    {
      buttons: [renderConvertToImageButton()],
      title: 'CONVERSIONS',
    },
    {
      buttons: [
        renderButtons(
          'simplify',
          lang.simplify,
          () => svgCanvas.simplifyPath(),
          <ActionPanelIcons.Simplify />,
          <ActionPanelIcons.SimplifyMobile />,
          { isFullLine: true },
        ),
        renderSmartNestButton(),
        renderAutoFitButton({ isFullLine: false }),
        renderTabButton({ isFullLine: false }),
      ],
      title: 'OPTIMIZATIONS',
    },
  ];

  const renderCommonSvgActions = (): Section[] => [
    {
      buttons: [renderOffsetButton(), renderArrayButton()],
      title: 'ACTIONS',
    },
    {
      buttons: [renderConvertToPathButton({ isFullLine: false }), renderConvertToImageButton({ isFullLine: false })],
      title: 'CONVERSIONS',
    },
    {
      buttons: [
        renderSmartNestButton(),
        renderAutoFitButton({ isFullLine: false }),
        renderTabButton({ isFullLine: false }),
      ],
      title: 'OPTIMIZATIONS',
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
            { isDisabled: isVariableText, isFullLine: true, tooltipIfDisabled },
          ),
        ],
        title: 'ACTIONS',
      },
      {
        buttons: [renderConvertToImageButton({ isDisabled: isVariableText, tooltipIfDisabled })],
        title: 'CONVERSIONS',
      },
      {
        buttons: [
          renderSmartNestButton(),
          renderAutoFitButton({ isFullLine: false }),
          renderTabButton({ isFullLine: false }),
        ],
        title: 'OPTIMIZATIONS',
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
            <ActionPanelIcons.SymbolUnlink />,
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
        title: 'ACTIONS',
      },
    ];
  };

  const renderGroupActions = (): Section[] => [
    {
      buttons: [renderOffsetButton(), renderArrayButton()],
      title: 'ACTIONS',
    },
    {
      buttons: [renderConvertToImageButton()],
      title: 'CONVERSIONS',
    },
    {
      buttons: [renderSmartNestButton(), renderAutoFitButton()],
      title: 'OPTIMIZATIONS',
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

    if (children.some((child) => child.nodeName === 'use')) {
      const isDisassembleDisabled = children.every((child) => getVariableTextType(child) !== VariableTextType.NONE);

      actionButtons.push(
        renderButtons(
          'disassemble_use',
          lang.disassemble_use,
          () => disassembleUse(),
          <ActionPanelIcons.Disassemble />,
          <ActionPanelIcons.DisassembleMobile />,
          { isDisabled: isDisassembleDisabled, isFullLine: true, tooltipIfDisabled: lang.disabled_by_variable_text },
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

            for (let i = 0; i < pairCount; i++) {
              let path = pathLikeElements[i];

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
            isDisabled: hasVariableText,
            isFullLine: true,
            tooltipIfDisabled: lang.disabled_by_variable_text,
          },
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
          { isFullLine: true },
        ),
      );
    }

    return [
      { buttons: actionButtons, title: 'ACTIONS' },
      { buttons: conversionButtons, title: 'CONVERSIONS' },
      { buttons: [...optimizationButtons, renderSmartNestButton(), renderAutoFitButton()], title: 'OPTIMIZATIONS' },
    ];
  };

  const sections = match(typeOverride ?? elem?.tagName.toLowerCase())
    .with(P.union('image', 'img'), renderImageActions)
    .with('text', renderTextActions)
    .with('path', renderPathActions)
    .with(P.union('rect', 'ellipse', 'polygon', 'line'), renderCommonSvgActions)
    .with('use', renderUseActions)
    .with('g', () =>
      match(elem)
        .when((e) => Boolean(getSelectedInstanceParts(e)), renderSymbolInstanceActions)
        .when((e) => e.getAttribute('data-tempgroup') === 'true', renderMultiSelectActions)
        .when((e) => e.getAttribute('data-textpath-g'), renderTextOnPathActions)
        .otherwise(renderGroupActions),
    )
    .otherwise(() => null);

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
      <ActionPanelIcons.ConvertToSymbol />,
      <ActionPanelIcons.ConvertToSymbolMobile />,
      { isDisabled: blocked, isFullLine: true, tooltipIfDisabled: getConvertBlockMessage(elems) },
    );
    const conversions = sections.find(({ title }) => title === 'CONVERSIONS');

    if (conversions) conversions.buttons.push(button);
    else sections.splice(Math.min(1, sections.length), 0, { buttons: [button], title: 'CONVERSIONS' });
  }

  // Watch for changes in the `fill` attribute for path, `data-shading` for image, and variable text and
  // single-line font for text (both disable welding)
  useEffect(() => {
    const observer = new MutationObserver(() => {
      forceUpdate();
    });

    if (elem) {
      observer.observe(elem, { attributeFilter: ['fill', 'data-shading', 'data-vt-type', SINGLE_LINE_FONT_ATTR] });
    }

    return () => observer.disconnect(); // Cleanup
  }, [elem, forceUpdate]);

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
              {title && <div className={styles['section-title']}>{title}</div>}
              <div className={styles['btns-container']}>{buttons}</div>
            </div>
          ))}
      </ConfigProvider>
    </div>
  );
};

export default ActionsPanel;
