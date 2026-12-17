import React from 'react';

import { act, render } from '@testing-library/react';

import NS from '@core/app/constants/namespaces';

import type { Picture } from './render';

const mockRender = jest.fn();

jest.mock('./render', () => ({ renderThumbnail: (element: SVGElement) => mockRender(element) }));

import { watchThumbnail } from './cache';
import ObjectThumbnail from './index';

const picture = (src: string): Picture => ({ monochrome: false, src });
const flushFrame = async () => act(async () => jest.advanceTimersByTimeAsync(20));

describe('ObjectThumbnail', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockRender.mockResolvedValue(picture('current'));
  });

  afterEach(() => {
    jest.useRealTimers();
    document.body.replaceChildren();
  });

  test('one decode serves the field and option, reopens from cache and refreshes only the edited path', async () => {
    const path = document.createElementNS(NS.SVG, 'path');
    const unrelated = document.createElementNS(NS.SVG, 'rect');
    const list = (
      <>
        <ObjectThumbnail element={path} size={24} />
        <ObjectThumbnail element={path} />
        <ObjectThumbnail element={unrelated} />
      </>
    );
    const view = render(list);

    await flushFrame();
    expect(mockRender).toHaveBeenCalledTimes(2);
    expect(view.container.querySelectorAll('[aria-hidden="true"] img[src="current"]')).toHaveLength(3);

    view.unmount();

    const next = render(list);

    await flushFrame();
    expect(mockRender).toHaveBeenCalledTimes(2);

    mockRender.mockResolvedValue(picture('updated'));
    path.setAttribute('d', 'M0 0L9 5');
    path.setAttribute('transform', 'rotate(30)');
    await flushFrame();
    expect(mockRender).toHaveBeenCalledTimes(3);
    expect(next.container.querySelectorAll('img[src="updated"]')).toHaveLength(2);
    expect(next.container.querySelector('img[src="current"]')).toBeInTheDocument();
  });

  test('a replacement with the same SVG id cannot inherit the old picture', async () => {
    const element = document.createElementNS(NS.SVG, 'path');

    element.id = 'guide';

    const view = render(<ObjectThumbnail element={element} fallback="fallback" />);

    await flushFrame();
    expect(view.container.querySelector('img')).toBeInTheDocument();
    view.rerender(<ObjectThumbnail element={element.cloneNode() as SVGElement} fallback="fallback" />);
    expect(view.container).toHaveTextContent('fallback');
    await flushFrame();
    expect(mockRender).toHaveBeenCalledTimes(2);
  });

  test('hovering and renaming a path reuse its picture between the list and the dropdown', async () => {
    const path = document.createElementNS(NS.SVG, 'path');
    const list = render(<ObjectThumbnail element={path} />);

    await flushFrame();
    list.unmount();
    path.setAttribute('stroke-width', '6');
    path.removeAttribute('stroke-width');
    path.setAttribute('data-object-name', 'Upper edge');
    await flushFrame();
    render(<ObjectThumbnail element={path} />);
    await flushFrame();
    expect(mockRender).toHaveBeenCalledTimes(1);
  });

  test('updates a referenced photograph changed while the row was scrolled away', async () => {
    document.body.innerHTML =
      '<svg><defs><symbol id="asset"><image/></symbol></defs><use href="#asset" data-bitmap="1"/></svg>';

    const element = document.querySelector('use')!;
    const stop = watchThumbnail(element, jest.fn());

    await flushFrame();
    stop();
    document.querySelector('image')!.setAttribute('origImage', 'blob:new');
    await flushFrame();
    expect(mockRender).toHaveBeenCalledTimes(1);

    const update = jest.fn();
    const remove = watchThumbnail(element, update);

    expect(update).not.toHaveBeenCalled();
    await flushFrame();
    expect(mockRender).toHaveBeenCalledTimes(2);
    remove();
  });

  test('refreshes an instance when artwork in a nested local reference changes', async () => {
    document.body.innerHTML =
      '<svg><defs><symbol id="inner"><rect/></symbol><symbol id="outer"><use href="#inner"/></symbol></defs><use id="item" href="#outer"/></svg>';

    const update = jest.fn();
    const stop = watchThumbnail(document.querySelector<SVGUseElement>('#item')!, update);

    await flushFrame();
    mockRender.mockResolvedValue(picture('edited'));
    document.querySelector('rect')!.setAttribute('width', '42');
    await flushFrame();
    stop();
    expect(update).toHaveBeenLastCalledWith(picture('edited'));
  });

  test('an obsolete image decode cannot replace the newer result', async () => {
    let resolve!: (picture: Picture) => void;

    mockRender.mockReturnValueOnce(new Promise<Picture>((done) => (resolve = done)));

    const element = document.createElementNS(NS.SVG, 'image');
    const view = render(<ObjectThumbnail element={element} />);

    await flushFrame();
    element.setAttribute('origImage', 'blob:new');
    await flushFrame();
    expect(view.container.querySelector('img')).toHaveAttribute('src', 'current');
    resolve(picture('outdated'));
    await flushFrame();
    expect(view.container.querySelector('img')).toHaveAttribute('src', 'current');
  });

  test('evicts cold entries and skips rows that leave before the first frame', async () => {
    const elements = Array.from({ length: 102 }, () => document.createElementNS(NS.SVG, 'path'));
    const stop = elements.map((element) => watchThumbnail(element, jest.fn()));

    stop.pop()!();
    expect(mockRender).not.toHaveBeenCalled();
    await flushFrame();
    expect(mockRender).toHaveBeenCalledTimes(3);
    await act(async () => jest.advanceTimersByTimeAsync(900));
    expect(mockRender).toHaveBeenCalledTimes(101);
    stop.forEach((remove) => remove());

    const update = jest.fn();
    const first = watchThumbnail(elements[0], update);
    const last = watchThumbnail(elements[100], update);

    expect(update).toHaveBeenCalledTimes(1);
    await flushFrame();
    expect(mockRender).toHaveBeenCalledTimes(102);
    first();
    last();
  });

  test('failed rendering keeps the type icon and never adds a focus target', async () => {
    mockRender.mockRejectedValueOnce(new Error('Unavailable image'));

    const element = document.createElementNS(NS.SVG, 'image');
    const { container } = render(<ObjectThumbnail element={element} fallback="image type" />);

    await flushFrame();
    expect(container).toHaveTextContent('image type');
    expect(container.querySelector('[tabindex], img')).toBeNull();
  });
});
