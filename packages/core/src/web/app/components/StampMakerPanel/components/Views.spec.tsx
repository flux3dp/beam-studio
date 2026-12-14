import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { initialView } from '@core/app/components/common/StampPreview/model';
import i18n from '@core/helpers/i18n';

import Views from './Views';

const mockDraw = jest.fn();

jest.mock('@core/app/components/common/StampPreview/model', () => ({
  ...jest.requireActual('@core/app/components/common/StampPreview/model'),
  renderModel: (...args: unknown[]) => mockDraw(...args),
}));
jest.mock('@core/app/components/Generators/GeneratorDialog', () => ({ PreviewHeading: () => null }));

const bitmap = {
  canvas: document.createElement('canvas'),
  contact: new Uint8ClampedArray(8),
  mm: { height: 10, width: 20 },
  pixels: { height: 2, width: 4 },
};

const observer = window.ResizeObserver;
const { editing } = i18n.lang.global;
const draw = () => act(() => jest.advanceTimersByTime(40));

beforeEach(() => {
  jest.useFakeTimers();
  mockDraw.mockClear();
  window.ResizeObserver = jest.fn().mockImplementation(() => ({ disconnect: jest.fn(), observe: jest.fn() }));
});

afterEach(() => {
  window.ResizeObserver = observer;
  jest.useRealTimers();
});

it('zooms around the pointer, keeps the view on edits and refines only after interaction', () => {
  const { container, rerender } = render(<Views bitmap={bitmap} mode="3d" src="" />);
  const canvas = container.querySelector('canvas')!;

  Object.defineProperties(canvas, {
    clientHeight: { value: 500 },
    clientWidth: { value: 1000 },
    getBoundingClientRect: { value: () => ({ height: 500, left: 0, top: 0, width: 1000 }) },
  });
  draw();
  expect(canvas.width).toBe(1000);
  fireEvent.wheel(canvas, { clientX: 750, clientY: 250, deltaY: -420 * Math.log(2) });
  fireEvent.keyDown(canvas, { key: 'ArrowUp' });
  draw();
  expect(canvas.width).toBe(640);
  expect(mockDraw.mock.lastCall[2]).toMatchObject({ panX: -0.25, panY: 0, zoom: 2 });
  expect(mockDraw.mock.lastCall[2].pitch).not.toBe(initialView.pitch);
  act(() => jest.advanceTimersByTime(160));
  expect(canvas.width).toBe(1000);

  const view = mockDraw.mock.lastCall[2];

  rerender(<Views bitmap={{ ...bitmap }} mode="3d" src="" />);
  draw();
  expect(mockDraw.mock.lastCall[2]).toEqual(view);
  fireEvent.click(screen.getByRole('button', { name: editing.reset_view }));
  draw();
  expect(mockDraw.mock.lastCall[2]).toEqual(initialView);
  expect(screen.getByRole('button', { name: editing.zoom_out })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: editing.zoom_in }));
  draw();
  expect(mockDraw.mock.lastCall[2].zoom).toBeGreaterThan(1);

  const draws = mockDraw.mock.calls.length;

  rerender(<Views bitmap={bitmap} mode="design" src="" />);
  act(() => jest.advanceTimersByTime(300));
  expect(mockDraw).toHaveBeenCalledTimes(draws);
});
