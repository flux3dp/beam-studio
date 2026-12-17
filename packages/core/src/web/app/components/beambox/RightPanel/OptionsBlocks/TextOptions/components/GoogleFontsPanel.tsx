import React, { useEffect, useMemo, useRef, useState } from 'react';

import { CheckOutlined, FileTextOutlined, FontSizeOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Input, type InputRef, Select, Spin } from 'antd';
import VirtualList, { type ListRef } from 'rc-virtual-list';

import { useGoogleFontStore } from '@core/app/stores/googleFontStore';
import DraggableModal from '@core/app/widgets/DraggableModal';
import {
  chineseStyles,
  inFontCategory,
  matchesFontName,
  moodGroup,
  moods,
  TRADITIONAL,
} from '@core/helpers/fonts/fontCatalog';
import useI18n from '@core/helpers/useI18n';

import type { FontResult, getDocumentFonts } from '../utils/documentFonts';

import FontCategoryLabel from './FontCategoryLabel';
import FontPreview from './FontPreview';
import styles from './GoogleFontsPanel.module.scss';
import { useGoogleFontData } from './hooks/useGoogleFontData';
import { useHeadingArt } from './hooks/useHeadingArt';

interface GoogleFontsPanelProps {
  getDocumentFonts?: typeof getDocumentFonts;
  initialPreviewText?: string;
  onClose: () => void;
  onFontSelect: (fontFamily: string) => Promise<void> | void;
  visible: boolean;
}

const PREVIEW_ID = 'google-fonts-preview-text';
const LANGUAGE_ID = 'font-manager-language';

const stopEditorKeys = (event: React.KeyboardEvent) => {
  if (event.key !== 'Escape' || event.nativeEvent.isComposing) event.stopPropagation();
};

