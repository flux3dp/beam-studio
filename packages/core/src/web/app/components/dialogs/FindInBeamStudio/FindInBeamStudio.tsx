import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { CloseCircleFilled } from '@ant-design/icons';
import { Button, Modal } from 'antd';
import type { InputRef } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import type { SettingCategory } from '@core/app/components/settings/modal/types';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import Input from '@core/app/widgets/Input';
import shortcuts from '@core/helpers/shortcuts';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import type { ILang } from '@core/interfaces/ILang';

import { PAGE_SIZE, STARTING_POINT_IDS } from './constants';
import styles from './FindInBeamStudio.module.scss';
import { setFindInBeamStudioOpen } from './openState';
import type { FindResult, MenuEntry } from './types';
import { useMenuEntries } from './useMenuEntries';
import { useOnline } from './useOnline';
import { getArticleResults, getHelpCenterSearchResult } from './utils/articleResults';
import { getCommandResults } from './utils/commandResults';
import { isMachineQuery } from './utils/machineQuery';
import { searchResults } from './utils/search';
import { getSettingResults } from './utils/settingResults';
import type { ValidationFailure } from './utils/validate';

export const FIND_INPUT_ID = 'find-in-beam-studio-input';

const ANNOUNCE_DELAY_MS = 400;

/** What runs once the palette is gone: a chosen command, setting or a reopened palette. */
export type FindAfterClose = () => void;

export interface FindActions {
  /** open Preferences at a category with one control scrolled to and focused, never changed */
  openSetting: (setting: { category: SettingCategory; focusId: string; rowId: string }) => void;
  /** run a menu command after the palette is closed; resolves to a failure to reopen with */
  runMenuCommand: (result: FindResult) => Promise<undefined | ValidationFailure> | undefined | ValidationFailure;
  /** check a menu command against the menu shown before the palette closes (undefined when it can run) */
  validateMenuCommand: (result: FindResult, entries: MenuEntry[]) => undefined | ValidationFailure;
}

export interface FindInBeamStudioProps {
  actions: FindActions;
  initialNotice?: string;
  initialQuery?: string;
  onClosed: (afterClose?: FindAfterClose) => void;
  reopen: (options: { notice?: string; query?: string }) => void;
}

const getKindLabel = (result: FindResult, t: ILang['find_in_beam_studio']): string =>
  match(result.kind)
    .with('article', () => t.kind_article)
    .with('command', () => t.kind_command)
    .with('help-center', () => t.kind_help_center)
    .with('location', () => t.kind_location)
    .with('setting', () => t.kind_setting)
    .exhaustive();

const getFailureText = (failure: ValidationFailure, t: ILang['find_in_beam_studio']): string =>
  failure === 'machine' ? t.machine_unavailable : t.command_unavailable;

/** Starting points before anything is typed; never a machine or a document command. */
const getStartingPoints = (results: FindResult[]): FindResult[] =>
  STARTING_POINT_IDS.flatMap((id) => {
    const result = results.find((candidate) => candidate.id === `command:${id}:`);

    return result && !result.disabled ? [result] : [];
  });

