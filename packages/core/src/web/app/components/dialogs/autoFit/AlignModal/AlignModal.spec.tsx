import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';
import type { AutoFitContour } from '@core/interfaces/IAutoFit';

import AlignModal from './AlignModal';

jest.mock('@core/app/actions/beambox/constant', () => ({ dpmm: 10 }));
jest.mock('@core/app/components/common/ZoomBlock', () => () => null);
jest.mock('@core/app/svgedit/transform/rotation', () => ({ getRotationAngle: () => 0, setRotationAngle: jest.fn() }));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => ({ height: 10, width: 20, x: 3, y: 4 }) }));
jest.mock('@core/helpers/image/svgStringToCanvas', () => jest.fn());
jest.mock('@core/helpers/image/webFontFaceCss', () => ({ buildWebFontFaceCss: async () => '' }));
jest.mock('@core/helpers/hooks/konva/useKonvaCanvas', () => () => ({}));
jest.mock('../AutoFitPanel/OpacitySlider', () => () => null);
jest.mock('./Controls', () => () => <div data-testid="controls" />);
jest.mock(
  'use-image',
  () => (url: string) =>
    url === 'broken' ? [undefined, 'failed'] : url ? [new Image(), 'loaded'] : [undefined, 'loading'],
);
jest.mock('react-konva', () => ({
  Image: ({ image }: { image: HTMLCanvasElement }) => <span data-testid="art">{image.id}</span>,
  Layer: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  Path: () => null,
  Stage: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  Transformer: () => null,
}));

const contour: AutoFitContour = {
  angle: 0,
  bbox: [0, 0, 20, 10],
  center: [10, 5],
  contour: [
    [0, 0],
    [20, 0],
    [20, 10],
  ],
};
const originalObserver = globalThis.ResizeObserver;
const canvas = (id: string) => Object.assign(document.createElement('canvas'), { id });

beforeEach(() => {
  globalThis.ResizeObserver = jest.fn().mockImplementation(() => ({ disconnect: jest.fn(), observe: jest.fn() }));
  document.body.innerHTML = `<svg id="svgcanvas">
    <svg id="svg_defs"><defs><symbol id="8:leaf"><path id="vine" d="M1 2L3 4"/></symbol></defs></svg>
    <svg id="svgcontent">
      <g class="layer"><title>Front</title><g id="parent" transform="translate(10)">
        <use id="123.a" href="#8:leaf"/><rect id="sibling"/>
      </g><rect id="first"/><rect id="second"/></g>
      <g class="layer" data-canvas-id="back"><path id="other"/></g>
    </svg></svg>`;
  jest.mocked(svgStringToCanvas).mockReset().mockResolvedValue(canvas('preview'));
});

afterEach(() => {
  document.body.innerHTML = '';
  globalThis.ResizeObserver = originalObserver;
});

const propsFor = (id: string) => ({
  contour,
  element: document.querySelector<SVGSVGElement>('#svgcontent')!.getElementById(id) as SVGElement,
  imageUrl: 'camera',
  onApply: jest.fn(),
  onClose: jest.fn(),
});

it('prevents applying while the artwork is loading, and ignores a result from the previous selection', async () => {
  let resolve!: (canvas: HTMLCanvasElement) => void;

  jest.mocked(svgStringToCanvas).mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    }),
  );

  const props = propsFor('first');
  const { getByText, queryByText, rerender } = render(<AlignModal {...props} />);

  await act(async () => {});

  const apply = getByText('Apply').closest('button')!;

  expect(apply).toBeDisabled();
  fireEvent.click(apply);
  expect(props.onApply).not.toHaveBeenCalled();

  const next = propsFor('second');

  rerender(<AlignModal {...next} />);
  await act(async () => {});
  expect(getByText('preview')).toBeInTheDocument();
  expect(apply).toBeEnabled();
  await act(async () => {
    resolve(canvas('previous'));
  });
  expect(queryByText('previous')).toBeNull();
  fireEvent.click(apply);
  expect(next.onApply).toHaveBeenCalledTimes(1);
  expect(next.onClose).toHaveBeenCalledTimes(1);
});

