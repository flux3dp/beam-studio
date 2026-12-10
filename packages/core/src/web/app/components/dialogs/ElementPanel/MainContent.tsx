import type { ReactNode } from 'react';
import React, { use, useEffect, useMemo, useRef } from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import dialogCaller from '@core/app/actions/dialog-caller';
import ThemedButton from '@core/app/components/common/ThemedButton';
import { ContentType, type MainType, SearchExamples } from '@core/app/constants/element-panel-constants';
import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import { isMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import styles from './Content.module.scss';
import BuiltinElement from './Element/BuiltinElement';
import NPElement from './Element/NPElement';
import GridContent from './GridContent';
import { searchHintsId } from './SearchBar';
import TileGrid from './TileGrid';

interface Props {
  types: MainType[];
}

const MainContent = ({ types }: Props): ReactNode => {
  const { contents, contentType, hasLogin, historyIcons, setActiveMainType, setActiveSubType, setSearchKey } =
    use(ElementPanelContext);
  const lang = useI18n().beambox.elements_panel;

  const scrollDivRef = useRef<HTMLDivElement>(null);
  const waitFirstAnimation = useRef(isMobile());
  const shadowRef = useRef<HTMLDivElement>(null);
  const handleShadow = () => {
    if (scrollDivRef.current && shadowRef.current && !waitFirstAnimation.current) {
      if (
        // add extra 5px to fix windows browser precision
        scrollDivRef.current.scrollTop + scrollDivRef.current.clientHeight + 5 >=
        scrollDivRef.current.scrollHeight
      ) {
        shadowRef.current.style.display = 'none';
      } else {
        shadowRef.current.style.display = 'block';
      }
    } else {
      if (shadowRef.current) {
        shadowRef.current.style.display = 'none';
      }

      setTimeout(handleShadow, 500);
    }
  };

  useEffect(() => {
    setTimeout(() => {
      // Display shadow after floating panel completely opened
      waitFirstAnimation.current = false;
    }, 500);
  }, []);

  useEffect(() => {
    handleShadow();
    // Check again to make sure all icons loaded
    setTimeout(handleShadow, 300);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [contents]);

  const isSearch = useMemo(() => contentType === ContentType.Search, [contentType]);
  const isSearchEmpty = useMemo(() => {
    if (!isSearch) return false;

    if (!contents[0]) return true;

    if (contents[0].loading || contents[0].fileNames?.length || contents[0].npIcons?.length) return false;

    return true;
  }, [isSearch, contents]);

  return (
    <div className={styles['shadow-container']}>
      <div className={styles['scroll-content']} onScroll={handleShadow} ref={scrollDivRef}>
        {!hasLogin && (
          <ThemedButton
            block
            className={styles.login}
            onClick={() => dialogCaller.showLoginDialog()}
            theme="yellow"
            type="primary"
          >
            {lang.sign_in}
          </ThemedButton>
        )}
        {isSearch && (
          <>
            <ul className={styles.hints} id={searchHintsId}>
              <li>{lang.search_with_english}</li>
              <li>
                {lang.search_examples}
                {` ${(hasLogin ? SearchExamples.nounProject : SearchExamples.builtin).join(', ')}.`}
              </li>
            </ul>
            {isSearchEmpty && (
              <>
                {contents[0]?.term && (
                  <div className={styles.empty} role="status">
                    {match(contents[0].notice)
                      .with({ type: 'invalid_characters' }, () =>
                        sprintf(lang.search_invalid_characters, contents[0].term),
                      )
                      .with({ type: 'category_empty' }, ({ label }) => sprintf(lang.search_category_empty, label))
                      .with(undefined, () =>
                        sprintf(
                          hasLogin ? lang.search_no_results : lang.search_no_results_signed_out,
                          contents[0].term,
                        ),
                      )
                      .exhaustive()}
                  </div>
                )}
                <div className={styles.bold}>{lang.browse_categories}</div>
                <div className={styles.categories}>
                  {types.map((key) => (
                    <Button
                      key={key}
                      onClick={() => {
                        setSearchKey(undefined);
                        setActiveSubType(undefined);
                        setActiveMainType(key);
                      }}
                      size="small"
                      type="link"
                    >
                      {lang[key]}
                    </Button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
        <div className={styles['icon-list']}>
          {contentType === ContentType.MainType && historyIcons.length > 0 && (
            <>
              <div className={styles.subtitle}>{lang.recently_used}</div>
              <TileGrid
                items={historyIcons.flatMap(({ npIcon, path }) => {
                  if (path) {
                    return [
                      {
                        key: `${path.folder}/${path.fileName}`,
                        node: <BuiltinElement mainType={path.folder} path={path.fileName} />,
                      },
                    ];
                  }

                  return hasLogin ? [{ key: `np/${npIcon!.id}`, node: <NPElement icon={npIcon!} /> }] : [];
                })}
                label={lang.recently_used}
              />
            </>
          )}
          {contents.map((content) => (
            <GridContent content={content} key={content.term} />
          ))}
        </div>
      </div>
      <div className={styles.shadow} ref={shadowRef} />
    </div>
  );
};

export default MainContent;
