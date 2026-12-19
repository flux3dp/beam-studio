import type { ReactNode } from 'react';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import { ExclamationCircleOutlined, FontSizeOutlined, RightOutlined } from '@ant-design/icons';
import type { RefSelectProps } from 'antd';
import { Button, ConfigProvider, Switch } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import FontFuncs from '@core/app/actions/beambox/font-funcs';
import { formatMissingChars } from '@core/app/actions/beambox/missingGlyphs';
import { VerticalAlign } from '@core/app/actions/beambox/textPathEdit';
import textPathEdit from '@core/app/actions/beambox/textPathEdit';
import dialogCaller from '@core/app/actions/dialog-caller';
import ObjectPanelItem from '@core/app/components/beambox/RightPanel/ObjectPanelItem';
import { iconButtonTheme, selectTheme } from '@core/app/constants/antd-config';
import OptionPanelIcons from '@core/app/icons/option-panel/OptionPanelIcons';
import { useGoogleFontStore } from '@core/app/stores/googleFontStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selector from '@core/app/svgedit/selector';
import textEdit, { isFitText } from '@core/app/svgedit/text/textedit';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import Select from '@core/app/widgets/AntdSelect';
import { getCurrentUser } from '@core/helpers/api/flux-id';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getFontDisplayName, matchesFontName } from '@core/helpers/fonts/fontCatalog';
import fontHelper from '@core/helpers/fonts/fontHelper';
import {
  createGoogleFontObject,
  FONT_FALLBACK_FAMILIES,
  generateGoogleFontPostScriptName,
  generateStyleFromWeightAndItalic,
  getWeightAndStyleFromVariant,
} from '@core/helpers/fonts/fontUtils';
import { googleFontsApiCache } from '@core/helpers/fonts/googleFontsApiCache';
import type { FontOption } from '@core/helpers/fonts/renderTextOptions';
import {
  fontFamilySelectFilterOption,
  getFontFamilyOptions,
  renderTextOptions,
} from '@core/helpers/fonts/renderTextOptions';
import { isAllSingleLineFont, isSingleLineFont, SINGLE_LINE_FONT_ATTR } from '@core/helpers/fonts/singleLineFont';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { getActiveLang } from '@core/helpers/i18n';
import { isSingleLineFontDev } from '@core/helpers/is-dev';
import { updateConfigs } from '@core/helpers/update-configs';
import useI18n from '@core/helpers/useI18n';
import { isVariableTextSupported } from '@core/helpers/variableText';
import type { GeneralFont } from '@core/interfaces/IFont';
import type { TextConfig, TextOption } from '@core/interfaces/ObjectPanel';

import ObjectPanelController from '../../contexts/ObjectPanelController';
import InFillBlock from '../InFillBlock';
import VariableTextBlock from '../VariableTextBlock';

import FitTextAlignBlock from './components/FitTextAlignBlock';
import FontSizeBlock from './components/FontSizeBlock';
import LetterSpacingBlock from './components/LetterSpacingBlock';
import LineSpacingBlock from './components/LineSpacingBlock';
import SingleLineFontBlock from './components/SingleLineFontBlock';
import StartOffsetBlock from './components/StartOffsetBlock';
import TextContentBlock from './components/TextContentBlock';
import VerticalAlignBlock from './components/VerticalAlignBlock';
import { useFontHandlers } from './hooks/useFontHandlers';
import { useMissingGlyphs } from './hooks/useMissingGlyphs';
import styles from './index.module.scss';
import { getDocumentFonts } from './utils/documentFonts';
import { getGoogleFontsPreviewText } from './utils/getGoogleFontsPreviewText';

const eventEmitter = eventEmitterFactory.createEventEmitter('font');

const MORE_FONTS = 'more-google-fonts';

// Localize the inspector without changing the cached labels used by other tools.
// A web specimen may be in a different language. Keep it only when its title matches.
const localizeOption = (option: FontOption, locale: string): FontOption => {
  const family = option.family ?? option.value;
  const name = getFontDisplayName(family, locale);

  if (!name || name === family) return option;

  return {
    ...option,
    label: (
      <div className={styles.localized} title={family}>
        <div className={styles.alias}>{FontFuncs.fontNameMap.get(family) === name ? option.label : name}</div>
        <span className={styles.familyName}>{family}</span>
      </div>
    ),
  };
};

