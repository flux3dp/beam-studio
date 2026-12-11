import React, { act } from 'react';

import { fireEvent, render, screen, within } from '@testing-library/react';

import en from '@core/app/lang/en';

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: (...args: unknown[]) => mockOpen(...args),
}));

import FocusDemo from './FocusDemo';

const t = en.first_project_guide;
const { calibration } = en;

/** Lets a test say when the film scrolls into or out of view */
let observed: Array<(isIntersecting: boolean) => void> = [];

class FakeIntersectionObserver {
  callback: ConstructorParameters<typeof IntersectionObserver>[0];

  constructor(callback: ConstructorParameters<typeof IntersectionObserver>[0]) {
    this.callback = callback;
  }

  disconnect = jest.fn();

  observe = () => {
    observed.push((isIntersecting) =>
      this.callback([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver),
    );
  };
}

const setReducedMotion = (matches: boolean) => {
  window.matchMedia = jest.fn((query: string) => ({
    addListener: () => {},
    matches: matches && query.includes('prefers-reduced-motion'),
    removeListener: () => {},
  })) as unknown as typeof window.matchMedia;
};

const video = () => document.querySelector('video');
/** The numbered directions (the Help Center links are a list of their own) */
const directions = () => within(document.querySelector('ol')!).getAllByRole('listitem');
const sources = () => [...document.querySelectorAll('source')].map((source) => source.getAttribute('src'));
const scrollIntoView = (isIntersecting = true) => act(() => observed.forEach((show) => show(isIntersecting)));

describe('FocusDemo', () => {
  const originalMatchMedia = window.matchMedia;
  let play: jest.SpyInstance;
  let pause: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    observed = [];
    window.IntersectionObserver = FakeIntersectionObserver as unknown as typeof IntersectionObserver;
    setReducedMotion(false);
    play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    pause = jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });

  afterAll(() => {
    window.matchMedia = originalMatchMedia;
  });

