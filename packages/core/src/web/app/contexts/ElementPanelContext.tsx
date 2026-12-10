/* eslint-disable reactRefresh/only-export-components */
import type { ReactNode } from 'react';
import React, { createContext, useEffect, useMemo, useRef, useState } from 'react';

import type { CategoryMatch, MainType, SubType } from '@core/app/constants/element-panel-constants';
import Elements, {
  ContentType,
  generateFileNameArray,
  getCategoryPaths,
  getSearchMapPaths,
  MainTypes,
  matchCategoryLabels,
  NPTypes,
  resolveSearchKey,
  SearchMap,
  SubTypeSearchKeyMap,
} from '@core/app/constants/element-panel-constants';
import { findLocalizedSearchKey } from '@core/app/constants/elementSearchKeywords';
import LangEn from '@core/app/lang/en';
import { setStorage, useStorageStore } from '@core/app/stores/storageStore';
import { getCurrentUser, getNPIconsByTerm } from '@core/helpers/api/flux-id';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import i18n from '@core/helpers/i18n';
import type { IIcon } from '@core/interfaces/INounProject';
import type { IUser } from '@core/interfaces/IUser';

/**
 * Represents the content state, including builtin icons and Noun Project icons.
 */
export interface Content {
  /**
   * Unique identifier assigned during updateContent.
   * Used to prevent rendering outdated content after API responses.
   */
  contentId?: number;
  /**
   * Paths or file names of builtin icons.
   */
  fileNames?: string[];
  /**
   * What the user typed, when it was a word of the interface language's keyword table and `term` is
   * the English keyword it stands for. Shown in place of `term`.
   */
  label?: string;
  /**
   * Whether Noun Project icons are being fetched and a loading skeleton should be displayed.
   */
  loading?: boolean;
  /**
   * Results that come from the built-in library only; the Noun Project is not searched for them.
   */
  localOnly?: boolean;
  /**
   * Folder name of builtin icons.
   *
   * When undefined, fileNames should contain full paths including the folder name.
   */
  mainType?: MainType;
  /**
   * Query token for fetching the next page from the Noun Project API.
   */
  nextPage?: string;
  /**
   * Message shown in place of results: the query is no category name, no word of the keyword table and
   * not English (`invalid_characters`), or the matched category has no built-in icons (`category_empty`).
   */
  notice?: { label?: string; type: 'category_empty' | 'invalid_characters' };
  /**
   * Retrieved data of Noun Project icons.
   */
  npIcons?: IIcon[];
  /**
   * Label key for sub type.
   */
  subType?: SubType;
  /**
   * Term used as the React key and the search query for the Noun Project API.
   */
  term: string;
}

export interface History {
  npIcon?: IIcon; // np icon
  path?: { fileName: string; folder: string }; // builtin icon
  type: 'builtin' | 'np';
}

interface ICache {
  [ContentType.MainType]: { [key in SubType]?: Content };
  [ContentType.Search]: { [key: string]: Content };
  [ContentType.SubType]: { [key in SubType]?: Content };
}

interface ElementPanelContextType {
  activeMainType: MainType;
  activeSubType: SubType | undefined;
  /** Increments with every insert that keeps the panel open, for the polite announcement */
  addedCount: number;
  addToHistory: (history: History) => void;
  allTypes: MainType[];
  cacheRef: React.MutableRefObject<ICache>;
  contents: Content[];
  contentType: ContentType;
  getNPIcons: (contentObj: Content) => Promise<void>;
  hasLogin: boolean;
  historyIcons: History[];
  onClose: () => void;
  onElementSelect: (shapeKey: string) => ElementSelectResult;
  open: boolean;
  searchKey: string | undefined;
  /**
   * Activates a tile: runs onElementSelect, then closes the panel if the host asks for it. Ignored
   * while an earlier activation is still running. Resolves to whether the select succeeded.
   * `select` stands in for onElementSelect (My Assets inserts its own records this way).
   */
  selectElement: (shapeKey: string, select?: (shapeKey: string) => ElementSelectResult) => Promise<boolean>;
  setActiveMainType: React.Dispatch<React.SetStateAction<MainType>>;
  setActiveSubType: React.Dispatch<React.SetStateAction<SubType | undefined>>;
  setSearchKey: React.Dispatch<React.SetStateAction<string | undefined>>;
  updateSearchContents: (term?: string) => void;
}

