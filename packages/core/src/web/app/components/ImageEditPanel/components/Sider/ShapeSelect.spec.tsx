import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { useImageEditPanelStore } from '../../store';

import ShapeSelect from './ShapeSelect';

jest.mock('@core/app/components/ObjectList/scope', () => ({ getScopedLayers: () => [] }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getCurrentLayerName: () => 'Artwork' }));
jest.mock('@core/app/components/beambox/ObjectThumbnail', () => ({ element }: { element: SVGElement }) => (
  <span data-testid={'thumbnail-' + element.id} />
));
jest.mock('@core/app/components/ObjectList/projection', () => ({
  buildProjection: () => ({
    layers: Array.from(document.querySelectorAll('g.layer'), (layer) => ({
      displayName: layer.id,
      isHidden: layer.hasAttribute('display'),
      isLocked: layer.hasAttribute('data-lock'),
      objects: Array.from(layer.children, (element) => ({ element, key: element.id, label: element.id })),
    })),
  }),
}));

beforeAll(() => {
  Object.assign(DOMMatrix.prototype, {
    inverse() {
      return this;
    },
    multiply() {
      return this;
    },
  });
});

beforeEach(() => {
  useImageEditPanelStore.getState().resetState();
  document.body.innerHTML = `<svg id="svgcontent">
    <g class="layer" id="Artwork">
      <image id="photo" href="blob:photo" width="90" height="50"/>
      <rect id="Badge" width="50" height="32" rx="3"/>
      <path id="Line" d="M0 0h50"/>
    </g>
    <g class="layer" id="Guides" data-lock="true"><circle id="Locked" r="9"/></g>
    <g class="layer" id="Hidden" display="none"><circle id="Invisible" r="9"/></g>
  </svg>`;
});

test('lists only editable closed artwork with thumbnails, and image bounds removes the mask', async () => {
  const { getByRole } = render(<ShapeSelect image={document.querySelector('image')!} />);
  const select = getByRole('combobox', { name: 'Shape' });

  fireEvent.mouseDown(select);
  expect(await screen.findByTestId('thumbnail-Badge')).toBeInTheDocument();
  expect(screen.queryByText(/Line|Locked|Invisible/)).toBeNull();
  fireEvent.click(screen.getByText('Badge · Artwork'));
  expect(useImageEditPanelStore.getState().shapeMask?.shape).toBe(document.querySelector('#Badge'));
  fireEvent.mouseDown(select);
  fireEvent.click(await screen.findByText('Image bounds'));
  expect(useImageEditPanelStore.getState().shapeMask).toBeNull();
  expect(useImageEditPanelStore.getState().history.index).toBe(2);
});

test('disables the shape picker when only open, locked or hidden shapes are present', () => {
  document.querySelector('#Badge')!.remove();
  render(<ShapeSelect image={document.querySelector('image')!} />);
  expect(screen.getByRole('combobox', { name: 'Shape' })).toBeDisabled();
});