const isLocalFont = (font: GeneralFont) => 'path' in font;

const findFallbackFont = (targetFont: GeneralFont, availableFamilies: string[]): string | undefined =>
  [targetFont.family, ...FONT_FALLBACK_FAMILIES].find((candidate) =>
    availableFamilies.some((local) => local.toLowerCase() === candidate.toLowerCase()),
  );

const isGoogleFontLoaded = (
  fontFamily: string,
  availableFamilies: string[],
  fontHistory: string[],
  sessionLoadedFonts: Set<string>,
): boolean => {
  const fontFamilyLower = fontFamily.toLowerCase();
  const isLocalFont = availableFamilies.some((f) => f.toLowerCase() === fontFamilyLower);

  if (isLocalFont) return false; // Local fonts are not considered "Google fonts"

  const isInHistory = fontHistory.some((h) => h.toLowerCase() === fontFamilyLower);
  const isInSession = sessionLoadedFonts.has(fontFamily);
  const isFontAvailable = document.fonts.check(`1em "${fontFamily}"`);

  return (isInHistory || isInSession) && isFontAvailable;
};

interface Props {
  elem: SVGElement;
  isTextPath?: boolean;
  onSourceChange?: () => void;
  showColorPanel?: boolean;
  textElements: SVGTextElement[];
}

const defaultTextConfigs: TextConfig = {
  fontFamily: { hasMultiValue: false, value: '' },
  fontStyle: { hasMultiValue: false, value: '' },
  id: { hasMultiValue: false, value: '' },
  isVertical: { hasMultiValue: false, value: false },
  startOffset: { hasMultiValue: false, value: 0 },
  verticalAlign: { hasMultiValue: false, value: VerticalAlign.MIDDLE },
};

