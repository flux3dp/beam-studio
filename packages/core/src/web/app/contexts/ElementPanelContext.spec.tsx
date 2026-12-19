import React, { use } from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { getSearchMapPaths, getSubTypePaths, SearchExamples } from '@core/app/constants/element-panel-constants';
import { getCurrentUser, getNPIconsByTerm } from '@core/helpers/api/flux-id';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import { ElementPanelContext, ElementPanelProvider } from './ElementPanelContext';

let mockActiveLang = 'en';

// A small German table for the Latin-script cases, so they do not depend on the words of the real one
jest.mock('@core/app/constants/elementSearchKeywords/de', () => ({
  __esModule: true,
  default: { cat: ['katze'], flower: ['star', 'stern'], ring: ['ring'] },
}));

jest.mock('@core/helpers/i18n', () => ({
  __esModule: true,
  default: {
    getActiveLang: () => mockActiveLang,
    get lang() {
      return jest.requireActual(`@core/app/lang/${mockActiveLang}`).default;
    },
  },
}));

const SearchProbe = ({ term }: { term: string }) => {
  const { contents, setSearchKey, updateSearchContents } = use(ElementPanelContext);

  return (
    <>
      <button onClick={() => setSearchKey('')} type="button">
        open search
      </button>
      <button onClick={() => setSearchKey(term)} type="button">
        type term
      </button>
      <button onClick={() => updateSearchContents(term)} type="button">
        search
      </button>
      <button onClick={() => updateSearchContents('')} type="button">
        clear search
      </button>
      <button onClick={() => updateSearchContents('Label')} type="button">
        category
      </button>
      <div data-testid="term">{contents[0]?.term}</div>
      <div data-testid="label">{contents[0]?.label}</div>
      <div data-testid="builtin-count">{contents[0]?.fileNames?.length ?? 0}</div>
      <div data-testid="np-count">{contents[0]?.npIcons?.length ?? 0}</div>
      <div data-testid="file-names">{contents[0]?.fileNames?.join(',')}</div>
      <div data-testid="notice">{contents[0]?.notice?.type}</div>
    </>
  );
};

const search = (term: string) => {
  const result = render(
    <ElementPanelProvider onClose={jest.fn()} onElementSelect={jest.fn()} open>
      <SearchProbe term={term} />
    </ElementPanelProvider>,
  );

  fireEvent.click(result.getByText('open search'));
  fireEvent.click(result.getByText('search'));

  return result;
};

