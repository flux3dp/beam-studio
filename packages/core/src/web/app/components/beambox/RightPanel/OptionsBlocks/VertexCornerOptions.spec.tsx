import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useStorageStore } from '@core/app/stores/storageStore';
import { writeCorners } from '@core/app/svgedit/vertexCorners/model';

import VertexCornerOptions from './VertexCornerOptions';

const mockApply = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) =>
    callback({ Canvas: { pathActions: { setVertexCorners: (...args) => mockApply(...args) } } }),
}));
jest.unmock('@core/app/widgets/UnitInput');

const path = () => {
  const elem = document.createElementNS('http://www.w3.org/2000/svg', 'path');

  elem.setAttribute('d', 'M0 0H50V50H0Z');

  return elem;
};

beforeEach(() => {
  jest.clearAllMocks();
  useStorageStore.getState().set('default-units', 'mm');
});

test('keyboard commit from inches applies once to the selected source nodes', () => {
  useStorageStore.getState().set('default-units', 'inches');

  const elem = path();

  render(<VertexCornerOptions elem={elem} selected={[0, 2]} />);

  const input = screen.getByRole('spinbutton', { name: 'Radius' });

  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: '0.1' } });
  fireEvent.keyDown(input, { code: 'Enter', key: 'Enter', keyCode: 13 });
  fireEvent.blur(input);
  expect(mockApply).toHaveBeenCalledTimes(1);
  expect(mockApply).toHaveBeenCalledWith(elem, [0, 2], { size: 25.4 });
});

test('mixed selection exposes size and style. Choosing chamfer issues a style-only edit', async () => {
  const elem = path();

  writeCorners(elem, {
    corners: { 0: { size: 5, style: 'round' }, 1: { size: 7, style: 'chamfer' } },
    source: elem.getAttribute('d')!,
    version: 1,
  });
  render(<VertexCornerOptions elem={elem} selected={[0, 1]} />);
  expect(screen.getByText('Mixed')).toBeInTheDocument();
  expect(screen.getByRole('spinbutton', { name: 'Size' })).toHaveValue('-');
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Vertex corners' }));
  await act(async () => fireEvent.click(screen.getByText('Chamfer')));
  expect(mockApply).toHaveBeenCalledWith(elem, [0, 1], { style: 'chamfer' });
});

test('history updates on the same element refresh the panel and open endpoints have no controls', async () => {
  const elem = path();
  const { rerender } = render(<VertexCornerOptions elem={elem} selected={[0]} />);

  await act(async () => {
    writeCorners(elem, { corners: { 0: { size: 20, style: 'chamfer' } }, source: elem.getAttribute('d')!, version: 1 });
  });
  expect(screen.getByRole('spinbutton', { name: 'Distance' })).toHaveValue('2');
  await act(async () => elem.setAttribute('d', 'M0 0H20V30'));
  rerender(<VertexCornerOptions elem={elem} selected={[0, 2]} />);
  expect(screen.queryByRole('combobox')).toBeNull();
});

test('choosing a style hands the keyboard back to the canvas', async () => {
  const workarea = document.createElement('div');

  workarea.id = 'workarea';
  workarea.tabIndex = -1;
  document.body.append(workarea);
  render(<VertexCornerOptions elem={path()} />);

  const combobox = screen.getByRole('combobox', { name: 'Vertex corners' });

  combobox.focus();
  fireEvent.mouseDown(combobox);
  await act(async () => fireEvent.click(screen.getByText('Round')));
  expect(mockApply).toHaveBeenCalledWith(expect.anything(), undefined, { style: 'round' });
  await act(() => new Promise((resolve) => setTimeout(resolve)));
  expect(document.activeElement).toBe(workarea);
  workarea.remove();
});

test('shows the effective radius without rewriting the requested value and clears the hint on undo', async () => {
  const elem = path();
  const source = 'M0 0H200V60H0Z';

  writeCorners(elem, {
    corners: Object.fromEntries([0, 1, 2, 3].map((index) => [index, { size: 40, style: 'round' }])),
    source,
    version: 1,
  });

  const original = elem.outerHTML;
  const { rerender } = render(<VertexCornerOptions elem={elem} />);

  expect(screen.getByRole('status')).toHaveTextContent('Actual radius 3 mm · Corners limited 4');
  expect(screen.getByRole('spinbutton')).toHaveValue('4');
  rerender(<VertexCornerOptions elem={elem} selected={[0]} />);
  expect(screen.getByRole('status')).toHaveTextContent('Corners limited 1');
  useStorageStore.getState().set('default-units', 'inches');
  rerender(<VertexCornerOptions elem={elem} selected={[0]} />);
  expect(screen.getByRole('status')).toHaveTextContent('0.11811 in');
  expect(elem.outerHTML).toBe(original);
  expect(mockApply).not.toHaveBeenCalled();
  await act(async () => writeCorners(elem, { corners: {}, source, version: 1 }));
  expect(screen.queryByRole('status')).toBeNull();
});
