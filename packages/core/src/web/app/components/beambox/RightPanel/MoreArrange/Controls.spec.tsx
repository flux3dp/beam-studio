import React from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useDocumentStore } from '@core/app/stores/documentStore';

import { applyArrangement, measureUnits } from './apply';
import Controls from './Controls';
import MoreArrange from './index';

const mockMove = jest.fn();
const mockRegroup = jest.fn();
const mockSelection = jest.fn();

jest.mock('@core/app/svgedit/operations/move', () => ({ moveElements: (...args) => mockMove(...args) }));
jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: (release) => mockSelection(release),
  tempGroupSelectedElements: () => mockRegroup(),
}));
jest.mock('@core/app/svgedit/workarea', () => ({
  boundary: { maxX: 1200, maxY: 800, minX: 0, minY: 0 },
  zoomRatio: 2,
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: (name) => document.getElementById(name),
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBoxFromElements: (elems: Element[], opts) => {
    expect(opts.ignoreRotation).toBe(false);

    const starts = elems.map((el) => Number(el.getAttribute('x')));
    const x = Math.min(...starts);
    const end = Math.max(...elems.map((el, i) => starts[i] + Number(el.getAttribute('width'))));

    return { height: 200, width: end - x, x, y: 100 };
  },
}));

const byId = (id: string) => document.getElementById(id)!;
const mockClose = jest.fn();

const open = (isInch = false) => render(<Controls group={byId('selection')} isInch={isInch} onClose={mockClose} />);

const choose = async (text: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox'));

  const find = () =>
    Array.from(document.querySelectorAll('.ant-select-item-option')).find((row) => row.textContent?.includes(text));

  await waitFor(() => expect(find()).toBeTruthy());
  fireEvent.click(find()!);
};

describe('More arrangement options', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDocumentStore.setState({ 'auto-feeder': false, 'pass-through': false, rotary_mode: false });
    document.body.innerHTML = `<svg id="svgcontent">
      <g class="layer" id="top"></g><g class="layer" id="bottom"></g>
      <g data-tempgroup="true" id="selection">
        <rect id="c" data-original-layer="top" x="600" width="300" />
        <rect id="a" data-original-layer="top" x="100" width="100" />
        <rect id="b" data-original-layer="top" data-object-name="Logo" x="250" width="200" />
        <rect data-imageborder="true" />
      </g></svg><svg><g id="selectorParentGroup" /></svg>`;
    mockSelection.mockImplementation((release) => (release ? [byId('b'), byId('a'), byId('c')] : [byId('selection')]));
  });

  it('moves a cross-layer group as one middle unit in one command', () => {
    byId('b').setAttribute('data-group-ids', 'g1');
    byId('selection').insertAdjacentHTML(
      'beforeend',
      '<rect id="d" data-original-layer="bottom" data-group-ids="g1" x="350" width="100" />',
    );

    const group = byId('selection');
    const units = measureUnits(group);

    expect(applyArrangement(group, units, { axis: 'x', type: 'gap' })).toBeNull();
    expect(mockMove).toHaveBeenCalledTimes(1);
    expect(mockMove).toHaveBeenCalledWith([50, 50], [0, 0], [byId('b'), byId('d')]);
    expect(mockRegroup).toHaveBeenCalledTimes(1);
  });

  it('closes the panel after equalizing gaps in a single move', () => {
    open();
    fireEvent.click(screen.getByText('Equal horizontal gaps'));
    expect(mockMove).toHaveBeenCalledWith([50], [0], [byId('b')]);
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the named key fixed even when releasing the temporary group reverses the order', async () => {
    open();
    await choose('Logo');

    const outline = byId('selectorParentGroup').querySelector('rect');

    expect(outline).toHaveAttribute('x', '497');
    expect(outline).toHaveAttribute('pointer-events', 'none');
    fireEvent.click(screen.getByRole('button', { name: 'Left Align' }));
    expect(mockMove).toHaveBeenCalledWith([-350, 150], [0, 0], [byId('c'), byId('a')]);
  });

  it.each([
    [false, '5', 250, 450],
    [true, '0.5', 173, 373],
  ] as const)('moves the entire selection to the bottom right (isInch %s)', async (inch, input, x, y) => {
    open(inch);
    await choose('Canvas');
    fireEvent.click(screen.getByRole('radio', { name: 'Bottom Align · Right Align' }));

    const button = screen.getByRole('button', { name: 'Move selection' });
    const [mx, my] = screen.getAllByRole('textbox');

    fireEvent.change(mx, { target: { value: '-1' } });
    expect(button).toBeDisabled();
    fireEvent.change(mx, { target: { value: input } });
    fireEvent.change(my, { target: { value: input } });
    fireEvent.click(button);
    expect(mockMove).toHaveBeenCalledWith([x, x, x], [y, y, y], [byId('c'), byId('a'), byId('b')]);
  });

  it('explains a deficit and never releases the selection on blocked operations', () => {
    byId('c').setAttribute('x', '360');
    open();
    fireEvent.click(screen.getByText('Equal horizontal gaps'));
    expect(screen.getByRole('alert')).toHaveTextContent('4 mm');
    expect(mockSelection).not.toHaveBeenCalledWith(true);
    expect(mockMove).not.toHaveBeenCalled();
    expect(mockClose).not.toHaveBeenCalled();
  });

  it('does not submit unchanged geometry or a selection made invalid after opening', () => {
    byId('b').setAttribute('x', '300');
    open();
    fireEvent.click(screen.getByText('Equal horizontal gaps'));
    byId('b').setAttribute('x', '250');
    byId('top').setAttribute('data-lock', 'true');
    fireEvent.click(screen.getByText('Equal horizontal gaps'));
    expect(screen.getByRole('alert')).toHaveTextContent('unlocked');
    expect(mockMove).not.toHaveBeenCalled();
    expect(mockRegroup).not.toHaveBeenCalled();
  });

  it('forgets the fixed object when a member leaves the temporary selection', async () => {
    render(<MoreArrange group={byId('selection')} />);

    const button = screen.getByRole('button', { name: 'More arrangement options' });

    fireEvent.click(button);
    await screen.findByRole('combobox');
    await choose('Logo');
    expect(byId('selectorParentGroup').querySelector('rect')).not.toBeNull();
    byId('b').remove();
    await waitFor(() => expect(button).toHaveAttribute('aria-expanded', 'false'));
    expect(byId('selectorParentGroup').querySelector('rect')).toBeNull();
    expect(mockMove).not.toHaveBeenCalled();
  });

  it('cannot arrange a different selection from a stale panel', () => {
    open();
    mockSelection.mockReturnValue([byId('c')]);
    fireEvent.click(screen.getByText('Equal horizontal gaps'));
    expect(mockSelection).not.toHaveBeenCalledWith(true);
    expect(mockMove).not.toHaveBeenCalled();
  });
});
