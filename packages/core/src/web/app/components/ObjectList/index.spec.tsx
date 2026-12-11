import React from 'react';

import { act, render } from '@testing-library/react';
import { create } from 'zustand';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

const mockGuideStore = create(() => ({ isOpen: false }));

jest.mock('@core/app/components/FirstProjectGuide/store', () => ({
  useFirstProjectGuideStore: (selector: (state: { isOpen: boolean }) => unknown) => mockGuideStore(selector),
}));

let mockInnerEngraving = false;

jest.mock('@core/helpers/addOn/innerEngraving', () => ({ useInnerEngravingActive: () => mockInnerEngraving }));

let mockIsMobile = false;

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => mockIsMobile }));
jest.mock('./ObjectListPanel', () => () => <div>MockObjectListPanel</div>);
jest.mock('./mobile/MobileObjectList', () => () => <div>MockMobileObjectList</div>);

import ObjectList from './index';

describe('ObjectList host', () => {
  beforeEach(() => {
    mockInnerEngraving = false;
    mockIsMobile = false;
    mockGuideStore.setState({ isOpen: false });
    useCanvasStore.setState({ drawerMode: 'object-list', mode: CanvasMode.Draw, mouseMode: 'select' });
  });

  test('hosts the desktop panel, and the sheet on phones', () => {
    const { container, unmount } = render(<ObjectList />);

    expect(container).toHaveTextContent('MockObjectListPanel');
    expect(useCanvasStore.getState().drawerMode).toBe('object-list');
    unmount();

    mockIsMobile = true;
    expect(render(<ObjectList />).container).toHaveTextContent('MockMobileObjectList');
  });

  test.each([
    ['the guide opens', () => mockGuideStore.setState({ isOpen: true })],
    ['Camera Preview starts', () => useCanvasStore.setState({ mouseMode: 'preview' })],
    ['Path Preview starts', () => useCanvasStore.setState({ mode: CanvasMode.PathPreview })],
    ['curve engraving starts', () => useCanvasStore.setState({ mode: CanvasMode.CurveEngraving })],
  ])('closes when %s, and stays closed after', (_, change) => {
    render(<ObjectList />);
    act(change);

    expect(useCanvasStore.getState().drawerMode).toBe('none');

    act(() => {
      mockGuideStore.setState({ isOpen: false });
      useCanvasStore.setState({ mode: CanvasMode.Draw, mouseMode: 'select' });
    });
    expect(useCanvasStore.getState().drawerMode).toBe('none');
  });

  test('leaves other drawers alone', () => {
    useCanvasStore.setState({ drawerMode: 'ai-generate' });
    render(<ObjectList />);
    act(() => mockGuideStore.setState({ isOpen: true }));

    expect(useCanvasStore.getState().drawerMode).toBe('ai-generate');
  });

  test('closes in inner engraving', () => {
    mockInnerEngraving = true;
    render(<ObjectList />);

    expect(useCanvasStore.getState().drawerMode).toBe('none');
  });
});
