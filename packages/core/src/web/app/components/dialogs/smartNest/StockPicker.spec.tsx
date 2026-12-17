import React, { useState } from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import workareaManager from '@core/app/svgedit/workarea';

import { candidates, selectionMembers } from './candidates';
import { customStock, stockOptions } from './stock';
import { type Material, StockPicker } from './StockPicker';

const mockSelection = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({ getSelectedElements: () => mockSelection() }));
jest.mock('@core/app/svgedit/workarea', () => ({
  boundary: { maxX: 3010, maxY: 2000, minX: 10, minY: -100 },
  zoomRatio: 1,
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () => Array.from(document.querySelectorAll('g.layer'), (layer) => ({ getGroup: () => layer })),
  getLayerElementByName: (name: string) => document.getElementById(name),
}));
jest.mock('@core/app/components/beambox/ObjectThumbnail', () => ({ element }: { element: SVGElement }) => (
  <span data-testid={'thumbnail-' + element.id} />
));
jest.mock('./session', () => ({ nestPartSizes: () => [] }));

function Panel({ inch = false }: { inch?: boolean }) {
  const [value, onChange] = useState<Material>();
  const [unavailable, onUnavailable] = useState(false);

  return (
    <>
      <StockPicker
        busy={false}
        inch={inch}
        onChange={onChange}
        onScanning={jest.fn()}
        onUnavailable={onUnavailable}
        report={null}
        rotate
        scanning={false}
        spacing={20}
        value={value}
      />
      <button disabled={unavailable} type="button">
        Start
      </button>
    </>
  );
}

const find = (id: string) => document.querySelector<SVGElement>('#' + id)!;
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const preview = () => document.querySelector('#selectorParentGroup #nest-placement-overlay path');
const start = () => screen.getByRole('button', { name: 'Start' });

beforeEach(() => {
  document.body.innerHTML = `<svg>
    <svg id="svgcontent">
      <g class="layer" id="Ref" data-ref="1" data-lock="true"><title>Ref</title><rect id="guide" x="40" y="20" width="300" height="300" /></g>
      <g class="layer" id="Ink"><title>Ink</title>
        <path id="sheet" data-object-name="Remnant" d="M20 30h500v300h-200v200h-300z M100 100h50v50h-50z" />
        <path id="open" d="M20 30h500" />
        <path id="mixed" d="M20 30h100v100z M20 200h200" />
        <rect id="part" x="30" y="40" width="100" height="10" />
        <rect id="hidden" width="80" height="80" visibility="hidden"/>
      </g>
      <g class="layer" id="Locked" data-lock="true"><rect id="lock" width="80" height="80"/></g>
      <g class="layer" id="Invisible" display="none"><rect id="off" width="80" height="80"/></g>
    </svg>
    <g id="selectorParentGroup" />
  </svg>`;
  mockSelection.mockReturnValue([]);
});

test.each([
  [false, '200', '120', 'M10,-100L2010,-100L2010,1100L10,1100Z'],
  [true, '8', '4,5', 'M10,-100L2042,-100L2042,1043L10,1043Z'],
] as const)('previews a custom sheet from the usable origin (inch %s)', (inch, width, height, d) => {
  const before = find('svgcontent').outerHTML;
  const { unmount } = render(<Panel inch={inch} />);

  change('Stock shape', 'custom');
  change('Width', width);
  change('Height', height);
  expect(preview()).toHaveAttribute('d', d);
  expect(start()).toBeEnabled();
  expect(find('svgcontent').outerHTML).toBe(before);
  unmount();
  expect(preview()).toBeNull();
});

test('switching units keeps the same physical size and preview', () => {
  const { rerender } = render(<Panel />);

  change('Stock shape', 'custom');
  rerender(<Panel inch />);
  expect(screen.getByLabelText('Width')).toHaveAttribute('aria-invalid', 'false');
  expect(screen.getByLabelText('Height')).toHaveAttribute('aria-invalid', 'false');
  rerender(<Panel />);
  change('Width', '203.2');
  change('Height', '114.3');

  const path = preview()!.getAttribute('d');

  rerender(<Panel inch />);
  expect(screen.getByLabelText('Width')).toHaveValue('8');
  expect(screen.getByLabelText('Height')).toHaveValue('4.5');
  expect(preview()).toHaveAttribute('d', path);
  change('Height', '6');
  expect(preview()).toHaveAttribute('d', 'M10,-100L2042,-100L2042,1424L10,1424Z');
});

