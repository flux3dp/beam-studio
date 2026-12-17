import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

import Views from './Views';

jest.mock('@core/app/components/Generators/GeneratorDialog', () => ({ PreviewHeading: () => null }));

const { image_stamp, stamp, stamp_ui } = i18n.lang.support;
const { editing } = i18n.lang.global;
const button = (name: string) => screen.getByRole('button', { name });
const bitmap = {
  canvas: document.createElement('canvas'),
  contact: new Uint8ClampedArray(8),
  mm: { height: 10, width: 20 },
  pixels: { height: 2, width: 4 },
};
const observer = window.ResizeObserver;
const decode = window.createImageBitmap;
let resize: () => void;

beforeEach(() => {
  window.ResizeObserver = jest.fn().mockImplementation((callback) => {
    resize = callback;

    return { disconnect: jest.fn(), observe: jest.fn() };
  });
});

afterEach(() => {
  window.ResizeObserver = observer;
  window.createImageBitmap = decode;
});

it('switches from simulation to a full-resolution proof, zooms around the pointer and pans without repainting', () => {
  const { rerender } = render(<Views bitmap={bitmap} mode="imprint" src="art.png" />);

  expect(button(stamp_ui.ink_preview)).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(button(stamp_ui.proof));

  const paper = screen.getByRole('img', { name: stamp_ui.proof });
  const canvas = paper.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;

  Object.defineProperties(paper, {
    clientHeight: { value: 500 },
    clientWidth: { value: 1000 },
    getBoundingClientRect: { value: () => ({ height: 500, left: 0, top: 0, width: 1000 }) },
  });
  act(() => resize());
  expect(canvas).toMatchObject(bitmap.pixels);
  expect(canvas.style.width).toBe('920px');
  fireEvent.wheel(paper, { clientX: 750, clientY: 250, deltaY: -420 * Math.log(2) });
  expect(canvas.style.left).toBe('-670px');
  fireEvent.keyDown(paper, { key: 'ArrowRight' });
  expect(canvas.style.left).toBe('-710px');
  paper.setPointerCapture = jest.fn();
  fireEvent(paper, new MouseEvent('pointerdown', { bubbles: true, clientX: 400 }));
  fireEvent(paper, new MouseEvent('pointermove', { bubbles: true, clientX: 450 }));
  expect(canvas.style.left).toBe('-660px');
  expect(ctx.putImageData).toHaveBeenCalledTimes(1);
  rerender(<Views bitmap={{ ...bitmap }} mode="imprint" src="art.png" />);
  expect(ctx.putImageData).toHaveBeenCalledTimes(2);
  expect(canvas.style.left).toBe('-660px');
  fireEvent.click(button(editing.reset_view));
  expect(button(editing.zoom_out)).toBeDisabled();
  expect(canvas.style.left).toBe('40px');
  fireEvent.click(button(stamp_ui.ink_preview));
  expect(canvas.width).toBe(0);
});

it('compares the paper proof by default and keeps the local photo when switching references or modes', async () => {
  const { container, rerender } = render(<Views bitmap={bitmap} mode="photo" src="art.png" />);
  const reference = container.querySelector('input[type="file"]');

  const close = jest.fn();

  window.createImageBitmap = jest.fn().mockResolvedValue(Object.assign(document.createElement('canvas'), { close }));
  await act(async () => {
    fireEvent.change(reference!, { target: { files: [new File(['photo'], 'test.png', { type: 'image/png' })] } });
  });
  expect(close).toHaveBeenCalledTimes(1);

  const photo = screen.getByRole('img', { name: stamp.reference });

  expect(screen.getByRole('img', { name: stamp_ui.proof })).toBeVisible();
  fireEvent.click(button(image_stamp.original));
  expect(screen.getByRole('img', { name: image_stamp.original })).toHaveAttribute('src', 'art.png');
  rerender(<Views bitmap={bitmap} mode="imprint" src="art.png" />);
  expect(screen.getByRole('img', { name: stamp.ink })).toBeVisible();
  rerender(<Views bitmap={bitmap} mode="photo" src="art.png" />);
  fireEvent.click(button(stamp_ui.proof));
  expect(screen.getByRole('img', { name: stamp_ui.proof })).toBeVisible();
  expect(screen.getByRole('img', { name: stamp.reference })).toBe(photo);
  expect(window.createImageBitmap).toHaveBeenCalledTimes(1);
});
