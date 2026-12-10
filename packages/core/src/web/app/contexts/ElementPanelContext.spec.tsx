import React, { use } from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { SearchExamples } from '@core/app/constants/element-panel-constants';
import { getCurrentUser, getNPIconsByTerm } from '@core/helpers/api/flux-id';

import { ElementPanelContext, ElementPanelProvider } from './ElementPanelContext';

const SearchProbe = ({ term }: { term: string }) => {
  const { contents, setSearchKey, updateSearchContents } = use(ElementPanelContext);

  return (
    <>
      <button onClick={() => setSearchKey('')} type="button">
        open search
      </button>
      <button onClick={() => updateSearchContents(term)} type="button">
        search
      </button>
      <div data-testid="term">{contents[0]?.term}</div>
      <div data-testid="builtin-count">{contents[0]?.fileNames?.length ?? 0}</div>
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