  test('beamo II plays its original film with numbered directions', () => {
    render(<FocusDemo model="fbm2" variant="compact" />);

    expect(sources()).toEqual(['video/bm2-focus.webm', 'video/bm2-focus.mp4']);
    expect(video()).toHaveAttribute('poster', 'assets/first-project-guide/focus/bm2-focus-2-probe.jpg');
    expect(video()).toHaveAttribute('preload', 'none');
    expect(video()).toHaveAttribute('controls');
    expect(video()!.muted).toBe(true);
    expect(screen.getByLabelText('Focusing on the material with beamo II')).toBe(video());

    const steps = directions();

    expect(steps.map((step) => step.textContent)).toEqual([
      t.focus_place_material,
      calibration.beamo2_autofocus_material,
      t.focus_stow_probe,
    ]);
    expect(screen.getByText(t.focus_other_head)).toBeInTheDocument();
    // the compact card keeps to the film and its directions
    expect(document.querySelectorAll('img')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: en.flux_101.lessons['2-2'] })).toBeNull();
  });

  test('plays once, muted, when it comes into view, and pauses out of view or on unmount', () => {
    const { unmount } = render(<FocusDemo model="fbm2" variant="page" />);

    expect(play).not.toHaveBeenCalled();
    scrollIntoView();
    expect(play).toHaveBeenCalledTimes(1);

    scrollIntoView(false);
    expect(pause).toHaveBeenCalledTimes(1);

    // coming back is the viewer's to replay
    scrollIntoView();
    expect(play).toHaveBeenCalledTimes(1);

    unmount();
    expect(pause).toHaveBeenCalledTimes(2);
  });

  test('reduced motion and a refused autoplay leave it on its poster, with the controls', async () => {
    setReducedMotion(true);
    render(<FocusDemo model="fbm2" variant="page" />);
    scrollIntoView();
    expect(play).not.toHaveBeenCalled();
    expect(video()).toHaveAttribute('controls');

    setReducedMotion(false);
    play.mockRejectedValueOnce(new DOMException('NotAllowedError'));
    render(<FocusDemo model="fbb1b" variant="page" />);
    await act(async () => scrollIntoView());
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(t.media_failed)).toBeNull();
  });

  test('without a machine the page shows the beamo II example, each direction beside its still', () => {
    render(<FocusDemo variant="page" />);

    expect(sources()[0]).toBe('video/bm2-focus.webm');

    const steps = directions();

    expect(steps.map((step) => step.querySelector('img')!.getAttribute('src'))).toEqual([
      'assets/first-project-guide/focus/bm2-focus-1-material.jpg',
      'assets/first-project-guide/focus/bm2-focus-2-probe.jpg',
      'assets/first-project-guide/focus/bm2-focus-3-lid.jpg',
    ]);
    expect(screen.getByText(t.focus_stills)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: en.flux_101.lessons['2-2'] }));
    expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/articles/13276952000783');
  });

  test('when neither codec plays, the directions and stills stay', () => {
    render(<FocusDemo model="fbm2" variant="compact" />);

    // a source error fires on the source element; the last one means no codec could play
    fireEvent.error(document.querySelectorAll('source')[1]);

    expect(video()).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(t.media_failed);
    expect(directions()).toHaveLength(3);
    expect(document.querySelectorAll('img')).toHaveLength(3);
  });

  test('a model without stills shows its poster in place of a failed film', () => {
    render(<FocusDemo model="fhexa1" variant="compact" />);

    fireEvent.error(video()!);

    expect(video()).toBeNull();
    expect(document.querySelector('img')).toHaveAttribute('src', 'assets/first-project-guide/focus/bb2_focus.jpg');
    expect(screen.getByText('Focusing on the material with HEXA')).toBeInTheDocument();
    expect(screen.getByText(calibration.please_refocus.hexa)).toBeInTheDocument();
  });

  test('original beamo defaults to focusing without the autofocus add-on, and offers it', () => {
    render(<FocusDemo model="fbm1" variant="compact" />);

    expect(sources()).toEqual(['video/bm_focus.webm', 'video/bm_focus.mp4']);
    expect(screen.getByText(calibration.please_refocus.beamo)).toBeInTheDocument();

    fireEvent.click(screen.getByText(calibration.with_af));

    expect(sources()).toEqual(['video/autofocus.webm', 'video/autofocus.mp4']);
    expect(screen.getByText(calibration.please_refocus.beamo_af)).toBeInTheDocument();
    expect(document.querySelectorAll('video')).toHaveLength(1);
  });

  test.each([
    ['fbb1b', 'bb_focus', calibration.please_refocus.beambox],
    ['fbb1p', 'bb_focus', calibration.please_refocus.beambox],
    ['fhexa1', 'bb2_focus', calibration.please_refocus.hexa],
    ['ado1', 'ador-focus-laser', calibration.ador_autofocus_material],
  ])('%s plays %s with its own instruction', (model, stem, instruction) => {
    render(<FocusDemo model={model} variant="page" />);

    expect(sources()).toEqual([`video/${stem}.webm`, `video/${stem}.mp4`]);
    expect(video()).toHaveAttribute('poster', `assets/first-project-guide/focus/${stem}.jpg`);
    expect(screen.getByText(instruction)).toBeInTheDocument();
  });

  test('Ador is labelled as the standard laser head', () => {
    render(<FocusDemo model="ado1" variant="compact" />);

    expect(screen.getByText(t.focus_other_head)).toBeInTheDocument();
  });

  test('a model without a verified focus film gets the manual instruction and its focus article', () => {
    render(<FocusDemo model="fbb2" variant="compact" />);

    expect(video()).toBeNull();
    expect(screen.getByText(t.focus_manual)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en.flux_101.lessons['2-2'] }));
    expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/articles/11900383917199');
  });

  test('an unknown model is never shown another model’s film or article', () => {
    render(<FocusDemo model="fxx9" variant="page" />);

    expect(video()).toBeNull();
    expect(screen.getByText(t.focus_manual)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('reviewed directions replace the shipped ones and keep the beamo II stills', () => {
    const reviewed = ['Fake step one', 'Fake step two', 'Fake step three'];

    render(<FocusDemo model="fbm2" steps={reviewed} variant="page" />);

    const steps = directions();

    expect(steps.map((step) => step.textContent)).toEqual(reviewed);
    expect(steps[0].querySelector('img')).toBeInTheDocument();
    expect(screen.queryByText(t.focus_other_head)).toBeNull();
  });
});