test('never leaves a valid sheet or falls back to the work area after an invalid edit', () => {
  render(<Panel />);
  change('Stock shape', 'custom');
  expect(preview()).not.toBeNull();

  for (const text of ['', '0', '-4', 'Infinity', 'NaN', '20mm', '300.01']) {
    change('Width', text);
    expect(screen.getByLabelText('Width')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('300 × 210 mm');
    expect(start()).toBeDisabled();
    expect(preview()).toBeNull();
  }

  change('Width', '20');
  change('Height', '211');
  expect(start()).toBeDisabled();
  change('Height', '210');
  expect(start()).toBeEnabled();
  change('Stock shape', '');
  expect(preview()).toBeNull();
});

test('unavailable dimensions and work area changes invalidate a custom source', () => {
  expect(customStock(Infinity, 400)).toBeUndefined();
  expect(customStock(500, Number.NaN)).toBeUndefined();

  const source = customStock(1000, 1000)!;

  expect(source.isCurrent()).toBe(true);
  workareaManager.boundary.minY = 0;
  expect(source.isCurrent()).toBe(false);
  workareaManager.boundary.minY = -100;
});

test('shows real outline choices and holes, excluding open paths and hidden or locked artwork', async () => {
  render(<Panel />);
  change('Stock shape', 'shape');
  expect(start()).toBeDisabled();
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Closed path' }));
  expect(await screen.findByTestId('thumbnail-sheet')).toBeInTheDocument();
  expect(screen.getByTestId('thumbnail-part')).toBeInTheDocument();
  expect(screen.queryByTestId(/thumbnail-(open|mixed|hidden|lock|off)/)).toBeNull();
  fireEvent.click(screen.getByText('Remnant · Ink'));
  expect(start()).toBeEnabled();
  expect(preview()?.getAttribute('d')?.match(/M/g)).toHaveLength(2);

  await act(async () => {
    const original = find('sheet');

    original.replaceWith(original.cloneNode(true));
  });
  expect(start()).toBeDisabled();
  expect(preview()).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent(/Choose one closed outline/);
});

test('uses a sole selected sheet as the boundary and arranges only eligible artwork', () => {
  const sheet = find('sheet');

  mockSelection.mockReturnValue([sheet]);
  render(<Panel />);
  change('Stock shape', 'shape');
  expect(start()).toBeEnabled();
  expect(preview()).toHaveAttribute('fill-rule', 'evenodd');

  const movable = ['open', 'mixed', 'part'].map(find);

  expect(candidates([sheet], sheet)).toEqual(movable);
  expect(candidates([], sheet)).toEqual(movable);
  expect(candidates([sheet, find('guide'), find('part')], sheet)).toEqual([find('part')]);
  expect(candidates([])).toEqual([sheet, ...movable]);
});

test('offers temporary selection members on their original layers without dismantling the selection', () => {
  const sheet = find('sheet');
  const part = find('part');
  const guide = find('guide');
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  group.setAttribute('data-tempgroup', 'true');
  find('svgcontent').append(group);
  for (const element of [sheet, part, guide]) {
    element.setAttribute('data-original-layer', element.parentElement!.id);
    group.append(element);
  }

  const before = find('svgcontent').outerHTML;

  expect(stockOptions()).toEqual([sheet, part, guide]);
  expect(candidates(selectionMembers([group]), sheet)).toEqual([part]);
  expect(find('svgcontent').outerHTML).toBe(before);
});

test('reference layers marked with the boolean spelling stay fixed and offer locked stock', () => {
  find('Ref').setAttribute('data-ref', 'true');

  const { unmount } = render(<Panel />);

  change('Stock shape', 'guide');
  expect(preview()).toHaveAttribute('d', 'M40,20L340,20L340,320L40,320Z');

  unmount();
  find('Ref').removeAttribute('data-lock');
  expect(candidates([])).not.toContain(find('guide'));
  expect(candidates([find('guide'), find('part')])).toEqual([find('part')]);
});

test('a clip on the reference layer prevents nesting on the hidden portion of a sheet', async () => {
  find('svgcontent').insertAdjacentHTML(
    'afterbegin',
    '<defs><clipPath id="partial"><rect width="120" height="120"/></clipPath></defs>',
  );
  render(<Panel />);
  change('Stock shape', 'guide');
  expect(start()).toBeEnabled();
  await act(async () => {
    find('Ref').setAttribute('clip-path', 'url(#partial)');
  });
  expect(start()).toBeDisabled();
  expect(preview()).toBeNull();
  await act(async () => {
    find('Ref').setAttribute('clip-path', 'url(#scene_mask)');
  });
  expect(start()).toBeEnabled();
});
