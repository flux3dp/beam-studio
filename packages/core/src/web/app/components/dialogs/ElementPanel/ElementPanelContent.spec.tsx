import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import { ContentType } from '@core/app/constants/element-panel-constants';
import { useScreenStore } from '@core/app/stores/screenStore';

window.innerHeight = 667;

jest.mock('@core/app/contexts/ElementPanelContext', () => ({ ElementPanelContext: React.createContext({}) }));

jest.mock('./MainContent', () => 'main-content');
jest.mock('./BackButton', () => 'back-button');
jest.mock('./SearchBar', () => 'search-bar');
jest.mock('./MainTypeSelector', () => 'main-type-selector');

import ElementPanelContent from './ElementPanelContent';

describe('test ElementPanelContent', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render MainType correctly', () => {
    const { baseElement } = render(
      <ElementPanelContext value={{ contentType: ContentType.MainType, open: true } as any}>
        <ElementPanelContent />
      </ElementPanelContext>,
    );

    expect(baseElement).toMatchSnapshot();
  });

  it('should render Search correctly', () => {
    const { baseElement } = render(
      <ElementPanelContext value={{ contentType: ContentType.Search, open: true } as any}>
        <ElementPanelContent />
      </ElementPanelContext>,
    );

    expect(baseElement).toMatchSnapshot();
  });
});

describe('test ElementPanelContent closing and announcing', () => {
  test('the close button closes the drawer', () => {
    const onClose = jest.fn();
    const { getByRole } = render(
      <ElementPanelContext value={{ contentType: ContentType.MainType, onClose, open: true } as any}>
        <ElementPanelContent />
      </ElementPanelContext>,
    );

    fireEvent.click(getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('an insert that keeps the drawer open is announced', () => {
    const { getByRole } = render(
      <ElementPanelContext value={{ addedCount: 1, contentType: ContentType.MainType, open: true } as any}>
        <ElementPanelContent />
      </ElementPanelContext>,
    );

    expect(getByRole('status')).toHaveTextContent('Element added to canvas.');
  });
});

describe('test ElementPanelContent in mobile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: true });
  });

  it('should render MainType correctly', () => {
    const { baseElement } = render(
      <ElementPanelContext value={{ contentType: ContentType.MainType, open: true } as any}>
        <ElementPanelContent />
      </ElementPanelContext>,
    );

    expect(baseElement).toMatchSnapshot();
  });

  it('should render SubType correctly', () => {
    const { baseElement } = render(
      <ElementPanelContext value={{ contentType: ContentType.SubType, open: true } as any}>
        <ElementPanelContent />
      </ElementPanelContext>,
    );

    expect(baseElement).toMatchSnapshot();
  });

  it('should render Search correctly', () => {
    const { baseElement } = render(
      <ElementPanelContext value={{ contentType: ContentType.Search, open: true } as any}>
        <ElementPanelContent />
      </ElementPanelContext>,
    );

    expect(baseElement).toMatchSnapshot();
  });
});

describe('test ElementPanelContent sections', () => {
  const sections = [{ content: <div>templates-content</div>, key: 'templates', label: 'Templates' }];
  const renderWithSections = (open = true) => (
    <ElementPanelContext value={{ contentType: ContentType.MainType, open } as any}>
      <ElementPanelContent sections={sections} />
    </ElementPanelContext>
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('without sections there are no tabs: the generators picker stays an icon browser', () => {
    const { container, queryByRole } = render(
      <ElementPanelContext value={{ contentType: ContentType.MainType, open: true } as any}>
        <ElementPanelContent />
      </ElementPanelContext>,
    );

    expect(queryByRole('tablist')).toBeNull();
    expect(container.ownerDocument.querySelector('main-content')).not.toBeNull();
  });

  test('opens at Icons; Templates replaces the icon list, its search and its categories', () => {
    const { baseElement, getByRole, queryByText } = render(renderWithSections());

    expect(getByRole('tab', { name: 'Icons' })).toHaveAttribute('aria-selected', 'true');
    expect(getByRole('tabpanel')).toContainElement(baseElement.querySelector('main-content') as HTMLElement);
    expect(baseElement.querySelector('search-bar')).not.toBeNull();

    fireEvent.click(getByRole('tab', { name: 'Templates' }));

    expect(getByRole('tabpanel')).toHaveTextContent('templates-content');
    expect(getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'element-panel-section-templates');
    expect(baseElement.querySelector('main-content')).toBeNull();
    expect(baseElement.querySelector('search-bar')).toBeNull();
    expect(baseElement.querySelector('main-type-selector')).toBeNull();
    // the drawer keeps its title and close button
    expect(getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(queryByText('Elements')).not.toBeNull();
  });

  test('every opening starts at Icons again', () => {
    const { getByRole, rerender } = render(renderWithSections());

    fireEvent.click(getByRole('tab', { name: 'Templates' }));
    rerender(renderWithSections(false));
    rerender(renderWithSections(true));

    expect(getByRole('tab', { name: 'Icons' })).toHaveAttribute('aria-selected', 'true');
  });

  test('on a phone the sections sit above the list in the sheet', () => {
    useScreenStore.setState({ isMobile: true });

    const { baseElement, getByRole } = render(renderWithSections());

    expect(baseElement.querySelector('search-bar')).not.toBeNull();

    fireEvent.click(getByRole('tab', { name: 'Templates' }));

    expect(getByRole('tabpanel')).toHaveTextContent('templates-content');
    expect(baseElement.querySelector('search-bar')).toBeNull();
    expect(baseElement.querySelector('back-button')).toBeNull();
  });
});
