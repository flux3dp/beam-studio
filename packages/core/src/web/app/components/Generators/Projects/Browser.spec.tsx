import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { DrawerExit } from '@core/app/widgets/drawerExit';

import Browser from './Browser';
import { families, inFamily } from './catalog';
import { loadSamples } from './lazy';

const mockOpen = jest.fn();

jest.mock('./openLayerTool', () => ({
  loadLayerTool: async (id: string) => () => mockOpen(id),
}));

jest.mock('./lazy', () => ({
  loadDialog: async () => ({ showProject: (...args: unknown[]) => mockOpen(...args) }),
  loadSamples: jest.fn(async () => ({ getSample: async () => ({ error: 'fit' }) })),
}));

const close = jest.fn();
const renderList = (restricted = false) =>
  render(<Browser generators={[]} listClass="list" onClose={close} renderTool={() => null} restricted={restricted} />);

beforeEach(() => {
  jest.clearAllMocks();
  useCanvasStore.setState({ drawerMode: 'generator' });
});
test('inner engraving has no project or search surface', () => {
  renderList(true);
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(screen.queryByText('By project')).not.toBeInTheDocument();
});
test('shows the project totals, uses matching layered artwork and keeps keyboard navigation local', async () => {
  renderList();
  fireEvent.click(screen.getByText('By project'));
  expect(screen.getByRole('heading', { name: /Project library.*56/ })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /Layered projects.*2/ })).toBeInTheDocument();

  const cutting = screen.getByRole('button', { name: /Layered Cutting/ });
  const slicer = screen.getByRole('button', { name: /3D Model Layers/ });

  expect(cutting.querySelector('img')).toHaveAttribute('src', 'core-img/generators/layered-cutting.webp');
  expect(slicer.querySelector('img')).toHaveAttribute('src', 'core-img/generators/model-slicer.webp');
  fireEvent.error(cutting.querySelector('img')!);
  expect(cutting.querySelector('svg')).toBeInTheDocument();
  fireEvent.keyDown(cutting, { key: 'ArrowRight' });
  expect(slicer).toHaveFocus();

  const names = screen.getByRole('button', { name: /Names & signs/ });

  fireEvent.keyDown(names, { key: 'ArrowDown' });
  expect(screen.getByRole('button', { name: /Weddings & events/ })).toHaveFocus();
  fireEvent.keyDown(names, { key: 'End' });
  expect(screen.getByRole('button', { name: /Desk & stationery/ })).toHaveFocus();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'G3' } });
  expect(screen.getByRole('heading', { name: /Project library.*10/ })).toBeInTheDocument();
});

test('all 56 thumbnails follow their project ID without building geometry until an image fails', async () => {
  const { container } = renderList();

  fireEvent.click(screen.getByText('By project'));

  const urls = new Set<string>();

  for (const family of families) {
    fireEvent.click(container.querySelector(`[data-family="${family.id}"]`)!);
    for (const project of inFamily(family)) {
      const image = container.querySelector(`[data-project="${project.id}"] img`)!;
      const url = `core-img/generators/samples/${project.id}.webp`;

      expect(image).toHaveAttribute('src', url);
      expect(image).toHaveAttribute('alt', '');
      urls.add(url);
    }
    fireEvent.click(screen.getByLabelText('All categories'));
  }

  expect(urls.size).toBe(56);
  expect(loadSamples).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'G51' } });

  const ruler = container.querySelector('[data-project="G51"] img')!;

  expect(ruler).toHaveAttribute('src', 'core-img/generators/samples/G51.webp');
  await act(async () => {
    fireEvent.error(ruler);
  });
  expect(loadSamples).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: /Ruler/ })).toBeEnabled();
});

test('moves focus into a family and back without flattening the project list', async () => {
  renderList();
  fireEvent.click(screen.getByText('By project'));
  fireEvent.click(screen.getByText('Names & signs'));
  expect(screen.getByRole('button', { name: /Joined lettering/ })).toHaveFocus();
  expect(screen.queryByText('Pencil jig')).not.toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('All categories'));
  expect(screen.getByRole('button', { name: /Names & signs/ })).toHaveFocus();

  const query = screen.getByRole('textbox');

  fireEvent.change(query, { target: { value: 'G' } });
  expect(screen.queryByText('Pencil jig')).not.toBeInTheDocument();
  fireEvent.change(query, { target: { value: 'zzz123' } });
  fireEvent.click(screen.getByText('Clear search'));
  expect(query).toHaveValue('');
  fireEvent.change(query, { target: { value: 'g07' } });
  fireEvent.keyDown(query, { key: 'Enter' });
  await waitFor(() => expect(mockOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'G07' })));
  expect(close).toHaveBeenCalledTimes(1);
});
test('leaving the drawer cancels a pending dialog, even if the drawer reopens before loading ends', async () => {
  renderList();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'G07' } });
  await act(async () => {
    fireEvent.click(screen.getByText('Pencil jig'));
    useCanvasStore.setState({ drawerMode: 'none' });
    useCanvasStore.setState({ drawerMode: 'generator' });
  });
  expect(mockOpen).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
});