describe('ElementPanelContext search', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // a search holds off repeats of the same term for a second
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test.each([
    ['Rounded square', ['basic/icon-square2']],
    ['Ｆｌｏｗｅｒ', getSearchMapPaths('flower')!],
  ] as const)('matches the built-in icons for %s', (term, expected) => {
    (getCurrentUser as jest.Mock).mockReturnValue(null);

    const { getByTestId } = search(term);

    expect(getByTestId('file-names').textContent).toBe(expected.join(','));
    expect(getNPIconsByTerm).not.toHaveBeenCalled();
  });

  test('clearing the results allows the same search to be submitted immediately', () => {
    (getCurrentUser as jest.Mock).mockReturnValue(null);

    const { getByTestId, getByText } = search('flower');
    const results = getByTestId('file-names').textContent;

    expect(results).toBeTruthy();
    fireEvent.click(getByText('clear search'));
    expect(getByTestId('file-names')).toBeEmptyDOMElement();
    fireEvent.click(getByText('search'));
    expect(getByTestId('file-names').textContent).toBe(results);
  });

  test('category matches do not leak between a plural keyword and the category name', () => {
    (getCurrentUser as jest.Mock).mockReturnValue(null);

    const { getByTestId, getByText } = search('labels');
    const readPaths = () => getByTestId('file-names').textContent!.split(',');
    const plural = readPaths();

    expect(plural).toHaveLength(3);
    fireEvent.click(getByText('category'));
    expect(readPaths().sort()).toEqual(getSubTypePaths('basic', 'label').sort());
    fireEvent.click(getByText('search'));
    expect(readPaths()).toEqual(plural);
  });

  test.each(SearchExamples.builtin)('signed out, the example "%s" finds built-in icons', (term) => {
    (getCurrentUser as jest.Mock).mockReturnValue(null);

    const { getByTestId } = search(term);

    expect(getByTestId('term')).toHaveTextContent(term);
    expect(Number(getByTestId('builtin-count').textContent)).toBeGreaterThan(0);
    expect(getNPIconsByTerm).not.toHaveBeenCalled();
  });

  test.each(['balloon', 'Balloon', 'balloons', 'ballon'])('signed out, "%s" finds the four balloons', (term) => {
    (getCurrentUser as jest.Mock).mockReturnValue(null);

    const { getByTestId } = search(term);

    expect(Number(getByTestId('builtin-count').textContent)).toBe(4);
  });

  test.each(['decoration', 'elements'])('signed out, "%s" finds built-in icons', (term) => {
    (getCurrentUser as jest.Mock).mockReturnValue(null);

    const { getByTestId } = search(term);

    expect(Number(getByTestId('builtin-count').textContent)).toBeGreaterThan(0);
  });

  test.each([
    ['flowers', 'flower'],
    ['stars', 'star'],
    ['foxes', 'fox'],
  ])('signed out, the plural "%s" finds the same icons as "%s"', (plural, singular) => {
    (getCurrentUser as jest.Mock).mockReturnValue(null);

    const countOf = (term: string) => {
      const { getByTestId, unmount } = search(term);
      const count = Number(getByTestId('builtin-count').textContent);

      unmount();

      return count;
    };
    const pluralCount = countOf(plural);
    const singularCount = countOf(singular);

    expect(pluralCount).toBeGreaterThan(0);
    expect(pluralCount).toBe(singularCount);
  });

  test('signed in, a plural is sent to the Noun Project as typed', async () => {
    (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@flux3dp.com' });

    search('flowers');
    await act(async () => {});

    expect(getNPIconsByTerm).toHaveBeenCalledWith('flowers', undefined);
  });

  test.each(SearchExamples.nounProject)(
    'signed in, the example "%s" is also looked up in the Noun Project',
    async (term) => {
      (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@flux3dp.com' });

      search(term);
      // let the lookup settle, it updates the contents once more
      await act(async () => {});

      expect(getNPIconsByTerm).toHaveBeenCalledWith(term, undefined);
    },
  );
});

describe('ElementPanelContext sign-in change', () => {
  const emitUser = async (user: null | { email: string }) => {
    await act(async () => {
      eventEmitterFactory.createEventEmitter('flux-id').emit('update-user', user);
    });
  };

  const renderProbe = (term: string) =>
    render(
      <ElementPanelProvider onClose={jest.fn()} onElementSelect={jest.fn()} open>
        <SearchProbe term={term} />
      </ElementPanelProvider>,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('signing in searches the shown keyword again in the Noun Project', async () => {
    (getCurrentUser as jest.Mock).mockReturnValue(null);

    const { getByTestId, getByText } = renderProbe('school building');

    fireEvent.click(getByText('type term'));
    fireEvent.click(getByText('search'));
    expect(getByTestId('term')).toHaveTextContent('school building');
    expect(getNPIconsByTerm).not.toHaveBeenCalled();

    // still within the one-second hold-off for repeating the same term
    await emitUser({ email: 'test@flux3dp.com' });

    expect(getNPIconsByTerm).toHaveBeenCalledTimes(1);
    expect(getNPIconsByTerm).toHaveBeenCalledWith('school building', undefined);
    expect(getByTestId('term')).toHaveTextContent('school building');
  });

  test('signing in without a search shown fetches nothing extra', async () => {
    (getCurrentUser as jest.Mock).mockReturnValue(null);

    renderProbe('school building');
    await emitUser({ email: 'test@flux3dp.com' });

    expect(getNPIconsByTerm).not.toHaveBeenCalled();
  });

  test('signing out keeps the built-in results and drops the account-only icons', async () => {
    (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@flux3dp.com' });
    (getNPIconsByTerm as jest.Mock).mockResolvedValueOnce({ icons: [{ id: '1' }], next_page: 'next' });

    const { getByTestId, getByText } = renderProbe('flower');

    fireEvent.click(getByText('type term'));
    fireEvent.click(getByText('search'));
    await act(async () => {});

    const builtinCount = Number(getByTestId('builtin-count').textContent);

    expect(builtinCount).toBeGreaterThan(0);
    expect(getByTestId('np-count')).toHaveTextContent('1');

    await emitUser(null);

    expect(getByTestId('term')).toHaveTextContent('flower');
    expect(getByTestId('np-count')).toHaveTextContent('0');
    expect(Number(getByTestId('builtin-count').textContent)).toBe(builtinCount);
    expect(getNPIconsByTerm).toHaveBeenCalledTimes(1);
  });
});

describe('ElementPanelContext search by category name', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockActiveLang = 'zh-tw';
    (getCurrentUser as jest.Mock).mockReturnValue(null);
  });

  afterEach(() => {
    jest.useRealTimers();
    mockActiveLang = 'en';
  });

  const fileNamesOf = (getByTestId: (id: string) => HTMLElement) =>
    getByTestId('file-names').textContent!.split(',').filter(Boolean);

  test('an exact localized shape name finds the same native shape without an online lookup', () => {
    const { getByTestId } = search('圓角正方形');

    expect(fileNamesOf(getByTestId)).toEqual(['basic/icon-square2']);
    expect(getNPIconsByTerm).not.toHaveBeenCalled();
  });

  test('a sub-category name finds its built-in icons, spaces around it ignored', () => {
    const { getByTestId } = search(' 角落 ');

    expect(fileNamesOf(getByTestId)).toEqual(getSubTypePaths('decor', 'corner'));
    expect(getByTestId('notice')).toBeEmptyDOMElement();
  });

  test('a main category name finds the built-ins of all its sub-categories in browse order', () => {
    const { getByTestId } = search('動物');
    const expected = ['birds', 'land', 'sea', 'insect'].flatMap((subType) =>
      getSubTypePaths('animals', subType as any),
    );

    expect(fileNamesOf(getByTestId)).toEqual(expected);
  });

  test('a name shared by a main and a sub category lists each icon once', () => {
    const { getByTestId } = search('星座');
    const fileNames = fileNamesOf(getByTestId);

    expect(fileNames.length).toBeGreaterThan(0);
    expect(new Set(fileNames).size).toBe(fileNames.length);
  });

  test('a category without built-ins of its own falls back to its keyword', () => {
    const { getByTestId } = search('心形');

    expect(fileNamesOf(getByTestId)).toEqual(getSearchMapPaths('heart'));
  });

  test('other non-English text shows the explanation instead of results', () => {
    const { getByTestId } = search('量子');

    expect(getByTestId('builtin-count')).toHaveTextContent('0');
    expect(getByTestId('notice')).toHaveTextContent('invalid_characters');
  });

  test('signed in, a category name is not looked up in the Noun Project', async () => {
    (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@flux3dp.com' });

    const { getByTestId } = search('角落');

    await act(async () => {});

    expect(getNPIconsByTerm).not.toHaveBeenCalled();
    expect(fileNamesOf(getByTestId)).toEqual(getSubTypePaths('decor', 'corner'));
  });

  test('an English keyword still searches as before', async () => {
    (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@flux3dp.com' });

    const { getByTestId } = search('flower');

    await act(async () => {});

    expect(fileNamesOf(getByTestId)).toEqual(getSearchMapPaths('flower'));
    expect(getNPIconsByTerm).toHaveBeenCalledWith('flower', undefined);
  });

  test('a late Noun Project answer for an earlier search does not replace the current results', async () => {
    (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@flux3dp.com' });

    let resolveFirst: (value: unknown) => void = () => {};

    (getNPIconsByTerm as jest.Mock).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      }),
    );

    const TwoTerms = () => {
      const { contents, setSearchKey, updateSearchContents } = use(ElementPanelContext);

      return (
        <>
          <button onClick={() => setSearchKey('')} type="button">
            open search
          </button>
          <button onClick={() => updateSearchContents('flower')} type="button">
            first
          </button>
          <button onClick={() => updateSearchContents('角落')} type="button">
            second
          </button>
          <div data-testid="term">{contents[0]?.term}</div>
          <div data-testid="np-count">{contents[0]?.npIcons?.length ?? 0}</div>
        </>
      );
    };
    const { getByTestId, getByText } = render(
      <ElementPanelProvider onClose={jest.fn()} onElementSelect={jest.fn()} open>
        <TwoTerms />
      </ElementPanelProvider>,
    );

    fireEvent.click(getByText('open search'));
    fireEvent.click(getByText('first'));
    fireEvent.click(getByText('second'));
    await act(async () => {
      resolveFirst({ icons: [{ id: '1' }], next_page: 'next' });
    });

    expect(getByTestId('term')).toHaveTextContent('角落');
    expect(getByTestId('np-count')).toHaveTextContent('0');
  });
});