const GoogleFontsPanel = ({
  getDocumentFonts,
  initialPreviewText = '',
  onClose,
  onFontSelect,
  visible,
}: GoogleFontsPanelProps) => {
  const { alert, global, google_font_panel: t } = useI18n();
  const {
    categoryOptions,
    fetchGoogleFonts,
    fonts,
    isLoading,
    languageOptions,
    loadFont,
    loadFontForTextEditing,
    locale,
  } = useGoogleFontData();
  const online = useGoogleFontStore((state) => state.isNetworkAvailableForGoogleFonts());
  const [documentOnly, setDocumentOnly] = useState(false);
  const [category, setCategory] = useState('');
  const [language, setLanguage] = useState('');
  const [search, setSearch] = useState('');
  const [previewText, setPreviewText] = useState(initialPreviewText);
  const [selectedFamily, setSelectedFamily] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [height, setHeight] = useState(400);
  const searchInput = useRef<InputRef>(null);
  const list = useRef<ListRef>(null);
  const container = useRef<HTMLDivElement>(null);
  const hasFilters = Boolean(category || search || language);

  const art = useHeadingArt(visible ? locale : '');
  const isChinese = locale.startsWith('zh');
  const groups = useMemo(() => {
    const styledOption = (value: string, label: string) => ({
      label: <FontCategoryLabel art={art} label={label} value={value} />,
      title: label,
      value,
    });
    const typeGroup = { id: 'type', label: t.category, options: categoryOptions };
    const chineseGroup = {
      id: 'chinese',
      label: t.chinese_styles_label,
      options: chineseStyles.map((value) => styledOption(value, t.chinese_styles[value])),
    };
    const moodOptions = moods
      .filter((value) => moodGroup(value, locale) === value)
      .map((value) => styledOption(value, t.moods[value]));

    return [
      ...(isChinese ? [chineseGroup] : []),
      typeGroup,
      { id: 'moods', label: t.moods_label, options: moodOptions },
    ];
  }, [art, t, categoryOptions, isChinese, locale]);

  const candidates = useMemo<FontResult[]>(
    () => (visible && documentOnly && getDocumentFonts ? getDocumentFonts(fonts, locale, online) : online ? fonts : []),
    [documentOnly, fonts, getDocumentFonts, locale, online, visible],
  );
  const results = useMemo(
    () =>
      candidates.filter(
        (font) =>
          (!language || font.subsets.includes(language)) &&
          inFontCategory(font, category, locale) &&
          (!search || matchesFontName(font.family, search)),
      ),
    [candidates, locale, language, category, search],
  );

  const selected = results.find((font) => font.family === selectedFamily && font.usage?.available !== false);
  const showHint =
    !documentOnly && (Boolean(previewText.trim()) || language === TRADITIONAL || locale.startsWith('zh'));

  useEffect(() => {
    if (visible && online) void fetchGoogleFonts();
  }, [fetchGoogleFonts, visible, online]);

  useEffect(() => {
    list.current?.scrollTo(0);
    setSelectedFamily('');
    setLoadError(false);
  }, [category, documentOnly, language, search]);

  useEffect(() => {
    if (!visible || !container.current || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.height > 0) setHeight(Math.floor(entry.contentRect.height));
    });

    observer.observe(container.current);

    return () => observer.disconnect();
  }, [visible]);

  const disabled = (!online && !documentOnly) || saving;
  const selectFont = async () => {
    if (!selected || disabled) return;

    setSaving(true);
    setLoadError(false);

    try {
      if (!selected.beam && !selected.usage?.inMenu) await loadFontForTextEditing(selected.family);

      const applied = onFontSelect(selected.family);

      if (applied) await applied;

      onClose();
    } catch (error) {
      console.error('Error selecting font:', error);
      setLoadError(true);
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setSearch('');
    setLanguage('');
    setCategory('');
  };

  const selection = selected?.displayName ?? selected?.family;

  return (
    <DraggableModal
      afterOpenChange={(open) => {
        if (open && window.matchMedia('(pointer: fine)').matches) searchInput.current?.focus();
      }}
      className={styles.modal}
      closable={!saving}
      disableMobileDrag
      footer={null}
      keyboard={!saving}
      maskClosable={!saving}
      onCancel={onClose}
      open={visible}
      scrollableContent
      title={
        <div className={styles.title}>
          <FontSizeOutlined />
          {t.title}
        </div>
      }
      width="min(980px, calc(100vw - 32px))"
    >
      <div className={styles.mainContent}>
        <aside className={styles.sidebar} data-locale={locale}>
          {getDocumentFonts && (
            <button
              aria-pressed={documentOnly}
              className={`${styles.categoryChip} ${styles.documentFonts}`}
              disabled={saving}
              id="font-manager-document"
              onClick={() => setDocumentOnly(!documentOnly)}
              type="button"
            >
              <FileTextOutlined aria-hidden />
              {t.document_fonts}
              {documentOnly && <CheckOutlined aria-hidden />}
            </button>
          )}
          <div className={styles.filterSection}>
            <label className={styles.filterLabel} htmlFor={LANGUAGE_ID}>
              {t.language_label}
            </label>
            <Select
              className={styles.languageSelect}
              disabled={disabled}
              id={LANGUAGE_ID}
              onChange={setLanguage}
              optionFilterProp="label"
              options={[{ label: t.all_languages, value: '' }, ...languageOptions]}
              showSearch
              value={language}
            />
          </div>
          <div className={styles.compactFilter}>
            <label className={styles.filterLabel} htmlFor="font-manager-category">
              {t.category}
            </label>
            <Select
              disabled={disabled}
              id="font-manager-category"
              onChange={setCategory}
              options={[{ label: t.all_categories, value: '' }, ...groups]}
              value={category}
            />
          </div>
          {groups.map(({ id, label, options }) => (
            <div aria-label={label} className={styles.categoryGroup} data-group={id} key={id} role="group">
              <div className={styles.filterLabel}>{label}</div>
              <div className={styles.categoryChips}>
                {options.map((option) => (
                  <button
                    aria-pressed={category === option.value}
                    className={styles.categoryChip}
                    disabled={disabled}
                    key={option.value}
                    onClick={() => setCategory(category === option.value ? '' : option.value)}
                    type="button"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </aside>
        <div className={styles.fontPreviewArea}>
          <div className={styles.toolbar} data-document={documentOnly}>
            <Input
              allowClear
              aria-label={t.search_placeholder}
              className={styles.searchInput}
              disabled={disabled}
              id="font-manager-search"
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={stopEditorKeys}
              onKeyUp={stopEditorKeys}
              placeholder={online || documentOnly ? t.search_placeholder : t.search_unavailable_offline}
              prefix={<SearchOutlined />}
              ref={searchInput}
              value={search}
            />
            <div className={styles.previewTextField} hidden={documentOnly}>
              <label htmlFor={PREVIEW_ID}>{t.preview_text}</label>
              <Input
                allowClear
                aria-describedby={showHint ? PREVIEW_ID + '-hint' : undefined}
                disabled={disabled}
                id={PREVIEW_ID}
                onChange={(event) => setPreviewText(event.target.value)}
                onKeyDown={stopEditorKeys}
                onKeyUp={stopEditorKeys}
                placeholder={t.preview_text_placeholder}
                value={previewText}
              />
            </div>
          </div>
          <div className={styles.summary}>
            <span aria-live="polite" className={styles.count}>
              {t.results} <strong>{results.length}</strong>
            </span>
            {showHint && (
              <span className={styles.hint} id={PREVIEW_ID + '-hint'}>
                {t.preview_fallback_hint}
              </span>
            )}
            {hasFilters && (
              <Button disabled={disabled} onClick={reset} size="small" type="link">
                {t.clear_filters}
              </Button>
            )}
          </div>
          <div className={styles.virtualListContainer} ref={container}>
            {documentOnly && !candidates.length ? (
              <div className={styles.emptyState} role="status">
                {t.document_fonts_empty}
              </div>
            ) : !documentOnly && !online ? (
              <div className={styles.emptyState} role="status">
                <strong>{t.no_internet_connection}</strong>
                {t.offline_message}
              </div>
            ) : !documentOnly && isLoading ? (
              <div className={styles.emptyState}>
                <Spin />
              </div>
            ) : !documentOnly && !fonts.length ? (
              <div className={styles.emptyState} role="status">
                {t.unavailable_message}
                <Button onClick={fetchGoogleFonts}>{alert.retry}</Button>
              </div>
            ) : !results.length ? (
              <div className={styles.emptyState} role="status">
                {t.no_results_message}
              </div>
            ) : (
              <VirtualList
                data={results}
                height={height}
                itemHeight={documentOnly ? 72 : 108}
                itemKey="family"
                ref={list}
              >
                {(font) => (
                  <FontPreview
                    disabled={saving}
                    font={font}
                    isSelected={selected === font}
                    language={
                      language || (locale === 'ja' ? 'japanese' : locale === 'zh-cn' ? 'chinese-simplified' : '')
                    }
                    loadFont={loadFont}
                    onClick={() => {
                      setSelectedFamily(font.family);
                      setLoadError(false);
                    }}
                    previewText={previewText}
                  />
                )}
              </VirtualList>
            )}
          </div>
        </div>
      </div>
      <div className={styles.footer}>
        {loadError ? (
          <span className={styles.error} role="alert">
            {t.load_error}
          </span>
        ) : (
          <span aria-live="polite" className={styles.selection} title={selected?.family}>
            {selection ? (
              <>
                {t.selected_prefix} <strong>{selection}</strong>
              </>
            ) : (
              t.no_selection
            )}
          </span>
        )}
        <Button disabled={saving} onClick={onClose}>
          {global.cancel}
        </Button>
        <Button disabled={disabled || !selected} loading={saving} onClick={selectFont} type="primary">
          {global.select}
        </Button>
      </div>
    </DraggableModal>
  );
};

export default GoogleFontsPanel;
