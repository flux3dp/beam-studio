import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import SidePanel from './SidePanel';

let mockModel = 'fbb2';

jest.mock('@core/app/svgedit/workarea', () => ({
  get model() {
    return mockModel;
  },
}));

const mockTogglePathPreview = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: (selector: (state: any) => any) => {
    if (selector) return selector({ togglePathPreview: mockTogglePathPreview });

    return { togglePathPreview: mockTogglePathPreview };
  },
}));

describe('side panel test', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockModel = 'fbb2';
  });

  it('should render correctly when enabled', () => {
    const handleStartHere = jest.fn();
    const { container } = render(
      <SidePanel
        currentPosition="50, 50 mm"
        cutDist="50 mm"
        estTime="60 s"
        handleStartHere={handleStartHere}
        isStartHereEnabled
        lightTime="30 s"
        rapidDist="30 mm"
        rapidTime="10 s"
        size="100 x 100 mm"
      />,
    );

    expect(container).toMatchSnapshot();

    const buttons = container.querySelectorAll('.ant-btn-default');

    fireEvent.click(buttons[0]);
    expect(handleStartHere).toHaveBeenCalledTimes(1);

    fireEvent.click(buttons[1]);
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
  });

  it('should render correctly when disabled', () => {
    const handleStartHere = jest.fn();
    const { container } = render(
      <SidePanel
        currentPosition="50, 50 mm"
        cutDist="50 mm"
        estTime="60 s"
        handleStartHere={handleStartHere}
        isStartHereEnabled={false}
        lightTime="30 s"
        rapidDist="30 mm"
        rapidTime="10 s"
        size="100 x 100 mm"
      />,
    );

    expect(container).toMatchSnapshot();

    const buttons = container.querySelectorAll('.ant-btn-default');

    fireEvent.click(buttons[0]);
    expect(handleStartHere).toHaveBeenCalledTimes(0);

    fireEvent.click(buttons[1]);
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
  });

  it('should show placeholders instead of NaN before the task is loaded', () => {
    const { container } = render(
      <SidePanel
        currentPosition="0, 0 mm"
        cutDist="NaN mm"
        estTime="NaN s"
        handleStartHere={jest.fn()}
        isLoaded={false}
        isStartHereEnabled
        lightTime="NaN s"
        rapidDist="NaN mm"
        rapidTime="NaN s"
        size="0 x 0 mm"
      />,
    );

    const values = Array.from(container.querySelectorAll('.value')).map((el) => el.textContent);

    expect(values).toEqual(['—', '—', '—', '—', '—', '—', '0, 0\u00A0mm']);
    expect(container.textContent).not.toContain('NaN');

    const placeholders = Array.from(container.querySelectorAll('.value.placeholder')).map((el) => el.textContent);

    expect(placeholders).toEqual(['—', '—', '—', '—', '—', '—']);
  });

  it('should keep each number together with its unit', () => {
    const { container } = render(
      <SidePanel
        currentPosition="50, 50 mm"
        cutDist="50 mm"
        estTime="1 m 27 s"
        handleStartHere={jest.fn()}
        isStartHereEnabled
        lightTime="54 s"
        rapidDist="30 mm"
        rapidTime="33 s"
        size="100 x 100 mm"
      />,
    );

    const values = Array.from(container.querySelectorAll('.value')).map((el) => el.textContent);

    expect(values).toEqual([
      '100 x 100\u00A0mm',
      '1\u00A0m 27\u00A0s',
      '54\u00A0s',
      '33\u00A0s',
      '50\u00A0mm',
      '30\u00A0mm',
      '50, 50\u00A0mm',
    ]);
    expect(container.querySelector('.value.placeholder')).toBeNull();
  });

  it('should hide start here for Promark', () => {
    mockModel = 'fpm1';

    const handleStartHere = jest.fn();
    const { container } = render(
      <SidePanel
        currentPosition="50, 50 mm"
        cutDist="50 mm"
        estTime="60 s"
        handleStartHere={handleStartHere}
        isStartHereEnabled
        lightTime="30 s"
        rapidDist="30 mm"
        rapidTime="10 s"
        size="100 x 100 mm"
      />,
    );

    expect(container).toMatchSnapshot();

    const button = container.querySelector('.ant-btn-default');

    fireEvent.click(button);
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
  });

  describe('path legend', () => {
    const renderPanel = (props: Partial<React.ComponentProps<typeof SidePanel>>) =>
      render(
        <SidePanel
          currentPosition="50, 50 mm"
          cutDist="50 mm"
          estTime="60 s"
          handleStartHere={jest.fn()}
          isStartHereEnabled
          lightTime="30 s"
          rapidDist="30 mm"
          rapidTime="10 s"
          size="100 x 100 mm"
          {...props}
        />,
      );
    const entries = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('.legend-list li')).map((el) => el.textContent);

    it('renders after the buttons once loaded, as a list named by its heading', () => {
      const { container } = renderPanel({ legend: { hasLaser: true, hasPrint: false } });
      const list = screen.getByRole('list', { name: 'Path legend' });

      expect(entries(container)).toEqual([
        'Laser on (cut or engrave)',
        'Travel (laser off)',
        'Head position in preview',
      ]);
      expect(container.querySelector('.buttons').nextElementSibling).toContainElement(list);
      container.querySelectorAll('.swatch').forEach((swatch) => expect(swatch).toHaveAttribute('aria-hidden', 'true'));
      expect(container.querySelector('.legend')).toMatchSnapshot();
    });

    it('is hidden until the task is loaded', () => {
      const { container } = renderPanel({ isLoaded: false, legend: { hasLaser: true, hasPrint: false } });

      expect(container.querySelector('.legend')).toBeNull();
    });

    it('shows printing only for print jobs and both for mixed jobs', () => {
      const { container, rerender } = renderPanel({ legend: { hasLaser: false, hasPrint: true } });

      expect(entries(container)).toEqual(['Printing', 'Travel (laser off)', 'Head position in preview']);

      rerender(
        <SidePanel
          currentPosition="50, 50 mm"
          cutDist="50 mm"
          estTime="60 s"
          handleStartHere={jest.fn()}
          isStartHereEnabled
          legend={{ hasLaser: true, hasPrint: true }}
          lightTime="30 s"
          rapidDist="30 mm"
          rapidTime="10 s"
          size="100 x 100 mm"
        />,
      );
      expect(entries(container)).toEqual([
        'Laser on (cut or engrave)',
        'Printing',
        'Travel (laser off)',
        'Head position in preview',
      ]);
    });

    it('inverts the laser swatch with Invert', () => {
      const { container } = renderPanel({ isInverting: true, legend: { hasLaser: true, hasPrint: false } });

      expect(container.querySelector('.swatch.laser')).toHaveClass('inverted');
    });
  });
});
