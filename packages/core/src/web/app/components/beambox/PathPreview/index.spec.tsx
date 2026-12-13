import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

const mockParts = jest.fn();

jest.mock('./AssemblyLab/useParts', () => () => mockParts() ?? []);
jest.mock('./AssemblyLab/LazyAssemblyLab', () => () => <div>Assembly workbench</div>);

const mockWeb = jest.fn();
const mockInner = jest.fn();
const mockLocal = jest.fn();

jest.mock('@core/app/stores/globalPreferenceStore', () => ({ useGlobalPreferenceStore: () => mockLocal() }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ useInnerEngravingActive: () => mockInner() }));
jest.mock('@core/helpers/is-web', () => () => mockWeb());
jest.mock('./LazyObjectPreview', () => () => <div>Local render</div>);
jest.mock(
  './PathPreview',
  () =>
    ({ localOnly, onPrepareTask }: { localOnly?: boolean; onPrepareTask?: () => void }) => (
      <>
        <div>{localOnly ? 'Simulation playback' : 'Toolpath playback'}</div>
        {onPrepareTask && (
          <button onClick={onPrepareTask} type="button">
            Prepare job file
          </button>
        )}
      </>
    ),
);

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import Preview from './index';
import { usePreviewMachine } from './previewMachine';

const nativeWorker = globalThis.Worker;

beforeEach(() => {
  jest.resetAllMocks();
  usePreviewMachine.setState(false);
  globalThis.Worker = jest.fn() as unknown as typeof Worker;
});
afterEach(() => {
  globalThis.Worker = nativeWorker;
});
afterEach(() => useCanvasesStore.setState(useCanvasesStore.getInitialState()));

test('isolates playback and empty canvases while keeping the selected mode and chooser', () => {
  const canvases = [
    { id: 'c0', name: 'Front' },
    { id: 'c1', name: 'Back' },
  ];
  const { getByRole, getByText, queryByRole, queryByText } = render(
    <>
      <svg id="svgcontent">
        <g className="layer">
          <rect />
        </g>
        <g className="layer" data-canvas-id="c1">
          <g />
        </g>
        <g className="layer" data-canvas-id="c1" data-repeat="0">
          <path />
        </g>
        <g className="layer" data-canvas-id="c1" display="none">
          <rect />
        </g>
      </svg>
      <Preview />
    </>,
  );

  expect(queryByRole('combobox')).toBeNull();
  act(() => useCanvasesStore.setState({ canvases }));
  expect(getByRole('combobox')).toHaveValue('c0');
  fireEvent.click(getByRole('button', { name: 'Paths' }));
  expect(getByText('Toolpath playback')).toBeVisible();
  act(() => useCanvasesStore.setState({ activeCanvasId: 'c1' }));
  expect(getByRole('combobox')).toHaveValue('c1');
  expect(getByText('No visible artwork on this canvas.')).toBeVisible();
  expect(queryByText('Toolpath playback')).toBeNull();
  expect(queryByText('Local render')).toBeNull();
  act(() => useCanvasesStore.setState({ activeCanvasId: 'c0' }));
  expect(getByText('Toolpath playback')).toBeVisible();
});

test('shows an empty 3D state for guides without suppressing Paths', () => {
  const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  root.id = 'svgcontent';
  root.innerHTML = '<g class="layer" data-strength="0.0"><path /></g>';
  document.body.appendChild(root);
  try {
    const { getByRole, getByText, queryByText } = render(<Preview />);

    expect(getByText('No visible artwork on this canvas.')).toBeVisible();
    expect(queryByText('Local render')).toBeNull();
    fireEvent.click(getByRole('button', { name: 'Paths' }));
    expect(getByText('Toolpath playback')).toBeVisible();
    fireEvent.click(getByRole('button', { name: '3D' }));
    expect(getByText('No visible artwork on this canvas.')).toBeVisible();
  } finally {
    root.remove();
  }
});

test('starts with the local model and releases the path view when switching back', async () => {
  const { findByText, getByRole, queryByText } = render(<Preview />);

  expect(await findByText('Local render')).toBeVisible();
  expect(queryByText('Toolpath playback')).toBeNull();
  expect(queryByText('Vector estimate')).toBeNull();
  fireEvent.click(getByRole('button', { name: 'Paths' }));
  expect(queryByText('Toolpath playback')).toBeVisible();
  expect(queryByText('Local render')).not.toBeVisible();
  fireEvent.click(getByRole('button', { name: '3D' }));
  expect(await findByText('Local render')).toBeVisible();
  expect(queryByText('Toolpath playback')).toBeNull();
});

test('the enabled simulation works offline and never unlocks actual task playback', async () => {
  mockWeb.mockReturnValue(true);
  mockLocal.mockReturnValue(true);

  const { findByText, getByRole, queryByText } = render(<Preview />);

  expect(queryByText('Vector estimate')).toBeNull();
  fireEvent.click(getByRole('button', { name: 'Paths' }));
  expect(await findByText('Simulation playback')).toBeVisible();
  expect(getByRole('button', { name: 'Paths' })).toHaveAttribute('aria-pressed', 'true');
  expect(queryByText('Prepare job file')).toBeNull();
  fireEvent.click(getByRole('button', { name: '3D' }));
  expect(queryByText('Simulation playback')).toBeNull();
  expect(await findByText('Local render')).toBeVisible();
});