describe('ElementPanelContext search by keyword in the interface language', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockActiveLang = 'zh-tw';
    (getCurrentUser as jest.Mock).mockReturnValue(null);
  });

  afterEach(() => {
    jest.useRealTimers();
    mockActiveLang = 'en';
  });

  const fileNamesOf = (getByTestId: (id: string) => HTMLElement) =>
    getByTestId('file-names').textContent!.split(',').filter(Boolean);

  test.each([
    ['花', 'flower'],
    ['  貓咪 ', 'cat'],
    ['耶誕', 'christmas'],
    ['V形', 'chevron'],
  ])('signed out, "%s" finds the built-in icons of "%s"', (word, key) => {
    const { getByTestId } = search(word);

    expect(fileNamesOf(getByTestId)).toEqual(getSearchMapPaths(key));
    expect(getByTestId('term')).toHaveTextContent(key);
    expect(getByTestId('label')).toHaveTextContent(word.trim());
    expect(getByTestId('notice')).toBeEmptyDOMElement();
    expect(getNPIconsByTerm).not.toHaveBeenCalled();
  });

  test('signed in, the Noun Project is searched with the English keyword', async () => {
    (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@flux3dp.com' });

    search('花');
    await act(async () => {});

    expect(getNPIconsByTerm).toHaveBeenCalledTimes(1);
    expect(getNPIconsByTerm).toHaveBeenCalledWith('flower', undefined);
  });

  test('a keyword that is an English category name also adds that category', () => {
    const { getByTestId } = search('邊角');
    const fileNames = fileNamesOf(getByTestId);

    expect(fileNames).toEqual(expect.arrayContaining(getSubTypePaths('decor', 'corner')));
    expect(getByTestId('term')).toHaveTextContent('corner');
  });

  test('a category name in the interface language wins over the same word in the table', async () => {
    (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@flux3dp.com' });

    // 動物 is both the Animal category and the keyword for "animal"
    const { getByTestId } = search('動物');

    await act(async () => {});

    expect(getByTestId('term')).toHaveTextContent('動物');
    expect(getByTestId('label')).toBeEmptyDOMElement();
    expect(getNPIconsByTerm).not.toHaveBeenCalled();
  });

  test('a word that is not in the table explains instead of searching', () => {
    const { getByTestId } = search('量子');

    expect(getByTestId('notice')).toHaveTextContent('invalid_characters');
    expect(getByTestId('term')).toHaveTextContent('量子');
  });

  test('a table word only counts as a whole input, as English keywords do', () => {
    const { getByTestId } = search('花 貓');

    expect(getByTestId('notice')).toHaveTextContent('invalid_characters');
  });

  test('another language does not use the zh-TW table', () => {
    mockActiveLang = 'kr';

    const { getByTestId } = search('花');

    expect(getByTestId('notice')).toHaveTextContent('invalid_characters');
  });

  describe('in a Latin-script language', () => {
    beforeEach(() => {
      mockActiveLang = 'de';
    });

    test('a table word is found whatever its case, and searched in English when signed in', async () => {
      (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@flux3dp.com' });

      const { getByTestId } = search('KATZE');

      await act(async () => {});

      expect(fileNamesOf(getByTestId)).toEqual(getSearchMapPaths('cat'));
      expect(getNPIconsByTerm).toHaveBeenCalledWith('cat', undefined);
    });

    test('a table word wins over an English keyword that means something else', async () => {
      (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@flux3dp.com' });

      const { getByTestId } = search('star');

      await act(async () => {});

      expect(fileNamesOf(getByTestId)).toEqual(getSearchMapPaths('flower'));
      expect(getByTestId('label')).toHaveTextContent('star');
      expect(getNPIconsByTerm).toHaveBeenCalledWith('flower', undefined);
    });

    test('a table word that is the English keyword for the same key searches as English', () => {
      const { getByTestId } = search('ring');

      expect(fileNamesOf(getByTestId)).toEqual(getSearchMapPaths('ring'));
      expect(getByTestId('label')).toBeEmptyDOMElement();
    });

    test('other Latin text is still sent to the Noun Project as typed', async () => {
      (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@flux3dp.com' });

      search('Schule');
      await act(async () => {});

      expect(getNPIconsByTerm).toHaveBeenCalledWith('Schule', undefined);
    });
  });
});

describe('ElementPanelContext selectElement', () => {
  const SelectProbe = () => {
    const { addedCount, selectElement } = use(ElementPanelContext);

    return (
      <>
        <button onClick={() => selectElement('basic/icon-circle')} type="button">
          select
        </button>
        <div data-testid="added">{addedCount}</div>
      </>
    );
  };

  const renderSelect = (props: { closeOnSelect?: (() => boolean) | boolean; onElementSelect: jest.Mock }) => {
    const onClose = jest.fn();
    const result = render(
      <ElementPanelProvider onClose={onClose} open {...props}>
        <SelectProbe />
      </ElementPanelProvider>,
    );

    return { ...result, onClose };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (getCurrentUser as jest.Mock).mockReturnValue(null);
  });

  test('closes after a successful select by default, as the generator pickers expect', async () => {
    const onElementSelect = jest.fn();
    const { getByText, onClose } = renderSelect({ onElementSelect });

    await act(async () => fireEvent.click(getByText('select')));

    expect(onElementSelect).toHaveBeenCalledWith('basic/icon-circle');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('stays open when the host says so, and counts the insert for the announcement', async () => {
    const closeOnSelect = jest.fn(() => false);
    const { getByTestId, getByText, onClose } = renderSelect({
      closeOnSelect,
      onElementSelect: jest.fn().mockResolvedValue(undefined),
    });

    await act(async () => fireEvent.click(getByText('select')));

    expect(closeOnSelect).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(getByTestId('added')).toHaveTextContent('1');
  });

  test('stays open when the select fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const { getByText, onClose } = renderSelect({
      onElementSelect: jest.fn().mockRejectedValue(new Error('network')),
    });

    await act(async () => fireEvent.click(getByText('select')));

    expect(onClose).not.toHaveBeenCalled();
  });

  test('a select of its own (My Assets) stands in for onElementSelect, with the same close and failure rules', async () => {
    const OwnSelectProbe = ({ select }: { select: jest.Mock }) => {
      const { selectElement } = use(ElementPanelContext);

      return (
        <button onClick={() => selectElement('asset/1', select)} type="button">
          own select
        </button>
      );
    };
    const onElementSelect = jest.fn();
    const onClose = jest.fn();
    const failing = jest.fn().mockResolvedValue(false);
    const succeeding = jest.fn().mockResolvedValue(true);
    const { getByText, rerender } = render(
      <ElementPanelProvider onClose={onClose} onElementSelect={onElementSelect} open>
        <OwnSelectProbe select={failing} />
      </ElementPanelProvider>,
    );

    await act(async () => fireEvent.click(getByText('own select')));

    expect(failing).toHaveBeenCalledWith('asset/1');
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <ElementPanelProvider onClose={onClose} onElementSelect={onElementSelect} open>
        <OwnSelectProbe select={succeeding} />
      </ElementPanelProvider>,
    );
    await act(async () => fireEvent.click(getByText('own select')));

    expect(succeeding).toHaveBeenCalledWith('asset/1');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onElementSelect).not.toHaveBeenCalled();
  });

  test('ignores another activation while an insert is running', async () => {
    let finish: () => void = () => {};
    const onElementSelect = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const { getByText, onClose } = renderSelect({ onElementSelect });

    fireEvent.click(getByText('select'));
    fireEvent.click(getByText('select'));
    await act(async () => finish());

    expect(onElementSelect).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
