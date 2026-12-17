import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { setCameraPreviewState } from '@core/app/stores/cameraPreview';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { setStorage } from '@core/app/stores/storageStore';
import { readEdges } from '@core/app/svgedit/commonLine/geometry';
import { commonLineJobScene } from '@core/app/svgedit/commonLine/jobScene';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import * as curveModel from '@core/app/svgedit/text/curve/model';
import { getBBox } from '@core/app/svgedit/utils/getBBox';

const mockScanCamera = jest.fn();

jest.mock('./smartNest/cameraSource', () => ({ scanCamera: (...args: unknown[]) => mockScanCamera(...args) }));

const mockGetSelectedElements = jest.fn();
const mockClearSelection = jest.fn();
const mockMultiSelect = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: (...args: any[]) => mockClearSelection(...args),
  getSelectedElements: (...args: any[]) => mockGetSelectedElements(...args),
  multiSelect: (...args: any[]) => mockMultiSelect(...args),
}));

const mockAddCommandToHistory = jest.fn();
const mockRevision = jest.fn(() => 0);

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
  getRevision: () => mockRevision(),
}));

const mockMoveElements = jest.fn((dx: number[], dy: number[], [elem]: Element[]) => {
  elem.setAttribute('x', String(dx[0]));
  elem.setAttribute('y', String(dy[0]));
});
const mockChanged = jest.fn();

jest.mock('@core/app/svgedit/operations/move', () => ({
  moveElements: (...args: Parameters<typeof mockMoveElements>) => mockMoveElements(...args),
}));

jest.mock('@core/app/svgedit/transform/rotation', () => ({
  getRotationAngle: () => 0,
  setRotationAngle: (elem: Element, angle: number) => elem.setAttribute('transform', 'rotate(' + angle + ')'),
}));

const mockLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getAllLayers: () => mockLayers() }));
jest.mock('@core/app/svgedit/group/groupUnits', () => ({
  wrapGroupsAsUnits: (elems: Element[]) => ({ elems, unwrap: () => {} }),
}));

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBox: jest.fn((elem: Element) => ({
    height: 10,
    width: 10,
    x: Number(elem.getAttribute('x')),
    y: Number(elem.getAttribute('y')),
  })),
  getBBoxFromElements: () => ({ height: 10, width: 30, x: 0, y: 0 }),
}));

jest.mock('@core/app/svgedit/workarea', () => ({
  boundary: { maxX: 3000, maxY: 2100, minX: 0, minY: 0 },
}));

const mockDraggableModalProps = jest.fn();

jest.mock('@core/app/widgets/DraggableModal', () => (props: any) => {
  mockDraggableModalProps(props);

  return (
    <div>
      <h1>{props.title}</h1>
      <button data-testid="escape" onClick={props.onCancel} type="button" />
      {props.children}
      {props.footer}
    </div>
  );
});

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => false }));

jest.mock('@core/helpers/is-web', () => () => false);

jest.mock('@core/helpers/requirejs-helper', () => jest.fn());

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGCanvas: () => ({ call: mockChanged }),
  getSVGEdit: () => ({ utilities: { getPathDFromElement: (elem: Element) => elem.getAttribute('d') } }),
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));

const mockNestElements = jest.fn();
const mockStop = jest.fn();
const mockConfig = jest.fn();

import { trySwiftray } from './smartNest/swiftray';
import SvgNestButtons from './SvgNestButtons';

const first = { id: 0, rotation: 0, x: 20, y: 20 };
const second = { ...first, id: 1, y: 50 };
const valid = { paths: [], placements: [[first]] };
const respond = (result = valid) => {
  act(() => {
    mockNestElements.mock.calls.at(-1)[3](result);
  });
};

