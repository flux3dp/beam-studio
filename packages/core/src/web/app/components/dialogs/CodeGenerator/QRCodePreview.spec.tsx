import React from 'react';

import { fireEvent, render } from '@testing-library/react';

jest.mock('./ZoomToolbar', () => ({ onZoomIn }: { onZoomIn: () => void }) => <button onClick={onZoomIn}>Zoom</button>);

import QRCodePreview from './QRCodePreview';

beforeEach(() => jest.clearAllMocks());

test('centers a zoomed preview, allows dragging, and keeps the imported SVG unchanged', () => {
  const { container, getByRole } = render(<QRCodePreview errorLevel="M" isInvert={false} value="123" />);
  const view = container.querySelector<HTMLDivElement>('.artwork')!;
  const svg = view.querySelector('svg')!;
  const source = svg.outerHTML;

  Object.defineProperties(view, {
    clientHeight: { value: 400 },
    clientWidth: { value: 420 },
    scrollHeight: { value: 500 },
    scrollWidth: { value: 500 },
  });
  view.setPointerCapture = jest.fn();
  fireEvent.click(getByRole('button'));
  expect([view.scrollLeft, view.scrollTop]).toEqual([40, 50]);

  const pointer = (type: string, x: number, y: number) =>
    fireEvent(
      view,
      Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), {
        pointerId: 1,
        pointerType: 'mouse',
      }),
    );

  pointer('pointerdown', 100, 100);
  pointer('pointermove', 120, 130);
  expect([view.scrollLeft, view.scrollTop]).toEqual([20, 20]);
  pointer('lostpointercapture', 120, 130);
  pointer('pointermove', 130, 140);
  expect([view.scrollLeft, view.scrollTop]).toEqual([20, 20]);
  expect(view.querySelector('svg')?.outerHTML).toBe(source);
});