it('retains the selected branch and shared symbol, interpreting numeric and punctuated IDs literally', async () => {
  const before = document.querySelector('#svgcontent')!.outerHTML;
  const { getByText } = render(<AlignModal {...propsFor('123.a')} />);

  await act(async () => {});
  expect(getByText('Apply').closest('button')).toBeEnabled();
  expect(svgStringToCanvas).toHaveBeenCalledWith(expect.any(String), 22, 12);

  const xml = jest.mocked(svgStringToCanvas).mock.calls[0][0];
  const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');

  expect(doc.querySelector('parsererror')).toBeNull();
  expect(doc.documentElement.getAttribute('viewBox')).toEqual('2 3 22 12');
  expect(doc.getElementById('123.a')?.parentElement?.id).toBe('parent');
  expect(doc.getElementById('vine')).toBeTruthy();
  expect(doc.querySelector('#other,#sibling,#first,#second')).toBeNull();
  expect(document.querySelector('#svgcontent')!.outerHTML).toBe(before);
});

it.each(['artwork', 'camera'])('keeps Back available after a failed %s rendering', async (source) => {
  const props = propsFor('first');

  if (source === 'artwork') jest.mocked(svgStringToCanvas).mockRejectedValueOnce(new Error('expired'));
  else props.imageUrl = 'broken';

  const { getByRole, getByText } = render(<AlignModal {...props} />);

  await act(async () => {});
  expect(getByText('Apply').closest('button')).toBeDisabled();
  expect(getByRole('alert')).toHaveTextContent("Couldn't read the selected image.");
  fireEvent.click(getByText('Back'));
  expect(props.onApply).not.toHaveBeenCalled();
  expect(props.onClose).toHaveBeenCalledTimes(1);
});

it('does not apply to a replacement project reusing the same ID', async () => {
  const props = propsFor('first');
  const { getByRole, getByText } = render(<AlignModal {...props} />);

  await act(async () => {});

  const button = getByText('Apply').closest('button')!;

  expect(button).toBeEnabled();
  props.element.replaceWith(props.element.cloneNode(true));
  fireEvent.click(button);
  expect(props.onApply).not.toHaveBeenCalled();
  expect(getByRole('alert')).toBeInTheDocument();
  expect(button).toBeDisabled();
});

it('waits for one Apply before closing, even if the button is pressed twice', async () => {
  const pending = Promise.withResolvers<void>();
  const props = propsFor('first');

  props.onApply.mockReturnValue(pending.promise);

  const { getByText } = render(<AlignModal {...props} />);

  await act(async () => {});

  const button = getByText('Apply').closest('button')!;

  fireEvent.click(button);
  fireEvent.click(button);
  expect(props.onApply).toHaveBeenCalledTimes(1);
  expect(props.onClose).not.toHaveBeenCalled();
  expect(button).toBeDisabled();
  expect(getByText('Back').closest('button')).toBeDisabled();
  await act(async () => pending.resolve());
  expect(props.onClose).toHaveBeenCalledTimes(1);
});

it('reports an interrupted Apply and allows a second attempt after rollback', async () => {
  const props = propsFor('first');

  props.onApply.mockImplementationOnce(() => {
    throw new Error('paste');
  });

  const { getByRole, getByText } = render(<AlignModal {...props} />);

  await act(async () => {});
  fireEvent.click(getByText('Apply'));
  expect(getByRole('alert')).toBeInTheDocument();
  expect(props.onClose).not.toHaveBeenCalled();
  fireEvent.click(getByText('Apply'));
  expect(props.onApply).toHaveBeenCalledTimes(2);
  expect(props.onClose).toHaveBeenCalledTimes(1);
});
