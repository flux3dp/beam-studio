import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { setStorage } from '@core/app/stores/storageStore';

import LessonList from './LessonList';
import type { Flux101Bucket, LessonProgress } from './progress';
import { ANONYMOUS, STORAGE_KEY } from './progress';

const watched = (creditGranted?: boolean): LessonProgress => ({
  completedVia: 'watched',
  creditGranted,
  playedSec: 100,
  resumeSec: 100,
  status: 'completed',
});

const seed = (bucket: Partial<Flux101Bucket>) =>
  setStorage(STORAGE_KEY, { [ANONYMOUS]: { lessons: {}, updatedAt: '2026-01-01T00:00:00.000Z', ...bucket } } as any);

const row = (name: string) => screen.getByText(name).closest('[role="button"]') as HTMLElement;

describe('LessonList', () => {
  beforeEach(() => {
    seed({
      lastLessonId: '2-2',
      lessons: {
        '1-1': watched(true),
        '1-2': { ...watched(), completedVia: 'marked_done' },
        '1-3': watched(),
        // 2-1 runs 220 s and completes at 90 %: 99 s is half way
        '2-1': { playedSec: 99, resumeSec: 99, status: 'in_progress' },
      },
    });
  });

  test('chapter badges show the chapter number, or a check once every lesson is done', () => {
    const { container } = render(<LessonList currentId="2-2" onSelect={jest.fn()} />);
    const badges = container.querySelectorAll('.badge');

    expect(badges).toHaveLength(5);
    expect(badges[0].querySelector('.check')).toBeInTheDocument();
    expect(badges[0]).not.toHaveTextContent(/\d/);
    expect(badges[1].querySelector('.digit')).toHaveTextContent('2');
    expect(screen.getByRole('img', { name: 'Safety First' })).toHaveTextContent('🦺');
    expect(container.querySelectorAll('.progress')[0]).toHaveTextContent('🦺3/3');
    expect(container.querySelectorAll('.progress')[1]).toHaveTextContent(/^0\/4$/);
  });

  test('each lesson names its status', () => {
    render(<LessonList currentId="2-2" onSelect={jest.fn()} />);

    expect(row('Introduction').querySelector('svg')).toHaveAttribute('aria-label', 'Completed');
    expect(row('Focusing the Laser').querySelector('svg')).toHaveAttribute('aria-label', 'Up next');
    expect(row('Filling Water Tank').querySelector('svg')).toHaveAttribute('aria-label', 'In progress');
    // not started: decorative only
    expect(row('Camera Calibration').querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  test('the ring fills with the watching that completes the lesson', () => {
    render(<LessonList currentId="2-2" onSelect={jest.fn()} />);

    expect(row('Filling Water Tank').querySelector('.arc')).toHaveAttribute('style', 'stroke-dasharray: 50.0 100;');
    expect(row('Camera Calibration').querySelector('.arc')).toBeNull();
    expect(row('Introduction').querySelector('.arc')).toBeNull();
  });

  test('a started lesson that is next up says both', () => {
    seed({ lastLessonId: '2-1', lessons: { '2-1': { playedSec: 1, resumeSec: 1, status: 'in_progress' } } });
    render(<LessonList currentId="2-1" onSelect={jest.fn()} />);

    const status = row('Filling Water Tank').querySelector('svg');

    expect(status).toHaveAttribute('aria-label', 'Up next, In progress');
    expect(status).toHaveClass('next');
    // a few seconds still show as a dot
    expect(status!.querySelector('.arc')).toHaveAttribute('style', 'stroke-dasharray: 6.0 100;');
  });

  test('the play triangle is centred on its centroid, right of its bounding box centre', () => {
    const { container } = render(<LessonList currentId="2-2" onSelect={jest.fn()} />);
    const d = container.querySelector('.play')!.getAttribute('d')!;
    const xs = [...d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

    expect(xs).toHaveLength(3);

    const cx = xs.reduce((sum, [x]) => sum + x, 0) / 3;
    const cy = xs.reduce((sum, [, y]) => sum + y, 0) / 3;
    const boxCentre = (Math.min(...xs.map(([x]) => x)) + Math.max(...xs.map(([x]) => x))) / 2;

    expect(cx).toBeCloseTo(10, 5);
    expect(cy).toBeCloseTo(10, 5);
    expect(boxCentre).toBeGreaterThan(10);
  });

  test('marks the current lesson and selects a lesson by click, Enter or Space', () => {
    const onSelect = jest.fn();

    render(<LessonList currentId="2-2" onSelect={onSelect} />);
    expect(row('Focusing the Laser')).toHaveAttribute('aria-current', 'true');
    expect(row('Focusing the Laser')).toHaveClass('current');
    expect(row('Introduction')).not.toHaveAttribute('aria-current');

    fireEvent.click(row('Introduction'));
    fireEvent.keyDown(row('Camera Calibration'), { key: 'Enter' });
    fireEvent.keyDown(row('How to Scan'), { key: ' ' });
    expect(onSelect.mock.calls).toEqual([['1-1'], ['2-3'], ['2-4']]);
  });

  test('credit tags: granted, pending, and a check for a lesson marked done by hand', () => {
    render(<LessonList currentId="2-2" onSelect={jest.fn()} />);

    expect(row('Introduction').querySelector('.credit')).toHaveClass('granted');
    expect(row('Introduction').querySelector('.credit')).toHaveTextContent('+0.5');
    expect(row('Materials & Compatibility').querySelector('.credit')).not.toHaveClass('granted');
    expect(row('Safety Consideration').querySelector('.credit')).toHaveClass('marked');
    expect(row('Filling Water Tank').querySelector('.credit')).toBeNull();
    expect(row('Filling Water Tank')).toHaveTextContent('3:40');
  });
});