describe('SvgNestButtons', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLayers.mockReturnValue([]);
    (window as any).SvgNest = { config: mockConfig, nestElements: mockNestElements, stop: mockStop };
    setStorage('default-units', 'mm');

    window.svgedit.transformlist = { getTransformList: jest.fn(), removeElementFromListMap: jest.fn() };
    window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    rect.id = 'svg_92';
    document.body.appendChild(rect);
    mockGetSelectedElements.mockReturnValue([rect]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.querySelectorAll('rect, #svgcontent').forEach((element) => element.remove());
  });

  describe('Swiftray search', () => {
    const original = globalThis.Worker;
    const createWorker = jest.fn();

    class TestWorker {
      onerror: () => void;
      onmessage: (event: { data: unknown }) => void;
      postMessage = jest.fn();
      terminate = jest.fn();
    }

    const worker = (): TestWorker => createWorker.mock.results.at(-1)!.value;

    beforeEach(() => {
      jest.useFakeTimers();
      createWorker.mockImplementation(() => new TestWorker());
      globalThis.Worker = createWorker as unknown as typeof Worker;
    });

    afterEach(() => {
      globalThis.Worker = original;
      jest.useRealTimers();
    });

    test.each([false, true])('a detailed search only follows an incomplete dense pass (solved = %s)', (solved) => {
      const points = Array.from({ length: 108 }, (_, i) => {
        const rad = (i * Math.PI) / 54;
        const radius = i % 2 ? 40 : 50;

        return { x: radius * Math.cos(rad), y: radius * Math.sin(rad) };
      });
      const parts = Array.from({ length: 20 }, () => ({ label: 'star', points }));
      const done = jest.fn();
      const stop = trySwiftray(
        {
          boundary: { maxX: 3000, maxY: 2100, minX: 0, minY: 0 },
          parts,
          rotations: 4,
          spacing: 20,
        },
        () => solved,
        done,
      );
      const initial = worker();

      expect(initial.postMessage.mock.calls[0][0].parts[0]).toHaveLength(54);
      initial.onmessage({ data: valid });
      initial.onmessage({ data: null });
      expect(initial.terminate).toHaveBeenCalledTimes(1);
      expect(createWorker).toHaveBeenCalledTimes(solved ? 1 : 2);
      expect(done).toHaveBeenCalledTimes(solved ? 1 : 0);

      if (!solved) {
        expect(worker().postMessage.mock.calls[0][0].parts[0]).toHaveLength(108);
      }

      stop?.();
      expect(worker().terminate).toHaveBeenCalledTimes(1);
    });

    const fixture = (attrs = '') => {
      document.body.insertAdjacentHTML(
        'beforeend',
        `<svg id="svgcontent" data-workarea="fbm1">
        <g class="layer" data-ref="1">
          <path id="stock" data-object-name="Offcut" d="M100 100h50v50h-50z M20 20h500v300h-200v200h-300z"/>
          <rect id="guide" width="100" height="100"/>
        </g>
        <g class="layer" id="laser" data-common-line="1" stroke="black" fill="none" ${attrs}>
          <rect id="first" width="10" height="10"/><rect id="second" width="10" height="10"/>
        </g>
      </svg>`,
      );

      const source = document.getElementById('svgcontent')!;

      mockGetSelectedElements.mockReturnValue([...source.querySelectorAll('#laser rect')]);
      mockLayers.mockReturnValue(Array.from(source.children).map((g) => ({ getGroup: () => g })));

      return source;
    };

    describe('Camera stock', () => {
      const cameraSheet = (id: string, size: number) => ({
        area: size ** 2,
        height: size,
        id,
        isCurrent: () => true,
        stock: {
          holes: [],
          outline: [
            { x: 0, y: 0 },
            { x: size, y: 0 },
            { x: size, y: size },
            { x: 0, y: size },
          ],
        },
        width: size,
      });
      const photo = {
        height: 2100,
        isCurrent: () => true,
        sheets: [cameraSheet('big', 900), cameraSheet('small', 290), cameraSheet('noise', 7)],
        url: 'blob:current',
        width: 3000,
      };

      beforeEach(() => {
        setCameraPreviewState({ backgroundUrl: photo.url, isClean: false });
        mockScanCamera.mockResolvedValue(photo);
      });

      afterEach(() => {
        act(() => setCameraPreviewState({ backgroundUrl: '', isClean: true }));
      });

      test('rechecks camera sheet suitability after resizing selected parts without changing selection', async () => {
        const source = fixture();
        const part = document.createElementNS('http://www.w3.org/2000/svg', 'path');

        part.setAttribute('d', 'M10 10h10v10h-10z');
        source.querySelector('#laser')!.replaceChildren(part);
        mockGetSelectedElements.mockReturnValue([part]);

        const { getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

        await act(async () => {
          fireEvent.click(getByText('Find camera outlines'));
        });

        const select = getByLabelText('Stock shape');

        fireEvent.change(select, { target: { value: 'photo:small' } });
        expect(getByText('Start').closest('button')).toBeEnabled();
        await act(async () => {
          part.setAttribute('d', 'M10 10h400v10h-400z');
        });
        expect(getByText('Start').closest('button')).toBeDisabled();
        expect(select.querySelector('option[value="photo:big"]')).toBeTruthy();
        await act(async () => {
          part.setAttribute('d', 'M10 10h10v10h-10z');
        });
        expect(getByText('Start').closest('button')).toBeEnabled();
      });

      test('waits for opt-in, offers only fitting outlines and sends the chosen one to the real session', async () => {
        fixture();

        const { getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

        expect(mockScanCamera).not.toHaveBeenCalled();
        await act(async () => {
          fireEvent.click(getByText('Find camera outlines'));
        });

        const select = getByLabelText('Stock shape');

        expect(select).toHaveValue('photo:big');
        expect(select.querySelectorAll('option[value^="photo:"]')).toHaveLength(2);
        expect(mockClearSelection).not.toHaveBeenCalled();
        fireEvent.change(select, { target: { value: 'photo:small' } });
        fireEvent.click(getByText('Start'));
        expect(worker().postMessage.mock.calls[0][0].stock.outline[2]).toEqual([290, 290]);
        expect(mockNestElements).not.toHaveBeenCalled();
        expect(mockMoveElements).not.toHaveBeenCalled();
      });

      test.each(['empty', 'failed'])('%s scan cannot default to nesting on the full bed', async (status) => {
        fixture();

        if (status === 'empty') mockScanCamera.mockResolvedValueOnce({ ...photo, sheets: [] });
        else mockScanCamera.mockRejectedValueOnce(new Error('Camera unavailable'));

        const { getByLabelText, getByText, unmount } = render(<SvgNestButtons onClose={jest.fn()} />);

        await act(async () => {
          fireEvent.click(getByText('Find camera outlines'));
        });

        expect(getByText('Start').closest('button')).toBeDisabled();
        expect(createWorker).not.toHaveBeenCalled();
        fireEvent.change(getByLabelText('Stock shape'), { target: { value: '' } });
        expect(getByText('Start').closest('button')).toBeEnabled();
        unmount();
      });

      test('a newer photo invalidates the proposal instead of applying it on the rectangular bed', async () => {
        fixture();

        let valid = true;
        const isCurrent = () => valid;

        mockScanCamera.mockResolvedValueOnce({ ...photo, isCurrent, sheets: [{ ...photo.sheets[0], isCurrent }] });

        const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

        await act(async () => {
          fireEvent.click(getByText('Find camera outlines'));
        });
        fireEvent.click(getByText('Start'));
        act(() => worker().onmessage({ data: { paths: [], placements: [[first, second]] } }));
        expect(getByText('This sheet 2 / 2')).toBeInTheDocument();
        valid = false;
        act(() => setCameraPreviewState({ backgroundUrl: 'blob:retake' }));
        fireEvent.click(getByText('Apply layout'));
        expect(mockMoveElements).not.toHaveBeenCalled();
        expect(mockAddCommandToHistory).not.toHaveBeenCalled();
        expect(getByText('Start').closest('button')).toBeDisabled();
        expect(getByText('The photo or canvas changed. Scan again.')).toBeInTheDocument();
      });

      test('a late capture cannot replace the selected source after a canvas change', async () => {
        fixture();

        const pending = Promise.withResolvers<typeof photo>();

        mockScanCamera.mockReturnValueOnce(pending.promise);

        const { getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

        await act(async () => {
          fireEvent.click(getByText('Find camera outlines'));
        });
        expect(getByText('Start').closest('button')).toBeDisabled();
        act(() => setCameraPreviewState({ backgroundUrl: '', isClean: true }));
        await act(async () => pending.resolve(photo));
        expect(getByLabelText('Stock shape')).toHaveValue('');
        expect(mockScanCamera.mock.calls[0][0].aborted).toBe(true);
        expect(mockMoveElements).not.toHaveBeenCalled();
      });
    });

    test('uses fixed reference stock and shared edges on an unselected drawing, then trims only the export copy', () => {
      const source = fixture();
      const reference = source.firstElementChild!.outerHTML;

      mockGetSelectedElements.mockReturnValue([]);

      const { getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.change(getByLabelText('Stock shape'), { target: { value: 'stock' } });
      fireEvent.change(getByLabelText('Spacing'), { target: { value: '0' } });
      fireEvent.click(getByText('Start'));

      const job = worker().postMessage.mock.calls[0][0];

      expect(job.parts).toHaveLength(2);
      expect(job.mergeLines).toBe(true);
      expect(job.stock.outline).toHaveLength(6);
      expect(job.stock.holes).toHaveLength(1);
      act(() => {
        worker().onmessage({ data: { paths: [], placements: [[first, { ...second, x: 30, y: 20 }]] } });
        worker().onmessage({ data: null });
      });
      expect(getByText('Merge shared edges ≈ 1.00 mm')).toBeInTheDocument();
      expect(document.querySelector('path[fill-rule="evenodd"]')).toBeInTheDocument();
      expect(document.querySelectorAll('svg[aria-hidden] line')).toHaveLength(1);
      expect(mockMoveElements).not.toHaveBeenCalled();
      fireEvent.click(getByText('Apply layout'));
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(source.firstElementChild!.outerHTML).toBe(reference);
      expect(source.querySelectorAll('#laser rect')).toHaveLength(2);
      expect(source.querySelector('#laser')).toHaveAttribute('data-common-line', '1');

      const output = commonLineJobScene(source);
      const distance = Array.from(output.querySelectorAll('#laser > *'))
        .flatMap((elem) => readEdges(shapePath(elem)))
        .reduce((sum, { end, start }) => sum + Math.hypot(start.x - end.x, start.y - end.y), 0);

      expect(distance).toBeCloseTo(70);
      mockAddCommandToHistory.mock.calls[0][0].unapply();
      expect(source.querySelector('#first')).not.toHaveAttribute('x');
      expect(source.firstElementChild!.outerHTML).toBe(reference);
    });

    test.each(['data-kerf="0.2"', 'stroke-dasharray="4 2"', 'data-module="5"', 'data-repeat="0"'])(
      'leaves merging off on an ineligible layer with %s',
      (attrs) => {
        fixture(attrs);

        const { getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

        fireEvent.change(getByLabelText('Spacing'), { target: { value: '0' } });
        fireEvent.click(getByText('Start'));
        expect(worker().postMessage.mock.calls[0][0].mergeLines).toBeUndefined();
      },
    );

    test.each(['#stock', '#laser'])('rejects a proposal after changes to %s', (selector) => {
      const source = fixture();
      const { getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.change(getByLabelText('Stock shape'), { target: { value: 'stock' } });
      fireEvent.change(getByLabelText('Spacing'), { target: { value: '0' } });
      fireEvent.click(getByText('Start'));
      act(() => {
        worker().onmessage({ data: { paths: [], placements: [[first, { ...second, x: 30, y: 20 }]] } });
      });
      source.querySelector(selector)!.setAttribute(selector === '#stock' ? 'd' : 'data-common-line', '0');
      fireEvent.click(getByText('Apply layout'));
      expect(getByText('Could not verify the layout. Drawing unchanged.')).toBeInTheDocument();
      expect(mockMoveElements).not.toHaveBeenCalled();
    });

    test.each(['stock', 'common'])('prevents a rectangular fallback when the %s worker fails', (mode) => {
      fixture();

      const { getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      if (mode === 'stock') fireEvent.change(getByLabelText('Stock shape'), { target: { value: 'stock' } });
      else fireEvent.change(getByLabelText('Spacing'), { target: { value: '0' } });

      fireEvent.click(getByText('Start'));
      act(() => worker().onerror());
      expect(getByText('Could not verify the layout. Drawing unchanged.')).toBeInTheDocument();
      expect(mockNestElements).not.toHaveBeenCalled();
      fireEvent.click(getByText('Done'));
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('sends a conservative curved stock outline with a round hole to the worker', () => {
      const source = fixture();

      source
        .querySelector('#stock')!
        .setAttribute('d', 'M10 10Q260 240 510 10V510H10Z M100 280a20 20 0 1 1 0 40a20 20 0 1 1 0-40Z');

      const { getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.change(getByLabelText('Stock shape'), { target: { value: 'stock' } });
      fireEvent.click(getByText('Start'));

      const { holes, outline } = worker().postMessage.mock.calls[0][0].stock;

      expect(outline.length).toBeGreaterThan(8);
      expect(holes).toHaveLength(1);
      for (const [x, y] of holes[0]) expect(Math.hypot(x - 100, y - 300)).toBeGreaterThan(20);

      fireEvent.click(getByText('Done'));
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('rejects an open reference path without using its bounding box', () => {
      fixture().querySelector('#stock')!.setAttribute('d', 'M0 0h500v500');

      const { getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.change(getByLabelText('Stock shape'), { target: { value: 'stock' } });
      fireEvent.click(getByText('Start'));
      expect(getByText(/Choose one closed outline/)).toBeInTheDocument();
      expect(createWorker).not.toHaveBeenCalled();
      expect(mockNestElements).not.toHaveBeenCalled();
    });

    test('sends only geometry and settings, keeps a verified preview when refinement times out', () => {
      const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.click(getByText('Start'));
      expect(createWorker).toHaveBeenCalledWith(
        expect.stringMatching(/^assets\/swiftray-nesting\/worker\.mjs\?v=[a-f0-9]{20}$/),
        { type: 'module' },
      );
      expect(worker().postMessage).toHaveBeenCalledWith({
        maxX: 3000,
        maxY: 2100,
        minX: 0,
        minY: 0,
        parts: [
          [
            [0, 0],
            [10, 0],
            [10, 10],
            [0, 10],
          ],
        ],
        rotations: 4,
        spacing: 20,
      });
      act(() => {
        worker().onmessage({ data: valid });
        jest.advanceTimersByTime(15_000);
      });
      expect(getByText('This sheet 1 / 1')).toBeInTheDocument();
      expect(mockMoveElements).not.toHaveBeenCalled();
      expect(mockNestElements).not.toHaveBeenCalled();
      fireEvent.click(getByText('Done'));
      expect(worker().terminate).toHaveBeenCalledTimes(1);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(mockStop).not.toHaveBeenCalled();
    });

    test.each(['error', 'timeout', 'invalid result'])('uses SvgNest once after a worker %s', (failure) => {
      const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.click(getByText('Start'));
      act(() => {
        if (failure === 'timeout') jest.advanceTimersByTime(15_000);
        else if (failure === 'error') worker().onerror();
        else worker().onmessage({ data: { paths: [], placements: [[first, first]] } });

        worker().onmessage({ data: null });
        worker().onmessage({ data: valid });
      });
      expect(mockNestElements).toHaveBeenCalledTimes(1);
      expect(mockConfig).toHaveBeenCalledWith({ rotations: 4, spacing: 20 });
      expect(document.querySelector('polygon')).toBeNull();
      respond();
      fireEvent.click(getByText('Apply layout'));
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(mockStop).toHaveBeenCalledTimes(1);
    });

    test('retains an error and stops once if neither solver starts', () => {
      mockNestElements.mockReturnValueOnce(false);

      const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.click(getByText('Start'));
      act(() => worker().onerror());
      fireEvent.click(getByText('Stop'));
      expect(getByText('Could not verify the layout. Drawing unchanged.')).toBeInTheDocument();
      expect(mockStop).toHaveBeenCalledTimes(1);
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('keeps a split-sheet report until the fallback finds a full solution', () => {
      const [a] = mockGetSelectedElements();
      const b = a.cloneNode();

      b.id = 'svg_93';
      document.body.appendChild(b);
      mockGetSelectedElements.mockReturnValue([a, b]);

      const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.click(getByText('Start'));
      act(() => {
        worker().onmessage({ data: { paths: [], placements: [[first], [second]] } });
        worker().onmessage({ data: null });
      });
      expect(getByText('Other sheets 1')).toBeInTheDocument();
      expect(mockNestElements).toHaveBeenCalledTimes(1);
      respond({ paths: [], placements: [[first, second]] });
      expect(getByText('This sheet 2 / 2')).toBeInTheDocument();
      fireEvent.click(getByText('Apply layout'));
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });

    test('does not retry an oversized part or modify the document', () => {
      document.body.insertAdjacentHTML('beforeend', '<svg id="svgcontent"><path d="M0 0h5000v5000H0z"/></svg>');
      mockGetSelectedElements.mockReturnValue([document.querySelector('#svgcontent path')]);

      const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.click(getByText('Start'));
      act(() => {
        worker().onmessage({ data: { paths: [{ id: 0 }], placements: [] } });
        worker().onmessage({ data: null });
      });
      expect(getByText('Too large 1')).toBeInTheDocument();
      expect(mockNestElements).not.toHaveBeenCalled();
      fireEvent.click(getByText('Stop'));
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('interrupts an in-flight worker and ignores late results after restart', () => {
      const { getByText, unmount } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.click(getByText('Start'));

      const firstWorker = worker();

      fireEvent.click(getByText('Stop'));
      fireEvent.click(getByText('Start'));
      act(() => {
        firstWorker.onmessage({ data: valid });
        firstWorker.onerror();
      });
      expect(firstWorker.terminate).toHaveBeenCalledTimes(1);
      expect(mockNestElements).not.toHaveBeenCalled();
      expect(document.querySelector('polygon')).toBeNull();
      unmount();
      expect(worker().terminate).toHaveBeenCalledTimes(1);
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test.each([
      ['counter first', 'M45 30h10v10H45Z M0 110L50 0L100 110Z', 100],
      ['counter last', 'M0 110L50 0L100 110Z M45 30h10v10H45Z', 100],
      ['detached dot', 'M0 30h20v60H0Z M0 0h20v20H0Z', 20],
    ] as const)('nests a compound glyph with %s using its verified envelope', (_, d, width) => {
      const source = fixture();
      const letter = document.createElementNS('http://www.w3.org/2000/svg', 'path');

      letter.setAttribute('d', d);
      source.querySelector('#laser')!.append(letter);
      mockGetSelectedElements.mockReturnValue([letter]);

      const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.click(getByText('Start'));

      const ring: number[][] = worker().postMessage.mock.calls[0][0].parts[0];

      expect(Math.max(...ring.map(([x]) => x))).toBe(width);

      if (width === 100) expect(ring).toContainEqual([50, 0]);

      expect(letter.getAttribute('d')).toBe(d);

      const root = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      root.id = 'selectorParentGroup';
      source.after(root);
      try {
        act(() => worker().onmessage({ data: { paths: [], placements: [[{ id: 0, rotation: 0, x: 50, y: 50 }]] } }));
        expect(root.querySelectorAll('#nest-placement-overlay path')).toHaveLength(1);
        expect(source.querySelector('#nest-placement-overlay')).toBeNull();

        const preview = root.querySelector('path')!;

        expect(preview).toHaveAttribute('fill-rule', 'evenodd');
        expect(preview.getAttribute('d')!.match(/M/g)).toHaveLength(width === 100 ? 2 : 1);
        fireEvent.click(getByText('Apply layout'));
        expect(root.children).toHaveLength(0);
      } finally {
        root.remove();
      }
    });

    test.each([
      ['circle', 500],
      ['ellipse', 250],
    ] as const)('encloses a native %s with tangent edges while preserving its bounds', (tag, ry) => {
      document.body.insertAdjacentHTML('beforeend', '<svg id="svgcontent"><' + tag + ' id="round"/></svg>');
      mockGetSelectedElements.mockReturnValue([document.getElementById('round')]);
      jest.mocked(getBBox).mockReturnValueOnce({ height: 2 * ry, width: 1000, x: 100, y: 200 });

      const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.click(getByText('Start'));

      const ring: number[][] = worker().postMessage.mock.calls[0][0].parts[0];
      const xs = ring.map(([x]) => x);
      const ys = ring.map(([, y]) => y);

      expect(ring).toHaveLength(64);
      expect(Math.min(...xs)).toBeCloseTo(100, 6);
      expect(Math.max(...xs)).toBeCloseTo(1100, 6);
      expect(Math.min(...ys)).toBeCloseTo(200, 6);
      expect(Math.max(...ys)).toBeCloseTo(200 + 2 * ry, 6);
      ring.forEach(([x, y], i) => {
        const [u, v] = ring[(i + 1) % ring.length];

        expect(Math.hypot(((x + u) / 2 - 600) / 500, ((y + v) / 2 - 200 - ry) / ry)).toBeCloseTo(1, 10);
      });
    });

    test('sends the 1 mm envelope of a two-point stroke to Swiftray', () => {
      document.body.insertAdjacentHTML('beforeend', '<svg id="svgcontent"><path d="M10 20h40"/></svg>');
      mockGetSelectedElements.mockReturnValue([document.querySelector('#svgcontent path')]);

      const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

      fireEvent.click(getByText('Start'));
      expect(mockNestElements).not.toHaveBeenCalled();
      expect(worker().postMessage.mock.calls[0][0].parts).toEqual([
        [
          [5, 15],
          [55, 15],
          [55, 25],
          [5, 25],
        ],
      ]);
      expect(document.querySelector('#svgcontent path')).toHaveAttribute('d', 'M10 20h40');
    });
  });

  test('leaves Smart Nest with Done', () => {
    const onClose = jest.fn();
    const { getByText } = render(<SvgNestButtons onClose={onClose} />);

    fireEvent.click(getByText('Done'));
    expect(mockStop).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('Done during a run stops once, keeps the arrangement and closes', async () => {
    const onClose = jest.fn();
    const { getByText } = render(<SvgNestButtons onClose={onClose} />);

    await act(async () => {
      fireEvent.click(getByText('Start'));
    });
    expect(mockNestElements).toHaveBeenCalledTimes(1);
    respond();
    expect(getByText('This sheet 1 / 1')).toBeInTheDocument();
    expect(document.querySelector('polygon')).toHaveAttribute('points', '20,20 30,20 30,30 20,30');
    expect(mockMoveElements).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();

    fireEvent.click(getByText('Done'));
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockMultiSelect).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('opens a setup panel with 2 mm spacing and rotation allowed, without arranging', () => {
    const { getByLabelText } = render(<SvgNestButtons onClose={jest.fn()} />);

    expect(mockDraggableModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ mask: false, title: 'Smart Nest', wrapClassName: 'pass-through', yRef: 'bottom' }),
    );
    expect(getByLabelText('Spacing')).toHaveValue('2');
    expect(getByLabelText('Spacing')).toHaveAttribute('data-testid', 'spacing');
    expect(getByLabelText('Allow rotation')).toBeChecked();
    expect(mockNestElements).not.toHaveBeenCalled();
  });

  test('passes the spacing in canvas units and four rotations on Start', async () => {
    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    await act(async () => {
      fireEvent.click(getByText('Start'));
    });
    expect(mockConfig).toHaveBeenCalledWith({ rotations: 4, spacing: 20 });
    expect(mockNestElements).toHaveBeenCalledTimes(1);
    expect(getByText('Stop')).toBeInTheDocument();
    expect(mockDraggableModalProps).toHaveBeenLastCalledWith(expect.objectContaining({ mask: true }));
  });

  test('passes a single orientation when rotation is off, and allows zero spacing', async () => {
    const { getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByLabelText('Allow rotation'));
    fireEvent.change(getByLabelText('Spacing'), { target: { value: '0' } });
    await act(async () => {
      fireEvent.click(getByText('Start'));
    });
    expect(mockConfig).toHaveBeenCalledWith({ rotations: 1, spacing: 0 });
  });

  test('disables Start for an invalid spacing', () => {
    const { getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.change(getByLabelText('Spacing'), { target: { value: '-1' } });
    expect(getByText('Enter a spacing of 0 or greater.')).toBeInTheDocument();
    expect(getByText('Start').closest('button')).toBeDisabled();
    expect(getByText('Done').closest('button')).not.toBeDisabled();
  });

  test('locks the settings while running and applying the layout unlocks them', async () => {
    const onClose = jest.fn();
    const { getByLabelText, getByText } = render(<SvgNestButtons onClose={onClose} />);

    await act(async () => {
      fireEvent.click(getByText('Start'));
    });
    expect(getByLabelText('Spacing')).toBeDisabled();
    expect(getByLabelText('Allow rotation')).toBeDisabled();

    respond();
    fireEvent.click(getByText('Apply layout'));
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(getByLabelText('Spacing')).not.toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(getByText('Done'));
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('Escape stops a run, and closes when idle', async () => {
    const onClose = jest.fn();
    const { getByTestId, getByText } = render(<SvgNestButtons onClose={onClose} />);

    await act(async () => {
      fireEvent.click(getByText('Start'));
    });
    respond();
    fireEvent.click(getByTestId('escape'));
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(getByText('Start')).toBeInTheDocument();

    fireEvent.click(getByTestId('escape'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('keeps a split layout out of the drawing and undo stack, then allows a successful retry', () => {
    const onClose = jest.fn();
    const [a] = mockGetSelectedElements();
    const b = a.cloneNode();

    b.id = 'svg_93';
    document.body.appendChild(b);
    mockGetSelectedElements.mockReturnValue([a, b]);

    const { getByText, queryByText } = render(<SvgNestButtons onClose={onClose} />);

    fireEvent.click(getByText('Start'));
    respond({ paths: [], placements: [[first], [second]] });
    expect(getByText('This sheet 1 / 2')).toBeInTheDocument();
    expect(getByText('Other sheets 1')).toBeInTheDocument();
    expect(getByText('Too large 0')).toBeInTheDocument();
    b.scrollIntoView = jest.fn();
    b.animate = jest.fn();
    fireEvent.click(getByText('#93'));
    expect(b.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(b.animate).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText('Done'));
    expect(onClose).not.toHaveBeenCalled();
    expect(mockMoveElements).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockMultiSelect).toHaveBeenCalledWith([a, b]);

    fireEvent.click(getByText('Start'));
    expect(queryByText('Other sheets 1')).not.toBeInTheDocument();
    respond({ paths: [], placements: [[first, second]] });
    fireEvent.click(getByText('Apply layout'));
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(a).toHaveAttribute('y', '20');
    expect(b).toHaveAttribute('y', '50');

    const [command] = mockAddCommandToHistory.mock.calls[0];

    command.unapply();
    expect(a).not.toHaveAttribute('y');
    expect(b).not.toHaveAttribute('y');
    command.apply();
    expect(a).toHaveAttribute('y', '20');
    expect(b).toHaveAttribute('y', '50');
  });

  test('no result, late callbacks, malformed results and unmount never write', () => {
    const { getByText, unmount } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));

    const late = mockNestElements.mock.calls[0][3];

    fireEvent.click(getByText('Stop'));
    expect(getByText('No layout yet. Try again.')).toBeInTheDocument();
    fireEvent.click(getByText('Start'));
    expect(late(valid)).toBe(false);
    respond({ paths: [], placements: [[first, first]] });
    fireEvent.click(getByText('Stop'));
    expect(getByText('Could not verify the layout. Drawing unchanged.')).toBeInTheDocument();
    fireEvent.click(getByText('Start'));
    respond();
    unmount();
    expect(mockStop).toHaveBeenCalledTimes(3);
    expect(mockMoveElements).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('a bitmap display filter can refresh during search, but a changed image frame invalidates placement', async () => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<svg id="svgcontent"><image id="photo" width="10" height="10"/></svg>',
    );

    const image = document.getElementById('photo')!;

    mockGetSelectedElements.mockReturnValue([image]);

    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));
    image.setAttribute('filter', 'url(#filterBlack)');
    await act(async () => {});
    respond();
    image.setAttribute('width', '40');
    fireEvent.click(getByText('Apply layout'));
    expect(mockMoveElements).not.toHaveBeenCalled();

    fireEvent.click(getByText('Start'));
    respond();
    image.removeAttribute('filter');
    fireEvent.click(getByText('Apply layout'));
    expect(mockMoveElements).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('invalidates a verified proposal after an edit or canvas change', () => {
    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);
    const [element] = mockGetSelectedElements();

    fireEvent.click(getByText('Start'));
    respond();
    element.setAttribute('x', '512');
    fireEvent.click(getByText('Apply layout'));
    expect(element).toHaveAttribute('x', '512');

    fireEvent.click(getByText('Start'));
    respond();
    useCanvasesStore.setState({ activeCanvasId: 'back' });
    fireEvent.click(getByText('Apply layout'));
    useCanvasesStore.setState({ activeCanvasId: 'c0' });
    fireEvent.click(getByText('Start'));
    respond();
    mockRevision.mockReturnValueOnce(1);
    fireEvent.click(getByText('Apply layout'));
    expect(mockMoveElements).not.toHaveBeenCalled();
    expect(mockMultiSelect).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('a cross-layer group contributes one unit and an unplaced path prevents all moves', () => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<svg id="svgcontent"><g class="layer"><rect id="a" data-group-ids="g"/><rect id="c"/></g><g class="layer"><rect id="b" data-group-ids="g"/></g></svg>',
    );

    const source = document.getElementById('svgcontent')!;
    const before = source.innerHTML;

    mockGetSelectedElements.mockReturnValue(['a', 'b', 'c'].map((id) => document.getElementById(id)));

    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));
    expect(mockNestElements.mock.calls[0][1]).toHaveLength(2);
    act(() => {
      mockNestElements.mock.calls[0][3]({ paths: [{ id: 1 }], placements: [[first]] });
    });
    fireEvent.click(getByText('Stop'));
    expect(getByText('No position found 1')).toBeInTheDocument();
    expect(source.innerHTML).toBe(before);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test.each(['M10 20', 'M10 20Z', 'M10 20L10 20'])('rejects a point-only path %s before search', (d) => {
    document.body.insertAdjacentHTML('beforeend', '<svg id="svgcontent"><path d="' + d + '"/></svg>');
    mockGetSelectedElements.mockReturnValue([document.querySelector('#svgcontent path')]);

    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));
    expect(getByText('Smart Nest could not start. Try again.')).toBeInTheDocument();
    expect(mockNestElements).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('uses the same 1 mm footprint in the fallback solver and the preview', () => {
    document.body.insertAdjacentHTML('beforeend', '<svg id="svgcontent"><path d="M10 20h40"/></svg>');
    mockGetSelectedElements.mockReturnValue([document.querySelector('#svgcontent path')]);

    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));
    expect(mockNestElements.mock.calls[0][1][0]).toHaveLength(4);
    respond();
    expect(document.querySelector('polygon')).toHaveAttribute('points', '25,35 75,35 75,45 25,45');
    expect(document.querySelector('#svgcontent path')).toHaveAttribute('d', 'M10 20h40');
  });

  test('rejects an apparently fitting local path wider than the sheet after scaling', () => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<svg id="svgcontent"><path d="m0 0h1000v1000H0z" transform="matrix(5 0 0 1 0 0)"/></svg>',
    );

    const path = document.querySelector('#svgcontent path')!;

    mockGetSelectedElements.mockReturnValue([path]);
    jest
      .spyOn(curveModel, 'matrixToCanvas')
      .mockImplementation((elem) => (elem === path ? new DOMMatrix([5, 0, 0, 1, 0, 0]) : new DOMMatrix()));

    const before = path.outerHTML;
    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));
    expect(mockNestElements.mock.calls[0][1][0][2]).toEqual({ x: 5000, y: 1000 });
    respond();
    fireEvent.click(getByText('Stop'));
    expect(getByText('Could not verify the layout. Drawing unchanged.')).toBeInTheDocument();
    expect(path.outerHTML).toBe(before);
    expect(mockMoveElements).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('keeps a reflected concave path and its mixed absolute and relative segments through placement', () => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<svg id="svgcontent"><path d="M10 20h30v10H20l0 20H10z" transform="matrix(-2 0 0 1 100 0)"/></svg>',
    );

    const path = document.querySelector('#svgcontent path')!;

    mockGetSelectedElements.mockReturnValue([path]);
    jest
      .spyOn(curveModel, 'matrixToCanvas')
      .mockImplementation((elem) => (elem === path ? new DOMMatrix([-2, 0, 0, 1, 100, 0]) : new DOMMatrix()));
    mockMoveElements.mockImplementationOnce(([dx], [dy]) => {
      path.setAttribute('d', 'M' + (10 - dx / 2) + ' ' + (20 + dy) + 'h30v10H10l0 20H0z');
    });

    const before = path.outerHTML;
    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));
    respond();
    expect(document.querySelector('polygon')).toHaveAttribute('points', '100,40 40,40 40,50 80,50 80,70 100,70 100,40');
    fireEvent.click(getByText('Apply layout'));
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    mockAddCommandToHistory.mock.calls[0][0].unapply();
    expect(path.outerHTML).toBe(before);
  });

  test('transforms the fallback box once, including rotation and translation', () => {
    const [elem] = mockGetSelectedElements();

    jest
      .spyOn(curveModel, 'matrixToCanvas')
      .mockImplementation((node) => (node === elem ? new DOMMatrix([0, 2, -3, 0, 70, 20]) : new DOMMatrix()));

    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));
    respond();
    expect(document.querySelector('polygon')).toHaveAttribute('points', '90,40 90,60 60,60 60,40');
  });

  test('refuses a transformed parent before moving any member', () => {
    const [elem] = mockGetSelectedElements();

    jest
      .spyOn(curveModel, 'matrixToCanvas')
      .mockImplementation((node) =>
        node === elem.parentElement ? new DOMMatrix([2, 0, 0, 2, 0, 0]) : new DOMMatrix(),
      );

    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));
    expect(getByText('Smart Nest could not start. Try again.')).toBeInTheDocument();
    expect(mockNestElements).not.toHaveBeenCalled();
    expect(mockMoveElements).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test.each([null, 'matrix(1 0 0 1 0 0)'])('undo restores %s when SVGTransformList emits no record', (original) => {
    const [elem] = mockGetSelectedElements();

    if (original) elem.setAttribute('transform', original);

    const takeRecords = MutationObserver.prototype.takeRecords;

    jest.spyOn(MutationObserver.prototype, 'takeRecords').mockImplementation(function (this: MutationObserver) {
      return takeRecords.call(this).filter((record) => record.attributeName !== 'transform');
    });
    jest.spyOn(curveModel, 'matrixToCanvas').mockImplementation((node) => {
      // A quarter turn about the moved rectangle's center at (35, 25).
      if (node === elem && elem.getAttribute('transform') === 'rotate(90)') {
        return new DOMMatrix([0, 1, -1, 0, 60, -10]);
      }

      return new DOMMatrix();
    });

    const before = elem.outerHTML;
    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));
    respond({ paths: [], placements: [[{ ...first, rotation: 90, x: 40 }]] });
    fireEvent.click(getByText('Apply layout'));
    expect(elem).toHaveAttribute('transform', 'rotate(90)');
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);

    const [command] = mockAddCommandToHistory.mock.calls[0];

    command.unapply();
    expect(elem.outerHTML).toBe(before);
    command.apply();
    expect(elem).toHaveAttribute('transform', 'rotate(90)');
    expect(elem).toHaveAttribute('x', '30');
    expect(elem).toHaveAttribute('y', '20');
  });

  test('rolls back a silent transform mismatch before notifying the editor', () => {
    const [elem] = mockGetSelectedElements();
    const before = elem.outerHTML;

    mockMoveElements.mockImplementationOnce(() => {
      elem.setAttribute('x', '900');
      elem.setAttribute('y', '20');
    });

    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));
    respond();
    fireEvent.click(getByText('Apply layout'));
    expect(getByText('Could not verify the layout. Drawing unchanged.')).toBeInTheDocument();
    expect(elem.outerHTML).toBe(before);
    expect(mockChanged).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('restores all affected attributes if the second move fails', () => {
    const [a] = mockGetSelectedElements();
    const b = a.cloneNode();

    b.id = 'svg_93';
    document.body.appendChild(b);
    mockGetSelectedElements.mockReturnValue([a, b]);
    mockMoveElements
      .mockImplementationOnce(() => a.setAttribute('x', '20'))
      .mockImplementationOnce(() => {
        b.setAttribute('y', '50');
        throw new Error('move failed');
      });

    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByText('Start'));
    respond({ paths: [], placements: [[first, second]] });
    fireEvent.click(getByText('Apply layout'));
    expect(mockMoveElements).toHaveBeenCalledTimes(2);
    expect(a).not.toHaveAttribute('x');
    expect(b).not.toHaveAttribute('y');
    expect(mockChanged).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('shows the existing alert when there is nothing to arrange', async () => {
    mockGetSelectedElements.mockReturnValue([]);

    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    await act(async () => {
      fireEvent.click(getByText('Start'));
    });
    expect(mockPopUp).toHaveBeenCalledWith({ caption: 'Smart Nest', message: 'There is no element to arrange.' });
    expect(mockNestElements).not.toHaveBeenCalled();
    expect(getByText('Start')).toBeInTheDocument();
  });

  test('shows an inline error when Smart Nest cannot start', async () => {
    mockNestElements.mockImplementationOnce(() => {
      throw new Error('boom');
    });

    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    await act(async () => {
      fireEvent.click(getByText('Start'));
    });
    expect(getByText('Smart Nest could not start. Try again.')).toBeInTheDocument();
    expect(getByText('Start').closest('button')).not.toBeDisabled();
    expect(mockMultiSelect).toHaveBeenCalledTimes(1);
  });

  test('disables Start until the library has loaded', async () => {
    delete (window as any).SvgNest;

    const { getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    expect(getByText('Start').closest('button')).toBeDisabled();
    expect(getByText('Done').closest('button')).not.toBeDisabled();

    await act(async () => {
      (window as any).SvgNest = { config: mockConfig, nestElements: mockNestElements, stop: mockStop };
    });
    expect(getByText('Start').closest('button')).not.toBeDisabled();
  });

  test('shows an inline error when the library fails to load', async () => {
    delete (window as any).SvgNest;

    const { findByText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    expect(await findByText('Smart Nest could not start. Try again.')).toBeInTheDocument();
    expect(getByText('Start').closest('button')).not.toBeDisabled();
  });
});