export const ElementPanelContext = createContext<ElementPanelContextType>({
  activeMainType: MainTypes[0],
  activeSubType: undefined,
  addedCount: 0,
  addToHistory: () => {},
  allTypes: MainTypes,
  cacheRef: { current: { [ContentType.MainType]: {}, [ContentType.Search]: {}, [ContentType.SubType]: {} } },
  contents: [],
  contentType: ContentType.MainType,
  getNPIcons: async () => {},
  hasLogin: false,
  historyIcons: [],
  onClose: () => {},
  onElementSelect: () => {},
  open: false,
  searchKey: undefined,
  selectElement: async () => false,
  setActiveMainType: () => {},
  setActiveSubType: () => {},
  setSearchKey: () => {},
  updateSearchContents: () => {},
});

/** A select fails when it throws or resolves to false */
type ElementSelectResult = boolean | Promise<boolean | void> | void;

interface ElementPanelProviderProps {
  children: React.ReactNode;
  /**
   * Whether a successful select closes the panel (default true). A function is asked after each
   * select, so the host can decide by the current window size.
   */
  closeOnSelect?: (() => boolean) | boolean;
  onClose: () => void;
  onElementSelect: (shapeKey: string) => ElementSelectResult;
  open: boolean;
}

const previewCount = 12;

/** Text the Noun Project and the English keyword list can search for */
export const englishKeywordRegex = /^[A-Za-z0-9, ]*$/;

