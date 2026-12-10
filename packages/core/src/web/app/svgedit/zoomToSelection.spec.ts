const mockGetSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: () => mockGetSelectedElements(),
}));

const mockGetBBoxFromElements = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBoxFromElements: (...args: unknown[]) => mockGetBBoxFromElements(...args),
}));

const mockZoom = jest.fn();

jest.mock('@core/app/svgedit/workarea', () => ({ zoom: (...args: unknown[]) => mockZoom(...args) }));

const mockPreference = { show_rulers: false };

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => mockPreference },
}));

import zoomToSelection from './zoomToSelection';

const setUpDom = (width: number, height: number) => {
  document.body.innerHTML = '<div id="workarea"></div><svg id="svgcontent" x="100" y="50"></svg>';

  const workarea = document.getElementById('workarea')!;

  Object.defineProperty(workarea, 'clientWidth', { value: width });
  Object.defineProperty(workarea, 'clientHeight', { value: height });
  Object.defineProperty(workarea, 'scrollLeft', { value: 0, writable: true });
  Object.defineProperty(workarea, 'scrollTop', { value: 0, writable: true });

  return workarea;
};

describe('zoomToSelection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPreference.show_rulers = false;
    mockGetSelectedElements.mockReturnValue([document.createElementNS('http://www.w3.org/2000/svg', 'rect')]);
  });

  it('caps the zoom at 200% for a small selection', () => {
    setUpDom(1000, 800);
    mockGetBBoxFromElements.mockReturnValue({ height: 50, width: 100, x: 0, y: 0 });

    zoomToSelection();

    expect(mockGetBBoxFromElements).toHaveBeenCalledWith(expect.any(Array), {
      ignoreRotation: false,
      withStroke: true,
    });
    expect(mockZoom).toHaveBeenCalledWith(0.2);
  });

  it('fits a large selection inside the inset area and centres it', () => {
    const workarea = setUpDom(1000, 800);

    mockGetBBoxFromElements.mockReturnValue({ height: 5000, width: 10000, x: 0, y: 0 });

    zoomToSelection();

    // inset 1000 - 56 - 56 = 888 wide, 800 - 56 - 120 = 624 high
    const zoom = 888 / 10000;

    expect(mockZoom).toHaveBeenCalledWith(zoom);
    expect(workarea.scrollLeft).toBeCloseTo(100 + 5000 * zoom - (56 + 888 / 2));
    expect(workarea.scrollTop).toBeCloseTo(50 + 2500 * zoom - (56 + 624 / 2));
  });

  it('fits a vertical line by its height', () => {
    setUpDom(1000, 800);
    mockGetBBoxFromElements.mockReturnValue({ height: 10000, width: 0, x: 0, y: 0 });

    zoomToSelection();

    expect(mockZoom).toHaveBeenCalledWith(624 / 10000);
  });

  it('leaves room for the rulers', () => {
    setUpDom(1000, 800);
    mockPreference.show_rulers = true;
    mockGetBBoxFromElements.mockReturnValue({ height: 5000, width: 10000, x: 0, y: 0 });

    zoomToSelection();

    expect(mockZoom).toHaveBeenCalledWith((888 - 15) / 10000);
  });

  it('does nothing without a selection or a measurable box', () => {
    setUpDom(1000, 800);
    mockGetSelectedElements.mockReturnValue([]);
    zoomToSelection();

    mockGetSelectedElements.mockReturnValue([document.createElementNS('http://www.w3.org/2000/svg', 'rect')]);
    mockGetBBoxFromElements.mockReturnValue({ height: 0, width: 0, x: 0, y: 0 });
    zoomToSelection();

    expect(mockZoom).not.toHaveBeenCalled();
  });
});
