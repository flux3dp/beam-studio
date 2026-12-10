import React, { use } from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { SearchExamples } from '@core/app/constants/element-panel-constants';
import { getCurrentUser, getNPIconsByTerm } from '@core/helpers/api/flux-id';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import { ElementPanelContext, ElementPanelProvider } from './ElementPanelContext';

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
      <div data-testid="term">{contents[0]?.term}</div>
      <div data-testid="builtin-count">{contents[0]?.fileNames?.length ?? 0}</div>
      <div data-testid="np-count">{contents[0]?.npIcons?.length ?? 0}</div>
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
