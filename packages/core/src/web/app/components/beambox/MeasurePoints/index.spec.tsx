import { act, fireEvent, screen } from '@testing-library/react';

import { usePreparingJob } from '@core/app/actions/beambox/export/GoButton/preparingJob';
import { CanvasMode } from '@core/app/constants/canvasMode';
import lang from '@core/app/lang/en';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useSymbolEditStore } from '@core/app/svgedit/symbolDef/editMode/store';

const mockInner = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => mockInner() }));

import { isMeasuring, startMeasurePoints, stopMeasurePoints } from './index';

const t = lang.measure_points;
const start = () => act(startMeasurePoints);
const originalResizeObserver = window.ResizeObserver;
const matrix = { a: 1, b: 0, c: 0, d: 1, e: 10, f: 20 };
const transform = jest.fn();
const surface = () => document.getElementById('measure-points-surface')!;
const pick = (clientX: number, clientY: number) => fireEvent.mouseDown(surface(), { clientX, clientY });
const key = (name: string) => fireEvent.keyDown(surface(), { key: name });

describe('read-only measurement session', () => {
  beforeEach(() => {
    mockInner.mockReturnValue(false);
    jest.mocked(useDocumentStore.subscribe).mockReturnValue(jest.fn());
    window.ResizeObserver = jest.fn().mockImplementation(() => ({ disconnect: jest.fn(), observe: jest.fn() }));
    document.body.innerHTML = `
      <div id="workarea-container">
        <div id="workarea" tabindex="0">
          <div id="svgcanvas">
            <svg id="svgcontent"><g class="layer"><line/><line/></g></svg>
          </div>
        </div>
      </div>`;
    transform.mockReturnValue(matrix);
    Object.assign(document.getElementById('svgcontent')!, { getScreenCTM: transform });
    Object.assign(document.getElementById('workarea-container')!, {
      getBoundingClientRect: () => ({ bottom: 500, left: 0, right: 500, top: 0 }),
    });
    document.querySelectorAll('line').forEach((line, index) => {
      const x = index ? 400 : 100;
      const y = index ? 420 : 20;

      Object.assign(line, {
        getScreenCTM: transform,
        x1: { baseVal: { value: x } },
        x2: { baseVal: { value: x + 100 } },
        y1: { baseVal: { value: y } },
        y2: { baseVal: { value: y } },
      });
    });
  });

  afterEach(() => {
    act(stopMeasurePoints);
    document.body.innerHTML = '';
    window.ResizeObserver = originalResizeObserver;
  });

  test('blocks canvas edits and shortcuts, snaps across objects, retries and exits without touching the selection', () => {
    const content = document.getElementById('svgcontent')!;
    const original = content.outerHTML;
    const edit = jest.fn();

    document.getElementById('svgcanvas')!.addEventListener('mousedown', edit);
    document.addEventListener('keydown', edit);
    start();
    start();
    expect(screen.getByText(t.start)).toBeVisible();
    expect(surface()).toHaveFocus();
    pick(107, 40);
    expect(screen.getByText(t.end)).toBeVisible();
    pick(110, 40);
    expect(screen.getByText(t.different)).toBeVisible();
    fireEvent.mouseMove(surface(), { clientX: 409, clientY: 440 });
    expect(screen.getByText('ΔX +30.00 mm')).toBeVisible();
    pick(411, 440);
    fireEvent.mouseMove(surface(), { clientX: 800, clientY: 300 });
    expect(screen.getByRole('region')).toHaveTextContent('50.00 mm');
    expect(screen.getByText('ΔY +40.00 mm')).toBeVisible();
    expect(screen.getByText('B · Snapped')).toBeVisible();
    key('Delete');
    key('m');
    fireEvent.click(screen.getByText(t.restart));
    expect(screen.getByText(t.start)).toBeVisible();
    pick(200, 200);
    pick(500, 600);
    expect(screen.getByRole('region')).toHaveTextContent('≈ 50.00 mm');
    key('Escape');
    expect(edit).not.toHaveBeenCalled();
    expect(isMeasuring()).toBe(false);
    expect(content.outerHTML).toEqual(original);
    expect(surface()).toBeNull();
    expect(document.getElementById('workarea')).toHaveFocus();
    fireEvent.mouseDown(content);
    expect(edit).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', edit);
  });

  test('space pan preserves A and keeps the original scene intact, even across zoom and invalid projection', () => {
    const content = document.getElementById('svgcontent')!;
    const original = content.outerHTML;

    start();
    pick(110, 40);
    key(' ');
    pick(120, 60);
    fireEvent.mouseMove(surface(), { clientX: 100, clientY: 50 });
    fireEvent.mouseUp(surface());
    fireEvent.keyUp(surface(), { key: ' ' });
    expect(document.getElementById('workarea')!.scrollLeft).toBe(20);
    expect(content.outerHTML).toEqual(original);
    transform.mockReturnValue(null);
    pick(410, 440);
    expect(screen.getByText(t.unavailable)).toBeVisible();
    expect(screen.queryByText(/ΔY/)).not.toBeInTheDocument();
    transform.mockReturnValue({ ...matrix, a: 0.5, d: 0.5, e: 0, f: 0 });
    pick(200, 210);
    expect(screen.getByRole('region')).toHaveTextContent('50.00 mm');
    fireEvent.click(screen.getByRole('button', { name: /Cancel/ }));
    start();
    expect(screen.queryByText(/ΔY/)).not.toBeInTheDocument();
  });

  test('can move to a nearby endpoint via keyboard, choose it and reach cancel with Tab', () => {
    start();
    key('ArrowLeft');
    key('Enter');
    expect(screen.getByText('A · Snapped')).toBeVisible();
    key('ArrowRight');
    key('Enter');
    expect(screen.getByText('B · Snapped')).toBeVisible();
    key('Tab');
    expect(screen.getByRole('button', { name: /Cancel/ })).toHaveFocus();
    key('Escape');
    expect(isMeasuring()).toBe(false);
  });

  test('survives layer hover, cursor writes and zoom but discards stale anchors after a visibility change', async () => {
    start();
    pick(110, 40);

    const layer = document.querySelector('g')!;

    await act(async () => {
      layer.style.cursor = 'grab';
      layer.style.opacity = '0.6';
      document.getElementById('svgcontent')!.setAttribute('width', '420');
    });
    expect(screen.getByText(t.end)).toBeVisible();
    await act(async () => {
      layer.style.display = 'none';
    });
    expect(isMeasuring()).toBe(false);
  });

  test('disposes the session when geometry changes, the canvas switches or the user clicks outside', async () => {
    start();
    await act(async () => {
      document.querySelector('line')!.setAttribute('x1', '25');
    });
    expect(isMeasuring()).toBe(false);
    start();
    act(() => useCanvasesStore.setState({ activeCanvasId: 'c2' }));
    expect(isMeasuring()).toBe(false);
    start();
    fireEvent.pointerDown(document.body);
    expect(isMeasuring()).toBe(false);
  });

  test('releases shortcut suppression if the editor is unmounted', async () => {
    start();
    await act(async () => {
      document.getElementById('workarea-container')!.remove();
    });
    expect(isMeasuring()).toBe(false);
    expect(fireEvent.keyDown(document.body, { key: 'Delete' })).toBe(true);
  });

  test.each([
    () => useCanvasStore.setState({ mouseMode: 'textedit' }),
    () => useCanvasStore.setState({ mouseMode: 'pathedit' }),
    () => useCanvasStore.setState({ mode: CanvasMode.PathPreview }),
    () => useSymbolEditStore.setState({ info: { defId: 'test', library: false, name: 'Test' } }),
    () => useCameraPreviewStore.setState({ isStarting: true }),
    () => usePreparingJob.setState(true),
  ])('closes and refuses re-entry after a mode switch (%#)', (changeMode) => {
    start();
    expect(isMeasuring()).toBe(true);
    act(changeMode);
    expect(isMeasuring()).toBe(false);
    start();
    expect(isMeasuring()).toBe(false);
  });

  test('rejects inner engraving at dispatch time', () => {
    mockInner.mockReturnValue(true);
    start();
    expect(isMeasuring()).toBe(false);
  });
});
