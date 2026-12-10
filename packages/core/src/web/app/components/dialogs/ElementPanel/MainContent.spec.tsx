import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import { ContentType, MainTypes } from '@core/app/constants/element-panel-constants';

const mockShowLoginDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showLoginDialog: mockShowLoginDialog,
}));

jest.mock('@core/app/contexts/ElementPanelContext', () => ({ ElementPanelContext: React.createContext({}) }));

jest.mock('./Element/BuiltinElement', () => 'builtin-element');
jest.mock('./Element/NPElement', () => 'NP-element');
jest.mock('./GridContent', () => 'grid-content');

const mockSetActiveMainType = jest.fn();
const mockSetActiveSubType = jest.fn();
const mockSetSearchKey = jest.fn();

import MainContent from './MainContent';

describe('test MainContent', () => {
  it('should render correctly', () => {
    const { container } = render(
      <ElementPanelContext
        value={{ contents: [{}, {}], contentType: ContentType.MainType, hasLogin: true, historyIcons: [] } as any}
      >
        <MainContent types={[]} />
      </ElementPanelContext>,
    );

    expect(container).toMatchSnapshot();
  });

  it('should render correctly when not login', () => {
    const { container } = render(
      <ElementPanelContext
        value={{ contents: [{}, {}], contentType: ContentType.MainType, hasLogin: false, historyIcons: [] } as any}
      >
        <MainContent types={[]} />
      </ElementPanelContext>,
    );

    expect(container).toMatchSnapshot();

    const loginButton = container.querySelector('.login');

    fireEvent.click(loginButton!);
    expect(mockShowLoginDialog).toHaveBeenCalledTimes(1);
  });

  it('should render history correctly', () => {
    const { container } = render(
      <ElementPanelContext
        value={
          {
            contents: [{}, {}],
            contentType: ContentType.MainType,
            hasLogin: true,
            historyIcons: [
              { path: { fileName: 'icon-circle', folder: 'basic' }, type: 'builtin' },
              { npIcon: { id: '1234', thumbnail_url: 'url_1234' }, type: 'np' },
              { path: { fileName: 'i_circular-1', folder: 'decor' }, type: 'builtin' },
              { npIcon: { id: '4321', thumbnail_url: 'url_4321' }, type: 'np' },
            ],
          } as any
        }
      >
        <MainContent types={[]} />
      </ElementPanelContext>,
    );

    expect(container).toMatchSnapshot();
  });

  it('should render search hint correctly', () => {
    const { container } = render(
      <ElementPanelContext
        value={
          {
            contents: [],
            contentType: ContentType.Search,
            hasLogin: true,
            historyIcons: [],
            setActiveMainType: mockSetActiveMainType,
            setActiveSubType: mockSetActiveSubType,
            setSearchKey: mockSetSearchKey,
          } as any
        }
      >
        <MainContent types={MainTypes} />
      </ElementPanelContext>,
    );

    expect(container).toMatchSnapshot();

    const typeButton = container.querySelectorAll('.categories > button')[3];

    fireEvent.click(typeButton!);
    expect(mockSetActiveMainType).toHaveBeenCalledWith(MainTypes[3]);
    expect(mockSetActiveSubType).toHaveBeenCalledWith(undefined);
    expect(mockSetActiveSubType).toHaveBeenCalledWith(undefined);
  });

  it('should give search examples that fit what a search can reach', () => {
    const renderHints = (hasLogin: boolean) =>
      render(
        <ElementPanelContext
          value={{ contents: [], contentType: ContentType.Search, hasLogin, historyIcons: [] } as any}
        >
          <MainContent types={[]} />
        </ElementPanelContext>,
      );

    // signed out only the built-in icons are searched, and they have no "school building"
    const signedOut = renderHints(false);

    expect(signedOut.getByText(/flower, cat, star\./)).toBeInTheDocument();
    expect(signedOut.container).not.toHaveTextContent('school building');
    signedOut.unmount();

    expect(renderHints(true).getByText(/flower, school building\./)).toBeInTheDocument();
  });

  it('should tell signed-out users that signing in searches more icons', () => {
    const renderEmpty = (hasLogin: boolean) =>
      render(
        <ElementPanelContext
          value={{ contents: [{ term: 'robot' }], contentType: ContentType.Search, hasLogin, historyIcons: [] } as any}
        >
          <MainContent types={[]} />
        </ElementPanelContext>,
      );

    const signedOut = renderEmpty(false);

    expect(signedOut.container.querySelector('.empty')).toHaveTextContent(
      'No built-in icons match "robot". Sign in to search more icons.',
    );
    signedOut.unmount();

    expect(renderEmpty(true).container.querySelector('.empty')).toHaveTextContent(
      'No results for "robot". Try a different keyword.',
    );
  });

  it('should explain inline why a search found nothing', () => {
    const renderNotice = (content: object) =>
      render(
        <ElementPanelContext
          value={{ contents: [content], contentType: ContentType.Search, hasLogin: true, historyIcons: [] } as any}
        >
          <MainContent types={[]} />
        </ElementPanelContext>,
      );

    const invalid = renderNotice({ notice: { type: 'invalid_characters' }, term: '花' });

    expect(invalid.getByRole('status')).toHaveTextContent(
      'No category matches “花”. Try a full category name or an English keyword such as flower.',
    );
    expect(invalid.container.querySelector('ul')).toHaveAttribute('id', 'element-panel-search-hints');
    invalid.unmount();

    expect(
      renderNotice({ notice: { label: 'Heart', type: 'category_empty' }, term: 'Heart' }).getByRole('status'),
    ).toHaveTextContent('No built-in icons in “Heart”. Try an English keyword.');
  });

  it('should render search hint correctly when no result', () => {
    const { container } = render(
      <ElementPanelContext
        value={
          {
            contents: [{ term: 'search' }],
            contentType: ContentType.Search,
            hasLogin: true,
            historyIcons: [],
            setActiveMainType: mockSetActiveMainType,
            setActiveSubType: mockSetActiveSubType,
            setSearchKey: mockSetSearchKey,
          } as any
        }
      >
        <MainContent types={MainTypes} />
      </ElementPanelContext>,
    );

    expect(container).toMatchSnapshot();

    const typeButton = container.querySelectorAll('.categories > button')[3];

    fireEvent.click(typeButton!);
    expect(mockSetActiveMainType).toHaveBeenCalledWith(MainTypes[3]);
    expect(mockSetActiveSubType).toHaveBeenCalledWith(undefined);
    expect(mockSetActiveSubType).toHaveBeenCalledWith(undefined);
  });
});
