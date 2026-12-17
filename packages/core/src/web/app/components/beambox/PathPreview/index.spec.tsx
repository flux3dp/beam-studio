import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

const mockParts = jest.fn();
const mockLoad = jest.fn();

jest.mock('@core/app/components/CraftTools/entry', () => ({
  CraftEntry: ({ tool }: { tool: string }) => <button type="button">{tool}</button>,
}));
jest.mock('./AssemblyLab/useParts', () => () => mockParts() ?? []);
jest.mock('./AssemblyLab/LazyAssemblyLab', () => () => {
  mockLoad('lab');

  return <div>Assembly workbench</div>;
});

const mockWeb = jest.fn();
const mockInner = jest.fn();
const mockLocal = jest.fn();
const mockCache = jest.fn();

jest.mock('@core/app/stores/globalPreferenceStore', () => ({ useGlobalPreferenceStore: () => mockLocal() }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ useInnerEngravingActive: () => mockInner() }));
jest.mock('@core/helpers/is-web', () => () => mockWeb());
jest.mock('./LazyObjectPreview', () => ({ action }: { action?: React.ReactNode }) => {
  mockLoad('model');

  return <div>Local render{action}</div>;
});
jest.mock(
  './PathPreview',
  () =>
    ({ cache, localOnly, onPrepareTask }: { cache?: object; localOnly?: boolean; onPrepareTask?: () => void }) => {
      mockCache(cache);

      return (
        <>
          <div>{localOnly ? 'Simulation playback' : 'Toolpath playback'}</div>
          {onPrepareTask && (
            <button onClick={onPrepareTask} type="button">
              Prepare job file
            </button>
          )}
        </>
      );
    },
);

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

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

test.each(['model', 'lab'])('keeps Paths available when the %s module fails to load', (mode) => {
  mockParts.mockReturnValue([{ id: 'part' }]);
  mockLoad.mockImplementation((name) => {
    if (mode === name) throw new Error('Cannot find module');
  });

  const log = jest.spyOn(console, 'error').mockImplementation(() => {});

  try {
    const { getByRole, getByText } = render(<Preview />);

    if (mode === 'lab') fireEvent.click(getByRole('button', { name: 'Assembly Lab' }));

    expect(getByRole('alert')).toHaveTextContent(
      'Couldn’t load the 3D preview. Save your work and reopen Beam Studio.',
    );
    fireEvent.click(getByRole('button', { name: 'Paths' }));
    expect(getByText('Toolpath playback')).toBeVisible();
  } finally {
    log.mockRestore();
  }
});

test('starts with the local model and releases the path view when switching back', async () => {
  const { findByText, getByRole, queryByText } = render(<Preview />);

  expect(await findByText('Local render')).toBeVisible();
  expect(getByRole('button', { name: 'inspect' })).toBeVisible();
  expect(queryByText('Toolpath playback')).toBeNull();
  expect(queryByText('Vector estimate')).toBeNull();
  fireEvent.click(getByRole('button', { name: 'Paths' }));
  expect(queryByText('Toolpath playback')).toBeVisible();
  expect(queryByText('Local render')).not.toBeVisible();
  fireEvent.click(getByRole('button', { name: '3D' }));
  expect(await findByText('Local render')).toBeVisible();
  expect(getByRole('button', { name: 'inspect' })).toBeVisible();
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

test.each([true, false])('keeps completed web jobs accessible on returning offline (local %s)', (local) => {
  mockWeb.mockReturnValue(true);
  mockLocal.mockReturnValue(local);
  usePreviewMachine.setState(true);

  const { getByRole, getByText } = render(<Preview />);
  const paths = getByRole('button', { name: 'Paths' });

  fireEvent.click(paths);

  const cache = mockCache.mock.lastCall[0];

  cache.playback = { prepared: { localOnly: false } };
  fireEvent.click(getByRole('button', { name: '3D' }));
  act(() => usePreviewMachine.setState(false));
  fireEvent.click(paths);
  expect(getByText('Toolpath playback')).toBeVisible();
  expect(mockCache.mock.lastCall[0]).toBe(cache);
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
  expect(queryByRole('button', { name: 'tray' })).toBeNull();
  expect(getByRole('button', { name: 'Paths' })).toHaveAttribute('aria-disabled', 'true');
  mockParts.mockReturnValue([]);
  rerender(<Preview />);
  expect(queryByRole('button', { name: 'Assembly Lab' })).toBeNull();
  expect(getByRole('button', { name: '3D' })).toHaveAttribute('aria-pressed', 'true');
});

test('connected web opens an output-ready job even with local simulation enabled', () => {
  mockWeb.mockReturnValue(true);
  mockLocal.mockReturnValue(true);
  usePreviewMachine.setState(true);

  const { getByRole, getByText, queryByText } = render(<Preview />);

  fireEvent.click(getByRole('button', { name: 'Paths' }));
  expect(getByText('Toolpath playback')).toBeVisible();
  expect(queryByText('Simulation playback')).toBeNull();
});

test('discovery during local playback offers an upgrade and keeps the job on return', () => {
  mockWeb.mockReturnValue(true);
  mockLocal.mockReturnValue(true);

  const { getByRole, getByText, queryByText } = render(<Preview />);

  fireEvent.click(getByRole('button', { name: 'Paths' }));

  const playback = getByText('Simulation playback');

  act(() => usePreviewMachine.setState(true));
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
  expect(getByText('Toolpath playback')).toBeVisible();
});

test('shares one cache across 3D and Assembly and drops it on a different canvas, settings or session', () => {
  mockParts.mockReturnValue([{ id: 'part' }]);

  const { getByRole, unmount } = render(<Preview />);
  const switchTo = (name: string) => fireEvent.click(getByRole('button', { name }));
  const cache = () => mockCache.mock.lastCall[0];

  switchTo('Paths');

  const first = cache();

  expect(first).toBeDefined();
  switchTo('Assembly Lab');
  switchTo('3D');
  switchTo('Paths');
  expect(cache()).toBe(first);
  switchTo('3D');
  act(() => useDocumentStore.setState({ 'rotary-chuck-obj-d': 48 }));
  switchTo('Paths');
  expect(cache()).not.toBe(first);

  const changed = cache();

  act(() => useCanvasesStore.setState({ activeCanvasId: 'c1' }));
  expect(cache()).not.toBe(changed);

  const secondCanvas = cache();

  unmount();

  const next = render(<Preview />);

  fireEvent.click(next.getByRole('button', { name: 'Paths' }));
  expect(cache()).not.toBe(secondCanvas);
});

test.each([true, false])('rebuilds the active player after a confirmed machine change (inner %s)', (inner) => {
  mockInner.mockReturnValue(inner);

  const { getByRole, getByText } = render(<Preview />);

  if (!inner) fireEvent.click(getByRole('button', { name: 'Paths' }));

  const first = getByText('Toolpath playback');
  const cache = mockCache.mock.lastCall[0];

  act(() => {
    eventEmitterFactory.createEventEmitter('canvas').emit('preview-machine-changed');
  });
  expect(getByText('Toolpath playback')).not.toBe(first);

  if (!inner) expect(mockCache.mock.lastCall[0]).not.toBe(cache);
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