export const FindInBeamStudio = ({
  actions,
  initialNotice,
  initialQuery = '',
  onClosed,
  reopen,
}: FindInBeamStudioProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.find_in_beam_studio;
  const isMobile = useIsMobile();
  const isOnline = useOnline();
  // one activation per opening: Enter auto-repeat or a double tap never runs a second command
  const isCommittedRef = useRef(false);
  const { entries, retry, status } = useMenuEntries(isCommittedRef);
  const workarea = useDocumentStore((state) => state.workarea);
  const [isOpen, setIsOpen] = useState(true);
  const [query, setQuery] = useState(initialQuery);
  const [activeIndex, setActiveIndex] = useState(0);
  const [shownCount, setShownCount] = useState(PAGE_SIZE);
  const [notice, setNotice] = useState<string | undefined>(initialNotice);
  // a result that stopped being available when chosen: kept, disabled, until the user moves on
  const [staleResult, setStaleResult] = useState<FindResult | undefined>();
  const [location, setLocation] = useState<undefined | { index: number; result: FindResult }>();
  const [announcement, setAnnouncement] = useState('');
  const [isComposing, setIsComposing] = useState(false);
  const inputRef = useRef<InputRef>(null);
  const followHelpRef = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const afterCloseRef = useRef<FindAfterClose | undefined>(undefined);
  const listId = useId();
  const getOptionId = (index: number) => `${listId}-option-${index}`;

  // the editor's own shortcuts pause while the palette is open; the scope is left before a chosen
  // action runs, not only when React later unmounts the dialog
  const exitScopeRef = useRef<() => void>(() => {});

  useEffect(() => {
    exitScopeRef.current = shortcuts.enterScope();

    return exitScopeRef.current;
  }, []);

  useLayoutEffect(() => {
    setFindInBeamStudioOpen(true);

    return () => setFindInBeamStudioOpen(false);
  }, []);

  const commandResults = useMemo(() => getCommandResults(entries, { isOnline, lang }), [entries, isOnline, lang]);
  const settingResults = useMemo(() => getSettingResults({ isMobile, lang }), [isMobile, lang]);
  const articleResults = useMemo(() => getArticleResults({ isOnline, lang, workarea }), [isOnline, lang, workarea]);
  const results = useMemo(
    () => [...commandResults, ...settingResults, ...articleResults],
    [articleResults, commandResults, settingResults],
  );
  const trimmedQuery = query.trim();
  const matched = useMemo(
    () => (trimmedQuery ? searchResults(results, trimmedQuery) : getStartingPoints(results)),
    [results, trimmedQuery],
  );
  const listed = staleResult
    ? [
        { ...staleResult, disabled: true, id: `stale:${staleResult.id}`, reason: notice },
        ...matched.filter(({ id }) => id !== staleResult.id),
      ]
    : matched;
  // the Help Center's own search, below the local results, for the exact query
  const options = [
    ...listed.slice(0, shownCount),
    ...(trimmedQuery ? [getHelpCenterSearchResult(trimmedQuery, { isOnline, lang })] : []),
  ];
  const hasMore = listed.length > shownCount;
  const showMachineHint = useMemo(
    () => Boolean(trimmedQuery) && !entries.some(({ device }) => device) && isMachineQuery(trimmedQuery, lang),
    [entries, lang, trimmedQuery],
  );
  const showNoResults = Boolean(trimmedQuery) && listed.length === 0;

  // the count is read out once typing (or an IME composition) has settled
  useEffect(() => {
    if (isComposing || !trimmedQuery) {
      setAnnouncement('');

      return undefined;
    }

    const timer = setTimeout(() => {
      setAnnouncement(
        listed.length > 0
          ? sprintf(t.result_count, { count: listed.length })
          : sprintf(t.no_results, { query: trimmedQuery }),
      );
    }, ANNOUNCE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [isComposing, listed.length, t, trimmedQuery]);

  useEffect(() => {
    if (activeIndex >= options.length && options.length > 0) setActiveIndex(options.length - 1);
  }, [activeIndex, options.length]);

  useEffect(() => {
    if (location) backRef.current?.focus();
  }, [location]);

  useEffect(() => {
    if (isOnline && notice === t.needs_internet) setNotice(undefined);
  }, [isOnline, notice, t.needs_internet]);

  useLayoutEffect(() => {
    if (!followHelpRef.current) return;

    followHelpRef.current = false;
    listRef.current?.lastElementChild?.scrollIntoView?.({ block: 'nearest' });
  }, [shownCount]);

  const focusInput = () => inputRef.current?.focus({ preventScroll: true });

  const close = (afterClose?: FindAfterClose) => {
    afterCloseRef.current = afterClose;
    setIsOpen(false);
  };

  const handleQueryChange = (value: string) => {
    if (listRef.current) listRef.current.scrollTop = 0;

    setQuery(value);
    setActiveIndex(0);
    setShownCount(PAGE_SIZE);
    setStaleResult(undefined);
    setNotice(undefined);
  };

  const showMore = () => {
    const count = shownCount + PAGE_SIZE;

    // Local matches are inserted before the Help Center action. Keep that action selected.
    if (trimmedQuery && activeIndex === shownCount) {
      followHelpRef.current = true;
      setActiveIndex(Math.min(count, listed.length));
    }

    setShownCount(count);
  };

  const moveActive = (delta: number) => {
    if (options.length === 0) return;

    const next = Math.min(Math.max(activeIndex + delta, 0), options.length - 1);

    if (next !== activeIndex && staleResult) {
      setStaleResult(undefined);
      setNotice(undefined);
      setActiveIndex(Math.max(next - 1, 0));

      return;
    }

    setActiveIndex(next);
    document.getElementById(getOptionId(next))?.scrollIntoView?.({ block: 'nearest' });
  };

  const markUnavailable = (result: FindResult, failure: ValidationFailure) => {
    const reason = getFailureText(failure, t);

    setStaleResult(result);
    setNotice(reason);
    setActiveIndex(0);
  };

  const activate = (index: number) => {
    const result = options[index];

    if (!result || isCommittedRef.current) return;

    setActiveIndex(index);

    // a disabled row can be read, never run
    if (result.disabled) {
      setNotice(result.reason);

      return;
    }

    match(result.activation)
      .with({ type: 'location' }, () => setLocation({ index, result }))
      .with({ type: 'external' }, ({ url }) => {
        isCommittedRef.current = true;
        // opened within the click or key press, so a browser does not block it as a popup
        browser.open(url);
        close();
      })
      .with({ type: 'setting' }, ({ category, focusId, rowId }) => {
        isCommittedRef.current = true;
        close(() => actions.openSetting({ category, focusId, rowId }));
      })
      .with({ type: 'menu' }, () => {
        const failure = actions.validateMenuCommand(result, entries);

        if (failure) {
          markUnavailable(result, failure);

          return;
        }

        isCommittedRef.current = true;
        close(async () => {
          const lateFailure = await actions.runMenuCommand(result);

          if (lateFailure) reopen({ notice: getFailureText(lateFailure, t), query });
        });
      })
      .exhaustive();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    // keys that complete an IME composition only complete the text, Escape included
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      if (event.key === 'Escape') event.stopPropagation();

      return;
    }

    match(event.key)
      .with('ArrowDown', () => {
        event.preventDefault();
        moveActive(1);
      })
      .with('ArrowUp', () => {
        event.preventDefault();
        moveActive(-1);
      })
      .with('Enter', () => {
        event.preventDefault();

        if (!event.repeat) activate(activeIndex);
      })
      .otherwise(() => {});
  };

  const handleBack = () => {
    const index = location?.index ?? 0;

    setLocation(undefined);
    setActiveIndex(index);
    setTimeout(focusInput);
  };

  const renderOption = (result: FindResult, index: number) => {
    const isActive = index === activeIndex;
    const details = [
      result.deviceIdentity,
      result.shortcut,
      result.checked === undefined ? undefined : result.checked ? t.on : t.off,
    ].filter(Boolean);

    return (
      <li
        aria-disabled={result.disabled || undefined}
        aria-selected={isActive}
        className={classNames(styles.option, { [styles.active]: isActive, [styles.disabled]: result.disabled })}
        data-testid={`find-option-${result.id}`}
        id={getOptionId(index)}
        key={result.id}
        onClick={() => activate(index)}
        // keep the keyboard in the search field
        onMouseDown={(event) => event.preventDefault()}
        onMouseMove={() => {
          if (!isActive) setActiveIndex(index);
        }}
        role="option"
      >
        <div className={styles.line}>
          <span className={styles.label}>{result.label}</span>
          <span className={styles.kind}>
            {[getKindLabel(result, t), result.external ? t.opens_externally : undefined].filter(Boolean).join(' · ')}
          </span>
        </div>
        {(result.path.length > 0 || details.length > 0) && (
          <div className={styles.line}>
            <span className={styles.path}>{result.path.join(' › ')}</span>
            {details.length > 0 && <span className={styles.details}>{details.join(' · ')}</span>}
          </div>
        )}
        {result.selected && <div className={styles.note}>{t.selected_machine}</div>}
        {result.reason && <div className={styles.reason}>{result.reason}</div>}
      </li>
    );
  };

  const renderLocation = ({ result }: { result: FindResult }) => (
    <div className={styles.location}>
      <div className={styles['location-title']}>{t.kind_location}</div>
      <p className={styles['location-path']}>{[...result.path, result.label].join(' › ')}</p>
      {result.deviceIdentity && <p className={styles.details}>{result.deviceIdentity}</p>}
      <p>{sprintf(t.use_menu, { menu: result.path[0] ?? result.label })}</p>
      <Button
        onClick={handleBack}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.repeat) event.preventDefault();
        }}
        ref={backRef}
      >
        {t.back}
      </Button>
    </div>
  );

  return (
    <Modal
      afterClose={() => {
        exitScopeRef.current();
        setFindInBeamStudioOpen(false);
        onClosed(afterCloseRef.current);
      }}
      afterOpenChange={(opened) => {
        if (opened) focusInput();
      }}
      centered={!isMobile}
      closable={{ 'aria-label': t.close }}
      footer={null}
      onCancel={() => close()}
      open={isOpen}
      title={t.title}
      width={isMobile ? '100%' : 560}
      wrapClassName={classNames(styles.wrap, { [styles.sheet]: isMobile })}
    >
      {location ? (
        renderLocation(location)
      ) : (
        <div className={styles.body}>
          <Input
            aria-activedescendant={options.length > 0 ? getOptionId(activeIndex) : undefined}
            aria-autocomplete="list"
            aria-controls={listId}
            aria-expanded={options.length > 0}
            aria-label={t.placeholder}
            autoComplete="off"
            autoFocus
            id={FIND_INPUT_ID}
            onChange={(event) => handleQueryChange(event.target.value)}
            onCompositionEnd={() => setIsComposing(false)}
            onCompositionStart={() => setIsComposing(true)}
            onKeyDown={handleKeyDown}
            placeholder={t.placeholder}
            ref={inputRef}
            role="combobox"
            spellCheck={false}
            suffix={
              query ? (
                <button
                  aria-label={t.clear}
                  className={styles.clear}
                  onClick={() => {
                    handleQueryChange('');
                    focusInput();
                  }}
                  type="button"
                >
                  <CloseCircleFilled aria-hidden />
                </button>
              ) : (
                <span />
              )
            }
            value={query}
          />
          <div aria-live="polite" className={styles['visually-hidden']} role="status">
            {announcement}
          </div>
          {notice && (
            <div className={styles.notice} role="alert">
              {notice}
            </div>
          )}
          {status === 'loading' && <div className={styles.message}>{t.loading}</div>}
          {status === 'error' && (
            <div className={styles.message}>
              {t.load_failed}{' '}
              <Button onClick={retry} size="small" type="link">
                {t.retry}
              </Button>
            </div>
          )}
          {showMachineHint && <div className={styles.message}>{t.no_machine}</div>}
          {showNoResults && (
            <div className={styles.message}>
              <div>{sprintf(t.no_results, { query: trimmedQuery })}</div>
              <div>{t.no_results_hint}</div>
            </div>
          )}
          <ul aria-label={t.title} className={styles.list} id={listId} ref={listRef} role="listbox">
            {options.map(renderOption)}
          </ul>
          {hasMore && (
            <Button className={styles.more} onClick={showMore} type="link">
              {t.show_more}
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
};

export default FindInBeamStudio;
