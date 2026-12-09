import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';

jest.useFakeTimers();

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: mockOpen,
}));

const mockBanners = [
  {
    image_desktop: 'desktop-image-1.png',
    image_mobile: 'mobile-image-1.png',
    url: 'url-1',
  },
  {
    image_desktop: 'desktop-image-2.png',
    image_mobile: 'mobile-image-2.png',
    url: 'url-2',
  },
  {
    image_desktop: 'desktop-image-3.png',
    image_mobile: 'mobile-image-3.png',
    url: 'url-3',
  },
];

import Banners from './Banners';

describe('test Banners', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render correctly', () => {
    const { container } = render(<Banners banners={mockBanners} />);

    expect(container).toMatchSnapshot();

    const banners = container.querySelector('.banners');

    expect(banners).toBeInTheDocument();

    jest.advanceTimersByTime(7000);
    expect(banners).toHaveStyle('right: 200%');
  });

  test('prev/next buttons', () => {
    const { container } = render(<Banners banners={mockBanners} />);
    const banners = container.querySelector('.banners');
    const buttons = container.querySelectorAll('button');

    fireEvent.click(buttons[0]);
    expect(banners).toHaveStyle('right: 0%');
    jest.advanceTimersByTime(500);
    fireEvent.click(buttons[0]);
    expect(banners).toHaveStyle('right: 200%');
    jest.advanceTimersByTime(500);
    fireEvent.click(buttons[0]);
    expect(banners).toHaveStyle('right: 100%');
    jest.advanceTimersByTime(500);
    fireEvent.click(buttons[0]);
    expect(banners).toHaveStyle('right: 0%');

    jest.advanceTimersByTime(500);
    fireEvent.click(buttons[1]);
    expect(banners).toHaveStyle('right: 100%');
    jest.advanceTimersByTime(500);
    fireEvent.click(buttons[1]);
    expect(banners).toHaveStyle('right: 200%');
    jest.advanceTimersByTime(500);
    fireEvent.click(buttons[1]);
    expect(banners).toHaveStyle('right: 300%');
    jest.advanceTimersByTime(500);
    fireEvent.click(buttons[1]);
    expect(banners).toHaveStyle('right: 400%');
    jest.advanceTimersByTime(500);
    fireEvent.click(buttons[1]);
    expect(banners).toHaveStyle('right: 200%');
  });

  test('auto loop', () => {
    const { container } = render(<Banners banners={mockBanners} />);
    const banners = container.querySelector('.banners');

    jest.advanceTimersByTime(7000);
    expect(banners).toHaveStyle('right: 200%');
    jest.advanceTimersByTime(7500);
    expect(banners).toHaveStyle('right: 300%');
    jest.advanceTimersByTime(7500);
    expect(banners).toHaveStyle('right: 400%');
    jest.advanceTimersByTime(7500);
    expect(banners).toHaveStyle('right: 200%');
  });

  test('should hold the current banner while it is hovered or focused', () => {
    const { container } = render(<Banners banners={mockBanners} />);
    const carousel = container.firstElementChild!;
    const banners = container.querySelector('.banners');

    fireEvent.mouseEnter(carousel);
    jest.advanceTimersByTime(20000);
    expect(banners).not.toHaveStyle('right: 200%');

    fireEvent.mouseLeave(carousel);
    jest.advanceTimersByTime(7000);
    expect(banners).toHaveStyle('right: 200%');
  });

  test('should open the banner link and keep off-screen banners out of the tab order', () => {
    const { container } = render(<Banners banners={mockBanners} />);
    const links = container.querySelectorAll('a');

    expect(links).toHaveLength(5);
    // Only the banner on screen can be reached: the copies at both ends and the other banners are off to the sides
    expect(links[1]).not.toHaveAttribute('tabindex');
    [0, 2, 3, 4].forEach((i) => {
      expect(links[i]).toHaveAttribute('tabindex', '-1');
      expect(links[i].parentElement).toHaveAttribute('aria-hidden', 'true');
    });

    fireEvent.click(links[1]);
    expect(mockOpen).toHaveBeenCalledWith('url-1');
  });

  it('should render correctly in mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const { container } = render(<Banners banners={mockBanners} />);

    expect(container).toMatchSnapshot();
  });

  it('should render nothing without banners', () => {
    const { container } = render(<Banners banners={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('should render correctly with only one banner', () => {
    const setTimeout = jest.spyOn(global, 'setTimeout');

    const { container } = render(<Banners banners={[mockBanners[0]]} />);

    expect(container).toMatchSnapshot();
    expect(setTimeout).not.toHaveBeenCalled();
  });
});