test.each(['closed', 'interrupted', 'reopened'])('waits for the drawer to return focus (%s)', async (state) => {
  let finish!: (closed: boolean) => void;
  const exit = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  const onClose = jest.fn(() => useCanvasStore.setState({ drawerMode: 'none' }));

  render(
    <DrawerExit value={() => exit}>
      <Browser generators={[]} listClass="list" onClose={onClose} renderTool={() => null} />
    </DrawerExit>,
  );

  const input = screen.getByRole('textbox');

  fireEvent.change(input, { target: { value: 'G51' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(mockOpen).not.toHaveBeenCalled();
  await act(async () => {
    if (state === 'reopened') useCanvasStore.setState({ drawerMode: 'generator' });

    finish(state !== 'interrupted');
  });
  expect(mockOpen).toHaveBeenCalledTimes(state === 'closed' ? 1 : 0);
});

test('Escape from the focused project returns to its family button', async () => {
  renderList();
  fireEvent.click(screen.getByText('By project'));
  fireEvent.click(screen.getByText('Workshop tools'));

  const project = screen.getByRole('button', { name: /Pencil jig/ });

  expect(project).toHaveFocus();
  await act(async () => {
    fireEvent.keyDown(project, { key: 'Escape' });
  });
  expect(screen.getByRole('button', { name: /Workshop tools/ })).toHaveFocus();
  expect(close).not.toHaveBeenCalled();
});

test('narrowing a broad search keeps matching designs and restores the search when going back', async () => {
  renderList();

  const query = screen.getByRole('textbox');

  fireEvent.change(query, { target: { value: 'G3' } });

  const shop = screen.getByRole('button', { name: /Shop & packaging/ });

  expect(shop).toHaveTextContent('6');
  fireEvent.click(screen.getByRole('button', { name: /Play & learning/ }));
  expect(query).toHaveValue('G3');
  expect(screen.getByRole('button', { name: /Domino set/ })).toHaveFocus();
  expect(screen.queryByText('Tic-tac-toe')).not.toBeInTheDocument();
  fireEvent.keyDown(screen.getByText('Domino set'), { key: 'Escape' });
  expect(screen.getByRole('button', { name: /Play & learning/ })).toHaveFocus();
  expect(query).toHaveValue('G3');
  fireEvent.click(screen.getByRole('button', { name: /Shop & packaging/ }));
  fireEvent.change(query, { target: { value: 'G50' } });
  fireEvent.keyDown(query, { key: 'Enter' });
  await waitFor(() => expect(mockOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'G50' })));
});

test('Escape clears a focused search result before leaving the original family and respects composition', async () => {
  renderList();
  fireEvent.click(screen.getByText('By project'));
  fireEvent.click(screen.getByText('Names & signs'));

  const query = screen.getByRole('textbox');

  act(() => query.focus());
  fireEvent.change(query, { target: { value: 'G07' } });
  fireEvent.keyDown(query, { isComposing: true, key: 'Enter' });
  fireEvent.keyDown(query, { isComposing: true, key: 'Escape' });
  expect(query).toHaveValue('G07');

  const result = screen.getByRole('button', { name: /Pencil jig/ });

  act(() => result.focus());
  await act(async () => {
    fireEvent.keyDown(result, { key: 'Escape' });
  });
  expect(query).toHaveValue('');
  expect(query).toHaveFocus();
  expect(screen.getByRole('button', { name: /Joined lettering/ })).toBeInTheDocument();
  fireEvent.keyDown(query, { key: 'Escape' });
  expect(screen.getByRole('button', { name: /Names & signs/ })).toHaveFocus();
  expect(mockOpen).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
});

test.each([
  ['Layered Cutting Generator', 'layered-cutting'],
  ['STL', 'model-slicer'],
  ['圖片分層', 'layered-cutting'],
])('opens a single matching dedicated tool for %s', async (term, id) => {
  renderList();

  const search = screen.getByRole('textbox');

  fireEvent.change(search, { target: { value: term } });
  fireEvent.keyDown(search, { key: 'Enter' });
  await waitFor(() => expect(mockOpen).toHaveBeenCalledWith(id));
  expect(close).toHaveBeenCalledTimes(1);
});
