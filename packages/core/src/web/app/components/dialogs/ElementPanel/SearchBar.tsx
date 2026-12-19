import type { ReactNode } from 'react';
import React, { memo, use, useLayoutEffect, useRef } from 'react';

import { SearchOutlined } from '@ant-design/icons';
import type { InputRef } from 'antd';
import { Button, Input } from 'antd';

import { ContentType, SEARCH_INPUT_ID } from '@core/app/constants/element-panel-constants';
import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import { isMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import styles from './ElementPanel.module.scss';

export const searchHintsId = 'element-panel-search-hints';

const SearchBar = (): ReactNode => {
  const { contentType, searchKey, setSearchKey, updateSearchContents } = use(ElementPanelContext);
  const t = useI18n();
  const lang = t.beambox.elements_panel;
  const inputRef = useRef<InputRef>(null);
  const searchButton = useRef<React.ComponentRef<typeof Button>>(null);
  const previous = useRef(contentType);

  useLayoutEffect(() => {
    // Back disappears when returning to the category list. Keep keyboard
    // focus in this drawer so Escape still reaches it.
    if (
      previous.current === ContentType.Search &&
      contentType !== ContentType.Search &&
      document.activeElement === document.body
    ) {
      searchButton.current?.focus({ preventScroll: true });
    }

    previous.current = contentType;
  }, [contentType]);

  const handleSearch = (key: string) => {
    // Dismiss the on-screen keyboard on phones; elsewhere keep typing in the box
    if (isMobile()) inputRef.current?.blur();
    else inputRef.current?.focus();

    updateSearchContents(key);
  };

  return (
    <div className={styles['search-bar']}>
      <Input
        allowClear
        aria-describedby={searchHintsId}
        aria-label={t.noun_project_panel.search}
        className={styles['search-input']}
        id={SEARCH_INPUT_ID}
        maxLength={50}
        onChange={(e) => setSearchKey(e.target.value)}
        onClear={() => handleSearch('')}
        onPressEnter={(e) => {
          // Enter that only commits an input method candidate is not a search
          if (e.nativeEvent.isComposing) return;

          handleSearch(searchKey || '');
        }}
        placeholder={lang.search_placeholder}
        ref={inputRef}
        size="small"
        // collapsed outside search: reached through the search button instead
        tabIndex={contentType === ContentType.Search ? undefined : -1}
        type="search"
        value={searchKey}
      />
      <Button
        aria-label={t.noun_project_panel.search}
        className={styles['search-button']}
        icon={<SearchOutlined />}
        onClick={() => {
          if (contentType === ContentType.Search) {
            handleSearch(searchKey || '');
          } else {
            setSearchKey('');
            inputRef.current?.focus();
          }
        }}
        ref={searchButton}
        shape="circle"
        type={contentType === ContentType.Search ? 'primary' : 'text'}
      />
    </div>
  );
};

SearchBar.displayName = 'SearchBar';

export default memo(SearchBar);
