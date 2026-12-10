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