export const ElementPanelProvider = ({
  children,
  closeOnSelect = true,
  onClose,
  onElementSelect,
  open,
}: ElementPanelProviderProps): ReactNode => {
  const [activeMainType, setActiveMainType] = useState(MainTypes[0]);
  const [activeSubType, setActiveSubType] = useState<SubType | undefined>(undefined);
  const [hasLogin, setHasLogin] = useState(!!getCurrentUser());
  const [searchKey, setSearchKey] = useState<string | undefined>(undefined);
  const [contents, setContents] = useState<Content[]>([]);
  const historyIcons = (useStorageStore((state) => state['elements-history']) || []).slice(0, previewCount);
  const cacheRef = useRef<ICache>({ [ContentType.MainType]: {}, [ContentType.Search]: {}, [ContentType.SubType]: {} });
  const searchRef = useRef({ term: '', timer: null as NodeJS.Timeout | null });
  const contentRef = useRef(0);
  const allTypes = useMemo(() => (hasLogin ? [...MainTypes, ...NPTypes] : MainTypes), [hasLogin]);
  const selectingRef = useRef(false);
  const [addedCount, setAddedCount] = useState(0);

  const selectElement = async (shapeKey: string, select = onElementSelect): Promise<boolean> => {
    if (selectingRef.current) return false;

    selectingRef.current = true;

    try {
      if ((await select(shapeKey)) === false) return false;
    } catch (error) {
      console.error('Failed to select element', shapeKey, error);

      return false;
    } finally {
      selectingRef.current = false;
    }

    if (typeof closeOnSelect === 'function' ? closeOnSelect() : closeOnSelect) onClose();
    else setAddedCount((count) => count + 1);

    return true;
  };

  useEffect(() => {
    const fluxIDEventEmitter = eventEmitterFactory.createEventEmitter('flux-id');
    const handler = (user: IUser | null) => setHasLogin(!!user);

    fluxIDEventEmitter.on('update-user', handler);

    return () => {
      fluxIDEventEmitter.removeListener('update-user', handler);
    };
  }, []);

  const updateContent = (newContents: Content[], checkId = false) => {
    if (newContents.length === 0) {
      ++contentRef.current;
      setContents(newContents);

      return;
    }

    if (checkId && newContents[0].contentId && newContents[0].contentId !== contentRef.current) {
      return;
    }

    newContents[0].contentId = ++contentRef.current;
    setContents(newContents);
  };

  const contentType = useMemo(() => {
    if (typeof searchKey === 'string') return ContentType.Search;

    if (activeSubType && Elements[activeMainType][activeSubType]) return ContentType.SubType;

    return ContentType.MainType;
  }, [activeSubType, activeMainType, searchKey]);

  const addToHistory = (history: History) => {
    const newHistory = historyIcons.filter(
      (item) => item.path?.fileName !== history.path?.fileName || item.npIcon?.id !== history.npIcon?.id,
    );

    if (newHistory.length >= previewCount) {
      newHistory.pop();
    }

    newHistory.unshift(history);
    setStorage('elements-history', newHistory);
  };

  const getNPIcons = async (contentObj: Content) => {
    if (!hasLogin || contentObj.localOnly) return;

    contentObj.loading = true;
    updateContent([contentObj]);

    try {
      const resp = await getNPIconsByTerm(contentObj.term!, contentObj.nextPage);

      if (!resp) return;

      const { icons, next_page: newNextPage } = resp;

      if (!contentObj.npIcons) contentObj.npIcons = icons;
      else contentObj.npIcons.push(...icons);

      contentObj.nextPage = newNextPage;
    } finally {
      contentObj.loading = false;
      updateContent([contentObj], true);
    }
  };

  const updateMainTabContents = () => {
    if (contentType !== ContentType.MainType) {
      return;
    }

    const subTypes = Object.keys(Elements[activeMainType]) as SubType[];
    const newContents: Content[] = [];

    subTypes.forEach((subType) => {
      if (cacheRef.current[contentType][subType]) {
        newContents.push(cacheRef.current[contentType][subType]);

        return;
      }

      const subTypeObj = Elements[activeMainType][subType]!;
      let subTypeContent: Content = { mainType: activeMainType, subType, term: subType };

      if (!hasLogin && !subTypeObj.fileNames && !subTypeObj.setting) {
        // Skip sub type with only np icons when not login
        return;
      }

      if (!subTypeObj.fileNames) {
        subTypeObj.fileNames = generateFileNameArray(subType, subTypeObj.setting);
      }

      const { fileNames, pinnedNP } = subTypeObj;

      subTypeContent.fileNames = hasLogin ? fileNames.slice(0, previewCount) : fileNames;

      if (pinnedNP && fileNames.length < previewCount) {
        subTypeContent.npIcons = pinnedNP.slice(0, previewCount - fileNames.length);
      }

      cacheRef.current[contentType][subType] = subTypeContent;
      newContents.push(subTypeContent);
    });

    updateContent(newContents);
  };

  useEffect(() => {
    // Force update when login status changes
    cacheRef.current[ContentType.MainType] = {};
    updateMainTabContents();

    // Search the shown keyword again, so signing in adds the account-only icons and signing out drops them
    if (searchRef.current.timer) {
      clearTimeout(searchRef.current.timer);
      searchRef.current.timer = null;
    }

    updateSearchContents();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [hasLogin]);

  // eslint-disable-next-line hooks/exhaustive-deps
  useEffect(updateMainTabContents, [activeMainType]);

  const updateSubTypeContents = () => {
    if (contentType !== ContentType.SubType) {
      return;
    }

    if (cacheRef.current[contentType][activeSubType!]) {
      updateContent([cacheRef.current[contentType][activeSubType!]!]);

      return;
    }

    const term = (SubTypeSearchKeyMap[activeSubType!] || activeSubType!).replace('_', ' ');
    const content: Content = { mainType: activeMainType, term };
    const subTypeObj = Elements[activeMainType][activeSubType!]!;

    if (!subTypeObj.fileNames) {
      subTypeObj.fileNames = generateFileNameArray(activeSubType!, subTypeObj.setting);
    }

    const { fileNames, pinnedNP } = subTypeObj;

    content.fileNames = fileNames;

    if (pinnedNP) {
      content.npIcons = pinnedNP;
    }

    cacheRef.current[contentType][activeSubType!] = content;
    updateContent([content]);
    getNPIcons(cacheRef.current[contentType][activeSubType!]!);
  };

  // eslint-disable-next-line hooks/exhaustive-deps
  useEffect(updateSubTypeContents, [activeSubType]);

  const matchEnglishCategories = (query: string) =>
    matchCategoryLabels(query, LangEn.beambox.elements_panel as unknown as Record<string, string>, allTypes, 'en');

  /**
   * Shows the built-in icons of an English keyword plus those of the matched categories, and searches
   * the Noun Project for the keyword when signed in. `label` is the word typed, when it is not the
   * keyword itself.
   */
  const showKeywordResults = (term: string, categoryMatches: CategoryMatch[], label?: string) => {
    const content: Content = label ? { label, term } : { term };
    const key = resolveSearchKey(term);

    if (cacheRef.current[ContentType.Search][key]) {
      const { fileNames } = cacheRef.current[ContentType.Search][key];

      content.fileNames = fileNames;
    } else {
      const searchMapPaths = getSearchMapPaths(key);
      const categoryPaths = getCategoryPaths(categoryMatches);

      if (categoryPaths.length > 0) {
        content.fileNames = [...new Set([...(searchMapPaths ?? []), ...categoryPaths])];
      } else if (searchMapPaths) {
        content.fileNames = searchMapPaths;
      }
    }

    // Overwrite cache to clear old search results
    cacheRef.current[ContentType.Search][key] = content;
    updateContent([content]);
    getNPIcons(cacheRef.current[ContentType.Search][key]);
  };

  const updateSearchContents = (term = searchKey) => {
    if (contentType !== ContentType.Search) return;

    const query = (term ?? '').trim().normalize('NFC');

    if (!query) {
      updateContent([]);

      return;
    }

    if (searchRef.current.timer) {
      if (searchRef.current.term === query) {
        return;
      }

      clearTimeout(searchRef.current.timer);
    }

    searchRef.current.term = query;
    searchRef.current.timer = setTimeout(() => {
      searchRef.current.timer = null;
    }, 1000);

    const labelMatches = matchCategoryLabels(
      query,
      i18n.lang.beambox.elements_panel as unknown as Record<string, string>,
      allTypes,
      i18n.getActiveLang(),
    );
    const englishMatches = matchEnglishCategories(query);

    // 1. A category name in the interface language that is not also its English name: built-ins only
    if (labelMatches.length > 0 && englishMatches.length === 0) {
      const fileNames = getCategoryPaths(labelMatches);
      const content: Content =
        fileNames.length > 0
          ? { fileNames, localOnly: true, term: query }
          : { localOnly: true, notice: { label: labelMatches[0].label, type: 'category_empty' }, term: query };

      updateContent([content]);

      return;
    }

    const isEnglishText = englishKeywordRegex.test(query);
    const englishKey = isEnglishText ? resolveSearchKey(query) : undefined;
    // 2. An English keyword or English category name searches as typed (step 5)
    const isEnglishKeyword = isEnglishText && (!!SearchMap[englishKey!] || englishMatches.length > 0);
    const tableKey = findLocalizedSearchKey(query, i18n.getActiveLang());
    // 3. A word of the interface language's keyword table searches as the English key it stands for. It
    //    also wins over an English keyword that means something else in that language: in French "chat"
    //    is a cat, in Dutch "beer" is a bear. A word that means the same in both searches as English.
    const localizedKey = tableKey && (!isEnglishKeyword || tableKey !== englishKey) ? tableKey : undefined;

    if (localizedKey) {
      showKeywordResults(localizedKey, matchEnglishCategories(localizedKey), query);

      return;
    }

    // 4. Other text that neither the built-in keywords nor the Noun Project can search: explain inline
    if (!isEnglishText) {
      updateContent([{ localOnly: true, notice: { type: 'invalid_characters' }, term: query }]);

      return;
    }

    // 5. Any other English text: built-in keywords, and the Noun Project when signed in
    showKeywordResults(query, [...labelMatches, ...englishMatches]);
  };

  useEffect(() => {
    updateMainTabContents();
    updateSubTypeContents();
    updateSearchContents();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [contentType]);

  return (
    <ElementPanelContext
      value={{
        activeMainType,
        activeSubType,
        addedCount,
        addToHistory,
        allTypes,
        cacheRef,
        contents,
        contentType,
        getNPIcons,
        hasLogin,
        historyIcons,
        onClose,
        onElementSelect,
        open,
        searchKey,
        selectElement,
        setActiveMainType,
        setActiveSubType,
        setSearchKey,
        updateSearchContents,
      }}
    >
      {children}
    </ElementPanelContext>
  );
};
