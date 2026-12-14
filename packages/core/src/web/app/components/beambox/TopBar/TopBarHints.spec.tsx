import React from 'react';

import { act, render, screen } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';

import TopBarHints from './TopBarHints';

const mockUseInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  useInnerEngravingActive: () => mockUseInnerEngravingActive(),
}));

const mockGetObjectLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (...args: any[]) => mockGetObjectLayer(...args),
}));

const createPolygon = (shape = 'regularPoly') => {
  const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');

  polygon.setAttribute('shape', shape);

  return polygon;
};

const mockMatchMedia = (coarse: boolean) => {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    addEventListener: jest.fn(),
    addListener: jest.fn(),
    matches: query === '(pointer: coarse)' ? coarse : query.includes('max-width'),
    media: query,
    removeEventListener: jest.fn(),
    removeListener: jest.fn(),
  }));
};

describe('test TopBarHints', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseInnerEngravingActive.mockReturnValue(false);
    mockGetObjectLayer.mockReturnValue(null);
    mockMatchMedia(false);
    useCanvasStore.setState({ mode: CanvasMode.Draw, mouseMode: 'select' });
    useSelectedElementStore.setState({ selectedElement: null, selectedElements: [] });
  });

  afterAll(() => {
    window.matchMedia = originalMatchMedia;
  });

  const getStatus = () => screen.getByRole('status');

  test('renders an empty live region by default', () => {
    const { container } = render(<TopBarHints />);

    expect(getStatus()).toHaveAttribute('aria-live', 'polite');
    expect(getStatus()).toHaveAttribute('aria-atomic', 'true');
    expect(getStatus()).toBeEmptyDOMElement();
    expect(container).toMatchSnapshot();
  });

  test('shows the draw hint as soon as Polygon is chosen', () => {
    useCanvasStore.setState({ mouseMode: 'polygon' });
    render(<TopBarHints />);
    expect(getStatus()).toHaveTextContent(
      'Drag from the center. While dragging, press + or − to change sides. Hold Shift to lock the angle.',
    );
  });

  test('shows the sides hint for one selected regular polygon', () => {
    render(<TopBarHints />);
    act(() => useSelectedElementStore.setState({ selectedElement: createPolygon() }));
    expect(getStatus()).toHaveTextContent('Press + / - key to increase / decrease sides.');

    // deselect clears it
    act(() => useSelectedElementStore.setState({ selectedElement: null }));
    expect(getStatus()).toBeEmptyDOMElement();
  });

  test('shows no sides hint for a multi-selection or another element', () => {
    render(<TopBarHints />);

    const tempGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    act(() => useSelectedElementStore.setState({ selectedElement: tempGroup }));
    expect(getStatus()).toBeEmptyDOMElement();

    act(() => useSelectedElementStore.setState({ selectedElement: createPolygon('custom') }));
    expect(getStatus()).toBeEmptyDOMElement();
  });

  test('shows no sides hint for a polygon in a locked or hidden layer', () => {
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    layer.setAttribute('data-lock', 'true');
    mockGetObjectLayer.mockReturnValue({ elem: layer, title: 'Layer 1' });
    useSelectedElementStore.setState({ selectedElement: createPolygon() });

    const { rerender } = render(<TopBarHints />);

    expect(getStatus()).toBeEmptyDOMElement();

    layer.removeAttribute('data-lock');
    layer.setAttribute('display', 'none');
    act(() => useSelectedElementStore.setState({ selectedElement: createPolygon() }));
    rerender(<TopBarHints />);
    expect(getStatus()).toBeEmptyDOMElement();
  });

  test('polygon draw hint wins over a selected polygon while drawing continuously', () => {
    useSelectedElementStore.setState({ selectedElement: createPolygon() });
    useCanvasStore.setState({ mouseMode: 'polygon' });
    render(<TopBarHints />);
    expect(getStatus()).toHaveTextContent('Drag from the center.');
  });

  test('shows the pen hint in path mode and none in node editing', () => {
    useCanvasStore.setState({ mouseMode: 'path' });
    render(<TopBarHints />);
    expect(getStatus()).toHaveTextContent(
      'Click to add a point, drag to curve. Click an endpoint to extend or join, the start to close. Esc to finish.',
    );

    act(() => useCanvasStore.setState({ mouseMode: 'pathedit' }));
    expect(getStatus()).toBeEmptyDOMElement();
  });

  test('uses touch wording on a coarse pointer', () => {
    mockMatchMedia(true);
    useCanvasStore.setState({ mouseMode: 'polygon' });

    const { rerender } = render(<TopBarHints />);

    expect(getStatus()).toHaveTextContent('Drag outward from the center to draw a polygon.');

    act(() => useCanvasStore.setState({ mouseMode: 'path' }));
    rerender(<TopBarHints />);
    expect(getStatus()).toHaveTextContent('Tap an endpoint to extend or join');

    act(() => {
      useCanvasStore.setState({ mouseMode: 'select' });
      useSelectedElementStore.setState({ selectedElement: createPolygon() });
    });
    expect(getStatus()).toHaveTextContent('Adjust the number of sides in the polygon’s properties panel.');
  });

  test('shows nothing outside the 2D draw mode', () => {
    useCanvasStore.setState({ mode: CanvasMode.PathPreview, mouseMode: 'polygon' });

    const { rerender } = render(<TopBarHints />);

    expect(getStatus()).toBeEmptyDOMElement();

    act(() => useCanvasStore.setState({ mode: CanvasMode.CurveEngraving }));
    expect(getStatus()).toBeEmptyDOMElement();

    act(() => useCanvasStore.setState({ mode: CanvasMode.AutoFocus }));
    expect(getStatus()).toBeEmptyDOMElement();

    mockUseInnerEngravingActive.mockReturnValue(true);
    act(() => useCanvasStore.setState({ mode: CanvasMode.Draw }));
    rerender(<TopBarHints />);
    expect(getStatus()).toBeEmptyDOMElement();
  });
});