const TextOptions = ({ elem, isTextPath, onSourceChange, showColorPanel, textElements }: Props) => {
  const lang = useI18n();
  const locale = getActiveLang();
  const langOptionPanel = lang.beambox.right_panel.object_panel.option_panel;
  const isMobile = useIsMobile();
  const moreFontsRef = useRef<HTMLButtonElement>(null);
  const fontFamilySelectRef = useRef<RefSelectProps>(null);
  const fontHistory = useStorageStore((state) => state['font-history']);
  const [fontFamilies, setFontFamilies] = useState<string[]>(() => FontFuncs.requestAvailableFontFamilies());
  const [configs, setConfigs] = useState(defaultTextConfigs);
  const { fontFamily } = configs;
  const workarea = useWorkarea();
  const showVariableText = useMemo(isVariableTextSupported, [workarea]);
  const isAllFitText = useMemo(
    () => textElements.length > 0 && textElements.every((element) => isFitText(element)),
    [textElements],
  );
  const showSingleLineFont = useMemo(isSingleLineFontDev, []);
  // The attribute rules even when the dev switch is hidden, so the fill options follow it either way.
  const [isSingleLine, setIsSingleLine] = useState(() => isAllSingleLineFont(textElements));

  useEffect(() => {
    setIsSingleLine(isAllSingleLineFont(textElements));
  }, [textElements]);

  const handleSizeChange = useCallback(() => {
    selector.getSelectorManager().resizeSelectors([elem]);
    ObjectPanelController.updateDimensionValues(getBBox(elem));
    ObjectPanelController.updateObjectPanel();
    onSourceChange?.();
  }, [elem, onSourceChange]);

  const onConfigChange = useCallback(
    <T extends keyof TextOption>(key: T, value: TextOption[T]) => {
      setConfigs((prev) => ({ ...prev, [key]: { hasMultiValue: false, value } }));
      handleSizeChange();
    },
    [handleSizeChange],
  );

  const {
    handleFontStyleChange,
    handleStartOffsetChange,
    handleVerticalAlignChange,
    handleVerticalTextClick,
    styleOptions,
    waitForWebFont,
  } = useFontHandlers({ elem, fontFamily, onConfigChange, textElements });
  const missingChars = useMissingGlyphs(
    textElements,
    `${fontFamily.hasMultiValue ? '-' : fontFamily.value}|${configs.fontStyle.hasMultiValue ? '-' : configs.fontStyle.value}`,
  );
  const missingCharsNoteId = useId();
  const addToHistory = useGoogleFontStore((s) => s.addToHistory);
  const binaryLoader = useGoogleFontStore((s) => s.loadGoogleFontBinary);
  const registerGoogleFont = useGoogleFontStore((s) => s.registerGoogleFont);

  // Helper function to apply font changes to text elements with undo support
  const applyFontToElements = useCallback(
    async ({
      font,
      fontFamily,
      fontLoadedPromise,
    }: {
      font: GeneralFont;
      fontFamily: string;
      fontLoadedPromise?: Promise<void>;
    }): Promise<void> => {
      const batchCmd = new history.BatchCommand('Change Font family');

      // Open strokes describe the previous font. Carrying the flag over to
      // an outline family removes the closing edge from each of its contours.
      for (const text of textElements) {
        if (!isSingleLineFont(text)) continue;

        const family = textEdit.getFontFamilyData(text).replace(/^['"]|['"]$/g, '');

        if (family.toLowerCase() === fontFamily.toLowerCase()) continue;

        const cmd = changeAttribute(text, { [SINGLE_LINE_FONT_ATTR]: null });

        if (cmd) batchCmd.addSubCommand(cmd);
      }
      setIsSingleLine(isAllSingleLineFont(textElements));

      [
        textEdit.setFontPostscriptName(font.postscriptName, true, textElements),
        textEdit.setItalic(font.italic, true, textElements),
        textEdit.setFontWeight(font.weight, true, textElements),
        textEdit.setFontFamily(fontFamily, true, textElements),
      ].forEach((cmd) => {
        if (cmd) batchCmd.addSubCommand(cmd);
      });

      undoManager.addCommandToHistory(batchCmd);

      if (!isLocalFont(font)) {
        await waitForWebFont(fontLoadedPromise);
      }

      onConfigChange('fontFamily', fontFamily);
      onConfigChange('fontStyle', font.style);
    },
    [textElements, onConfigChange, waitForWebFont],
  );

  // Proactively load Google fonts from history — separate effect to avoid cascading renders
  useEffect(() => {
    if (fontHistory?.length > 0) {
      const store = useGoogleFontStore.getState();

      fontHistory.forEach((family) => {
        if (!store.isGoogleFontLoaded(family)) {
          store.loadGoogleFont(family);
        }
      });
    }
  }, [fontHistory]);

  const options = useMemo(
    () => getFontFamilyOptions(fontFamilies).map((option) => localizeOption(option, locale)),
    [fontFamilies, locale],
  );
  const historyFontFamilies = useMemo(() => {
    const allFontFamilies = new Set(fontFamilies.map((f) => f.toLowerCase()));

    return fontHistory.map((family) =>
      localizeOption(renderTextOptions(family, allFontFamilies.has(family.toLowerCase())), locale),
    );
  }, [fontHistory, fontFamilies, locale]);

  useEffect(() => {
    const handler = () => setFontFamilies(FontFuncs.requestAvailableFontFamilies());

    eventEmitter.on('FONT_LIST_CHANGED', handler);

    return () => {
      eventEmitter.removeListener('FONT_LIST_CHANGED', handler);
    };
  }, []);

  useEffect(() => {
    const getStateFromElem = () => {
      const elemId = elem.getAttribute('id')!;
      const newConfigs: Partial<TextConfig> = { id: { hasMultiValue: false, value: elemId } };

      if (elemId === configs.id.value) {
        return;
      }

      for (const textElement of textElements) {
        const elementFontFamily = textEdit.getFontFamilyData(textElement);
        const cleanFontFamily = elementFontFamily.replace(/^['"]|['"]$/g, '');
        const localFontMatch = fontFamilies.find((f) => f.toLowerCase() === cleanFontFamily.toLowerCase());

        let font: GeneralFont;

        const currentSessionLoadedFonts = useGoogleFontStore.getState().sessionLoadedFonts;
        const isGoogleFontFromAnySource =
          !localFontMatch &&
          (fontHistory.some((h) => h.toLowerCase() === cleanFontFamily.toLowerCase()) ||
            currentSessionLoadedFonts.has(cleanFontFamily));

        if (isGoogleFontFromAnySource) {
          // Create synthetic Google Font object to bypass PostScript lookup
          // This is only for web fonts that are not available locally
          const actualWeight = textEdit.getFontWeight(textElement) || 400;
          const actualItalic = textEdit.getItalic(textElement);
          const actualPostscriptName = textEdit.getFontPostscriptName(textElement);
          // Use actual PostScript name if available, otherwise generate proper name based on weight/style
          const postscriptName =
            actualPostscriptName || generateGoogleFontPostScriptName(cleanFontFamily, actualWeight, actualItalic);

          // Determine style based on weight and italic
          const style = generateStyleFromWeightAndItalic(actualWeight, actualItalic);

          font = {
            family: cleanFontFamily,
            italic: actualItalic,
            postscriptName,
            style,
            weight: actualWeight,
          };
        } else {
          // The current tool's default PostScript face does not describe imported SVG text.
          const hasExplicitStyle = textElement.hasAttribute('font-weight') || textElement.hasAttribute('font-style');
          const postscriptName =
            hasExplicitStyle && !textElement.hasAttribute('font-postscript')
              ? null
              : textEdit.getFontPostscriptName(textElement);

          if (postscriptName) {
            font = FontFuncs.getFontOfPostscriptName(postscriptName);

            if (!textElement.getAttribute('font-style')) {
              textElement.setAttribute('font-style', font.italic ? 'italic' : 'normal');
            }

            if (!textElement.getAttribute('font-weight')) {
              textElement.setAttribute('font-weight', font.weight ? font.weight.toString() : 'normal');
            }
          } else {
            const weight = textEdit.getFontWeight(textElement) || 400;
            const italic = textEdit.getItalic(textElement);

            font = FontFuncs.requestFontByFamilyAndStyle({ family: cleanFontFamily, italic, weight });
          }
        }

        // Check if this font should use fallback
        const fontIsLocallyAvailable = fontFamilies.find((f) => f.toLowerCase() === font.family.toLowerCase());
        const googleFontIsLoaded = isGoogleFontLoaded(
          font.family,
          fontFamilies,
          fontHistory,
          currentSessionLoadedFonts,
        );

        if (!googleFontIsLoaded && !fontIsLocallyAvailable) {
          // Use fallback fonts if postscriptName cannot find in user PC
          const sanitizedFamily = findFallbackFont(font, fontFamilies);

          if (sanitizedFamily && sanitizedFamily !== font.family) {
            const fonts = FontFuncs.requestFontsOfTheFontFamily(sanitizedFamily);

            if (fonts && fonts.length > 0) {
              const newFont = fonts[0];

              console.warn(`unsupported font ${font.family}, fallback to ${sanitizedFamily}`);
              textEdit.setFontFamily(sanitizedFamily, true, [textElement]);
              textEdit.setFontPostscriptName(newFont.postscriptName, true, [textElement]);

              font = newFont;
            } else {
              console.error(`Fallback font family ${sanitizedFamily} has no available fonts`);
            }
          }
        }

        updateConfigs(newConfigs, 'fontFamily', () => font.family);
        updateConfigs(newConfigs, 'fontStyle', () => font.style);
        updateConfigs(newConfigs, 'isVertical', () => textEdit.getIsVertical(textElement));

        if (textElement.getAttribute('data-textpath')) {
          const textPath = textElement.querySelector('textPath');

          if (textPath) {
            updateConfigs(newConfigs, 'startOffset', () => textPathEdit.getStartOffset(textPath));
            updateConfigs(newConfigs, 'verticalAlign', () => textPathEdit.getVerticalAlign(textPath));
          }
        }
      }

      setConfigs({ ...defaultTextConfigs, ...newConfigs });
      selector.getSelectorManager().resizeSelectors([elem]);
    };

    getStateFromElem();
  }, [elem, textElements, fontFamilies, configs.id.value, fontHistory]);

  const handleFontFamilyChange = async (newFamily: string, option: FontOption) => {
    if (newFamily === MORE_FONTS) {
      openFontManager();

      return;
    }

    const family = option.family ?? newFamily;

    const localFontMatch = FontFuncs.findFontFamilyCaseInsensitive(family);

    if (!localFontMatch) {
      await handleGoogleFontSelect(family);

      return;
    }

    const fonts = FontFuncs.requestFontsOfTheFontFamily(localFontMatch);

    if (!fonts || fonts.length === 0) {
      console.error(`No fonts found for family: ${localFontMatch}`);
      await handleGoogleFontSelect(family);

      return;
    }

    const newFont = fonts[0];

    addToHistory(newFont);

    const { fontLoadedPromise, success } = await fontHelper.applyMonotypeStyle(newFont, getCurrentUser());

    if (!success) {
      return;
    }

    await applyFontToElements({
      font: newFont,
      fontFamily: localFontMatch,
      fontLoadedPromise,
    });
  };

  const handleGoogleFontSelect = useCallback(
    async (fontFamily: string) => {
      const localFontMatch = FontFuncs.findFontFamilyCaseInsensitive(fontFamily);

      if (localFontMatch) {
        const fonts = FontFuncs.requestFontsOfTheFontFamily(localFontMatch);

        if (!fonts || fonts.length === 0) {
          console.error(`No fonts found for family: ${localFontMatch}`);

          return;
        }

        const localFont = fonts[0];

        addToHistory(localFont);

        const { fontLoadedPromise, success } = await fontHelper.applyMonotypeStyle(localFont, getCurrentUser());

        if (!success) {
          return;
        }

        await applyFontToElements({
          font: localFont,
          fontFamily: localFontMatch,
          fontLoadedPromise,
        });
      } else {
        // Load the font properly through the store system
        await useGoogleFontStore.getState().loadGoogleFontForTextEditing(fontFamily);

        // Get the first available variant for this font family
        const fontData = await googleFontsApiCache.findFont(fontFamily);

        if (fontData && fontData.variants && fontData.variants.length > 0) {
          const { style, weight } = getWeightAndStyleFromVariant(fontData.variants[0]);
          const googleFont = createGoogleFontObject({ binaryLoader, fontFamily, style, weight });

          addToHistory(googleFont);
          registerGoogleFont(fontFamily);

          await applyFontToElements({
            font: googleFont,
            fontFamily,
          });
        } else {
          // Fallback to Regular if font data not available
          const googleFont = createGoogleFontObject({ binaryLoader, fontFamily, style: 'Regular', weight: 400 });

          addToHistory(googleFont);
          registerGoogleFont(fontFamily);

          await applyFontToElements({
            font: googleFont,
            fontFamily,
          });
        }
      }
    },
    [addToHistory, applyFontToElements, binaryLoader, registerGoogleFont],
  );

  const renderTextContentBlock = (): ReactNode => {
    if (textElements.length !== 1 || isTextPath) {
      return null;
    }

    return <TextContentBlock onSourceChange={onSourceChange} textElement={textElements[0]} />;
  };

  const openFontManager = (): void => {
    dialogCaller.showGoogleFontsPanel(
      handleGoogleFontSelect,
      getGoogleFontsPreviewText(textElements),
      () => fontFamilySelectRef.current?.focus(),
      getDocumentFonts,
    );
  };

  const renderFontFamilyBlock = (): ReactNode => {
    const moreFonts = (
      <span className={styles.moreFonts}>
        <FontSizeOutlined aria-hidden />
        {lang.google_font_panel.more_google_fonts}
        <RightOutlined aria-hidden />
      </span>
    );

    if (isMobile) {
      return (
        <ObjectPanelItem.Select
          id="font_family"
          label={langOptionPanel.font_family}
          onChange={handleFontFamilyChange}
          options={[
            ...(historyFontFamilies.length > 0
              ? [
                  { label: langOptionPanel.recently_used, type: 'group' as const },
                  ...historyFontFamilies,
                  { type: 'divider' as const },
                ]
              : []),
            ...options,
            { label: moreFonts, value: MORE_FONTS },
          ]}
          selected={
            fontFamily.hasMultiValue
              ? { label: '-', value: '' }
              : { label: getFontDisplayName(fontFamily.value, locale) ?? fontFamily.value, value: fontFamily.value }
          }
        />
      );
    }

    return (
      <Select
        aria-describedby={missingChars ? missingCharsNoteId : undefined}
        aria-label={langOptionPanel.font_family}
        className={styles['font-family']}
        dropdownRender={(menu) => (
          <>
            {menu}
            <div className={styles.fontManagerFooter}>
              <button
                aria-haspopup="dialog"
                onClick={openFontManager}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
                }}
                ref={moreFontsRef}
                type="button"
              >
                {moreFonts}
              </button>
            </div>
          </>
        )}
        filterOption={(input, option) => {
          const family = option?.family ?? option?.value;

          return (
            fontFamilySelectFilterOption(input, option) ||
            (typeof family === 'string' && matchesFontName(family, input))
          );
        }}
        listHeight={256}
        onChange={(value, option) => handleFontFamilyChange(value, option as FontOption)}
        onKeyDown={(event) => {
          event.stopPropagation();

          if (
            event.key === 'Tab' &&
            !event.shiftKey &&
            (event.target as HTMLElement).getAttribute('aria-expanded') === 'true' &&
            moreFontsRef.current
          ) {
            event.preventDefault();
            moreFontsRef.current.focus();
          }
        }}
        options={
          historyFontFamilies.length > 0
            ? [
                { label: langOptionPanel.recently_used, options: historyFontFamilies, title: 'history' },
                { label: null, options, title: 'normal' },
              ]
            : options
        }
        placement="bottomRight"
        popupClassName={styles['font-family-dropdown']}
        popupMatchSelectWidth={false}
        ref={fontFamilySelectRef}
        showSearch
        title={langOptionPanel.font_family}
        value={fontFamily.hasMultiValue ? '-' : fontFamily.value}
      />
    );
  };

  // Desktop only: the mobile object strip has no place for a persistent note
  const renderMissingCharsNote = (): ReactNode => (
    <div aria-live="polite" role="status">
      {missingChars && (
        <div className={styles['missing-chars']} id={missingCharsNoteId}>
          <ExclamationCircleOutlined aria-hidden className={styles['missing-chars-icon']} />
          <div className={styles['missing-chars-text']}>
            {sprintf(lang.beambox.object_panels.text_to_path.missing_chars_inline, formatMissingChars(missingChars))}
          </div>
        </div>
      )}
    </div>
  );

  const renderFontStyleBlock = (): ReactNode => {
    const { fontStyle } = configs;

    if (isMobile) {
      return (
        <ObjectPanelItem.Select
          id="font_style"
          label={langOptionPanel.font_style}
          onChange={handleFontStyleChange}
          options={styleOptions}
          selected={
            fontFamily.hasMultiValue || fontStyle.hasMultiValue
              ? { label: '-', value: '' }
              : { label: fontStyle.value, value: fontStyle.value }
          }
        />
      );
    }

    const disabled = styleOptions.length <= 1;

    return (
      <Select
        aria-label={langOptionPanel.font_style}
        className={styles['font-style']}
        disabled={disabled}
        onChange={(value) => handleFontStyleChange(value)}
        onKeyDown={(e) => e.stopPropagation()}
        options={styleOptions}
        popupMatchSelectWidth={false}
        title={langOptionPanel.font_style}
        value={fontFamily.hasMultiValue || fontStyle.hasMultiValue ? '-' : fontStyle.value}
      />
    );
  };

  const renderVerticalTextSwitch = (): ReactNode => {
    const { isVertical } = configs;
    const checked = !isVertical.hasMultiValue && isVertical.value;

    return isMobile ? (
      <ObjectPanelItem.Item
        content={<Switch checked={checked} />}
        id="vertical-text"
        label={langOptionPanel.vertical_text}
        onClick={() => handleVerticalTextClick(checked)}
      />
    ) : (
      <ConfigProvider theme={iconButtonTheme}>
        <Button
          aria-label={langOptionPanel.vertical_text}
          aria-pressed={checked}
          className={classNames(styles['vertical-text'], { [styles.active]: checked })}
          icon={<OptionPanelIcons.VerticalText />}
          id="vertical-text"
          onClick={() => handleVerticalTextClick(checked)}
          title={langOptionPanel.vertical_text}
          type="text"
        />
      </ConfigProvider>
    );
  };

  const renderMultiLineTextOptions = (): ReactNode => (
    <>
      <LineSpacingBlock onSizeChange={handleSizeChange} textElements={textElements} />
      <LetterSpacingBlock onSizeChange={handleSizeChange} textElements={textElements} />
      {renderVerticalTextSwitch()}
      {!showColorPanel && !isMobile && !isSingleLine && <InFillBlock elems={[elem]} variant="text" />}
    </>
  );

  const renderTextPathOptions = (): ReactNode => {
    const path = Array.from(elem.querySelectorAll('path'));
    const { startOffset, verticalAlign } = configs;

    return (
      <>
        <LetterSpacingBlock onSizeChange={handleSizeChange} textElements={textElements} />
        <StartOffsetBlock
          hasMultiValue={startOffset.hasMultiValue}
          onValueChange={handleStartOffsetChange}
          value={startOffset.value}
        />
        <VerticalAlignBlock
          hasMultiValue={verticalAlign.hasMultiValue}
          onValueChange={handleVerticalAlignChange}
          value={verticalAlign.value}
        />
        {!isSingleLine && <InFillBlock elems={textElements} label={langOptionPanel.text_infill} variant="text" />}
        <InFillBlock elems={path} id="path_infill" label={langOptionPanel.path_infill} variant="text" />
      </>
    );
  };

  const renderSingleLineFontBlock = (): ReactNode =>
    showSingleLineFont && (
      <SingleLineFontBlock checked={isSingleLine} onChange={setIsSingleLine} textElements={textElements} />
    );

  return (
    <>
      {isMobile ? (
        <>
          {renderTextContentBlock()}
          {renderFontFamilyBlock()}
          {renderFontStyleBlock()}
          <FontSizeBlock onSizeChange={handleSizeChange} textElements={textElements} />
          {isAllFitText && (
            <FitTextAlignBlock
              textElements={textElements}
              vertical={!configs.isVertical.hasMultiValue && configs.isVertical.value}
            />
          )}
          {isTextPath ? renderTextPathOptions() : renderMultiLineTextOptions()}
          {renderSingleLineFontBlock()}
        </>
      ) : (
        <ConfigProvider theme={selectTheme}>
          <div className={styles.panel}>
            {renderTextContentBlock()}
            {renderFontFamilyBlock()}
            {renderMissingCharsNote()}
            <div className={styles.row}>
              <FontSizeBlock onSizeChange={handleSizeChange} textElements={textElements} />
              {renderFontStyleBlock()}
            </div>
            {isAllFitText && (
              <div className={styles.row}>
                {
                  <FitTextAlignBlock
                    textElements={textElements}
                    vertical={!configs.isVertical.hasMultiValue && configs.isVertical.value}
                  />
                }
              </div>
            )}
            {isTextPath ? renderTextPathOptions() : <div className={styles.row}>{renderMultiLineTextOptions()}</div>}
            {renderSingleLineFontBlock()}
            {!isTextPath && showVariableText && !onSourceChange && (
              <VariableTextBlock elems={textElements} id={configs.id.value} withDivider />
            )}
          </div>
        </ConfigProvider>
      )}
    </>
  );
};

export default TextOptions;
