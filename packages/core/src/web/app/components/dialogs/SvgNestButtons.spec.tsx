import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { setStorage } from '@core/app/stores/storageStore';

const mockGetSelectedElements = jest.fn();
const mockClearSelection = jest.fn();
const mockMultiSelect = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: (...args: any[]) => mockClearSelection(...args),
  getSelectedElements: (...args: any[]) => mockGetSelectedElements(...args),
  multiSelect: (...args: any[]) => mockMultiSelect(...args),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    subCommands: any[] = [];

    addSubCommand(cmd: any) {
      this.subCommands.push(cmd);
    }

    isEmpty() {
      return this.subCommands.length === 0;
    }
  },
  ChangeElementCommand: class {},
}));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getAllLayers: () => [] }));
// a cross-layer group is nested as one unit; these elements are in none
jest.mock('@core/app/svgedit/group/groupUnits', () => ({
  wrapGroupsAsUnits: (elems: Element[]) => ({ elems, unwrap: () => {} }),
}));

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBox: () => ({ height: 10, width: 10, x: 0, y: 0 }),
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

jest.mock('@core/helpers/clipper/getClipperLib', () => () => ({ dPathToPointPathsAndScale: () => [] }));

jest.mock('@core/helpers/is-web', () => () => false);

jest.mock('@core/helpers/requirejs-helper', () => jest.fn());

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) => cb({ Edit: { utilities: { getPathDFromElement: () => '', getRotationAngle: () => 0 } } }),
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));

const mockNestElements = jest.fn();
const mockStop = jest.fn();
const mockConfig = jest.fn();

import SvgNestButtons from './SvgNestButtons';

describe('SvgNestButtons', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (window as any).SvgNest = { config: mockConfig, nestElements: mockNestElements, stop: mockStop };
    setStorage('default-units', 'mm');

    // in the document, as a selected element is: Stop skips detached ones (a cross-layer group's wrapper)
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    document.body.appendChild(rect);
    mockGetSelectedElements.mockReturnValue([rect]);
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

    fireEvent.click(getByText('Done'));
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockMultiSelect).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('opens a setup panel with 2 mm spacing and rotation allowed, without arranging', () => {
    const { container, getByLabelText } = render(<SvgNestButtons onClose={jest.fn()} />);

    expect(mockDraggableModalProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ mask: false, title: 'Smart Nest', wrapClassName: 'pass-through', yRef: 'bottom' }),
    );
    expect((container.querySelector('[data-testid="spacing"]') as HTMLInputElement).value).toBe('2');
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
    const { container, getByLabelText, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.click(getByLabelText('Allow rotation'));
    fireEvent.change(container.querySelector('[data-testid="spacing"]'), { target: { value: '0' } });
    await act(async () => {
      fireEvent.click(getByText('Start'));
    });
    expect(mockConfig).toHaveBeenCalledWith({ rotations: 1, spacing: 0 });
  });

  test('disables Start for an invalid spacing', () => {
    const { container, getByText } = render(<SvgNestButtons onClose={jest.fn()} />);

    fireEvent.change(container.querySelector('[data-testid="spacing"]'), { target: { value: '-1' } });
    expect(getByText('Enter a spacing of 0 or greater.')).toBeInTheDocument();
    expect(getByText('Start').closest('button')).toBeDisabled();
    expect(getByText('Done').closest('button')).not.toBeDisabled();
  });

  test('locks the settings while running and Stop unlocks them', async () => {
    const onClose = jest.fn();
    const { container, getByLabelText, getByText } = render(<SvgNestButtons onClose={onClose} />);

    await act(async () => {
      fireEvent.click(getByText('Start'));
    });
    expect(container.querySelector('[data-testid="spacing"]')).toBeDisabled();
    expect(getByLabelText('Allow rotation')).toBeDisabled();

    fireEvent.click(getByText('Stop'));
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="spacing"]')).not.toBeDisabled();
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
    fireEvent.click(getByTestId('escape'));
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(getByText('Start')).toBeInTheDocument();

    fireEvent.click(getByTestId('escape'));
    expect(onClose).toHaveBeenCalledTimes(1);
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
