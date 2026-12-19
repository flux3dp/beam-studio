import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { useBoxgenStore } from '@core/app/stores/boxgenStore';

import BoxSelector from './BoxSelector';
import Controller from './Controller';

jest.mock('./useBoxgenWorkarea', () => () => ({
  lengthUnit: { decimal: 2, unit: 'mm', unitRatio: 1 },
  workarea: { canvasHeight: 210, canvasWidth: 300, label: 'beamo', value: 'fbm1' },
}));

function Settings() {
  const polygon = useBoxgenStore(({ boxData }) => boxData.sides !== undefined);

  return (
    <>
      <BoxSelector />
      <Controller key={String(polygon)} />
    </>
  );
}

test('switches modes independently and restores the actual inside dimensions', async () => {
  useBoxgenStore.getState().reset();

  const { container, findByText, getByText, queryByText } = render(<Settings />);
  const input = (name: string) => container.querySelector<HTMLInputElement>('input#' + name)!;

  fireEvent.change(input('depth'), { target: { value: '120' } });
  fireEvent.click(getByText('Polygonal prism'));
  expect(input('sides')).toBeInTheDocument();
  expect(input('depth')).toBeNull();
  expect(input('width').value).toBe('40.00');
  fireEvent.click(getByText('Inside'));
  fireEvent.click(container.querySelector('button#cover')!);
  expect(useBoxgenStore.getState().boxData.width).toBeCloseTo(40 + 6 * Math.tan(Math.PI / 6));
  expect(useBoxgenStore.getState().boxData.height).toBe(83);
  fireEvent.click(getByText('Basic Box'));
  expect(input('depth').value).toBe('120.00');
  expect(queryByText('Sides')).toBeNull();
  fireEvent.click(getByText('Polygonal prism'));
  expect(input('width').value).toBe('40.00');
  expect(input('height').value).toBe('80.00');
  fireEvent.change(input('width'), { target: { value: '200' } });
  expect(getByText(/A panel exceeds/)).toBeInTheDocument();
  fireEvent.change(input('width'), { target: { value: '1' } });
  expect(await findByText(/Increase the side length/)).toBeInTheDocument();
});

test('switching modes restores a custom stock entry with its unit', () => {
  useBoxgenStore.getState().reset();
  useBoxgenStore.getState().updateBoxData({ sheetThickness: 4.75 });

  const { getByText } = render(<Settings />);

  expect(getByText('4.75 mm')).toBeVisible();
  fireEvent.click(getByText('Polygonal prism'));
  fireEvent.click(getByText('Basic Box'));
  expect(getByText('4.75 mm')).toBeVisible();
});

test('validates joints against the committed width, including a single-digit width', () => {
  useBoxgenStore.getState().reset();

  const { container } = render(<Settings />);
  const width = container.querySelector<HTMLInputElement>('input#width')!;

  fireEvent.focus(width);
  for (const value of ['1', '12', '125']) fireEvent.change(width, { target: { value } });
  fireEvent.blur(width);
  expect(useBoxgenStore.getState().boxData).toMatchObject({ joint: 'finger', teethLength: 40, width: 125 });

  fireEvent.focus(width);
  fireEvent.change(width, { target: { value: '8' } });
  fireEvent.blur(width);
  expect(useBoxgenStore.getState().boxData).toMatchObject({ joint: 'edge', width: 8 });
});