test('web discovery gates Paths only and keeps the existing player on disconnect', async () => {
  mockWeb.mockReturnValue(true);

  const { findByText, getByRole } = render(<Preview />);
  const paths = getByRole('button', { name: 'Paths' });

  fireEvent.click(paths);
  expect(await findByText('Local render')).toBeVisible();
  expect(paths).toHaveAccessibleDescription(/No machine/);

  expect(paths).toHaveAttribute('aria-disabled', 'true');
  act(() => usePreviewMachine.setState(true));
  fireEvent.click(paths);

  const player = await findByText('Toolpath playback');

  act(() => usePreviewMachine.setState(false));
  expect(await findByText('Toolpath playback')).toBe(player);
});

test('preserves the path-only inner engraving experience', () => {
  mockInner.mockReturnValue(true);

  const { getByText, queryByRole } = render(<Preview />);

  expect(queryByRole('button', { name: '3D' })).toBeNull();
  expect(getByText('Toolpath playback')).toBeVisible();
});

test('disabling in a sibling tab releases the estimate and does not resume it on re-enable', () => {
  mockWeb.mockReturnValue(true);
  mockLocal.mockReturnValue(true);

  const { getByRole, queryByText, rerender } = render(<Preview />);

  expect(queryByText('Vector estimate')).toBeNull();
  fireEvent.click(getByRole('button', { name: 'Paths' }));
  expect(queryByText('Simulation playback')).toBeVisible();
  mockLocal.mockReturnValue(false);
  rerender(<Preview />);
  expect(queryByText('Simulation playback')).toBeNull();
  expect(queryByText('Vector estimate')).toBeNull();
  mockLocal.mockReturnValue(true);
  rerender(<Preview />);
  expect(getByRole('button', { name: '3D' })).toHaveAttribute('aria-pressed', 'true');
});

test('only shows the lab for eligible documents and keeps the assembly independent of machine discovery', async () => {
  mockWeb.mockReturnValue(true);

  const { findByText, getByRole, queryByRole, rerender } = render(<Preview />);

  expect(queryByRole('button', { name: 'Assembly Lab' })).toBeNull();
  mockParts.mockReturnValue([{ id: 'part' }]);
  rerender(<Preview />);
  fireEvent.click(getByRole('button', { name: 'Assembly Lab' }));
  expect(await findByText('Assembly workbench')).toBeVisible();
  expect(getByRole('button', { name: 'Paths' })).toHaveAttribute('aria-disabled', 'true');
  mockParts.mockReturnValue([]);
  rerender(<Preview />);
  expect(queryByRole('button', { name: 'Assembly Lab' })).toBeNull();
  expect(getByRole('button', { name: '3D' })).toHaveAttribute('aria-pressed', 'true');
});

test('a connected web preview prefers WASM and only prepares a task on demand', () => {
  mockWeb.mockReturnValue(true);
  mockLocal.mockReturnValue(true);

  usePreviewMachine.setState(true);

  const { getByRole, getByText, queryByText } = render(<Preview />);

  fireEvent.click(getByRole('button', { name: 'Paths' }));

  const playback = getByText('Simulation playback');

  expect(getByText('Prepare job file')).toBeVisible();

  expect(queryByText('Toolpath playback')).toBeNull();
  act(() => usePreviewMachine.setState(false));
  expect(queryByText('Prepare job file')).toBeNull();
  act(() => usePreviewMachine.setState(true));
  expect(getByText('Simulation playback')).toBe(playback);
  fireEvent.click(getByText('Prepare job file'));
  expect(getByText('Toolpath playback')).toBeVisible();
  expect(queryByText('Simulation playback')).toBeNull();
  fireEvent.click(getByRole('button', { name: '3D' }));
  fireEvent.click(getByRole('button', { name: 'Paths' }));
  expect(getByText('Simulation playback')).toBeVisible();
});

test('desktop uses the shared native planner with a single Paths action', () => {
  mockLocal.mockReturnValue(true);

  const { getByRole, getByText, queryByText } = render(<Preview />);

  fireEvent.click(getByRole('button', { name: 'Paths' }));
  expect(getByText('Toolpath playback')).toBeVisible();
  expect(queryByText('Vector estimate')).toBeNull();
});

test('a browser without workers still supports native Paths when a machine is found', () => {
  mockWeb.mockReturnValue(true);
  mockLocal.mockReturnValue(true);
  globalThis.Worker = undefined as unknown as typeof Worker;

  const { getByRole, getByText } = render(<Preview />);
  const paths = getByRole('button', { name: 'Paths' });

  expect(paths).toHaveAttribute('aria-disabled', 'true');
  act(() => usePreviewMachine.setState(true));
  fireEvent.click(paths);
  expect(getByText('Toolpath playback')).toBeVisible();
});
