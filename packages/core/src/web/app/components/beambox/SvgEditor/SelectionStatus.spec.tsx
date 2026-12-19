import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';

const mockGetObjectLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (...args: any[]) => mockGetObjectLayer(...args),
}));

import SelectionStatus, { SETTLE_MS } from './SelectionStatus';

const select = (elem: Element | null) =>
  act(() => {
    useSelectedElementStore.getState().setSelectedElement(elem);
  });

const wait = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

describe('SelectionStatus', () => {
  let rect1: Element;
  let rect2: Element;
  let ellipse: Element;
  let tempGroup: Element;

  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = `
      <svg>
        <rect id="r1" /><rect id="r2" /><ellipse id="e1" />
        <g data-tempgroup="true" id="temp"><rect id="m1" /><rect id="m2" /><rect id="m3" /></g>
      </svg>`;
    rect1 = document.getElementById('r1')!;
    rect2 = document.getElementById('r2')!;
    ellipse = document.getElementById('e1')!;
    tempGroup = document.getElementById('temp')!;
    mockGetObjectLayer.mockReturnValue({ title: 'Layer 1' });
    useSelectedElementStore.getState().setSelectedElement(null);
    useCanvasStore.setState({ mouseMode: 'select' });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const renderStatus = () => {
    const { getByRole } = render(<SelectionStatus />);

    return getByRole('status');
  };

  it('is an empty polite status at first', () => {
    const status = renderStatus();

    expect(status).toHaveAttribute('aria-atomic', 'true');
    expect(status).toHaveTextContent('');
  });

  it('says once which object was selected, with its layer, after the selection settles', () => {
    const status = renderStatus();

    select(rect1);
    wait(SETTLE_MS - 1);
    expect(status).toHaveTextContent('');
    wait(1);
    expect(status.textContent).toBe('Rectangle selected in layer Layer 1.');
  });

  it('reports a new layer after the same object is moved and reselected', () => {
    const status = renderStatus();

    select(rect1);
    wait(SETTLE_MS);
    select(null);
    tempGroup.append(rect1);
    mockGetObjectLayer.mockReturnValue({ title: 'Layer 2' });
    select(rect1);
    wait(SETTLE_MS);
    expect(status).toHaveTextContent('Rectangle selected in layer Layer 2.');
  });

  it('leaves the layer out when the object has none', () => {
    mockGetObjectLayer.mockReturnValue(null);

    const status = renderStatus();

    select(ellipse);
    wait(SETTLE_MS);
    expect(status.textContent).toBe('Oval selected.');
  });

  it('counts the members of a multi-selection once, after the pointer is released', () => {
    const status = renderStatus();

    fireEvent.pointerDown(window);
    select(rect1);
    select(rect2);
    select(tempGroup);
    wait(SETTLE_MS * 3);
    expect(status).toHaveTextContent('');

    fireEvent.pointerUp(window);
    wait(SETTLE_MS - 1);
    expect(status).toHaveTextContent('');
    wait(1);
    expect(status.textContent).toBe('3 objects selected.');
  });

  it('is silent while the same objects are moved, resized or edited', () => {
    const status = renderStatus();

    select(rect1);
    wait(SETTLE_MS);
    expect(status.textContent).toBe('Rectangle selected in layer Layer 1.');

    const announced = status.textContent;

    // a nudge refreshes the store with the same element
    select(rect1);
    act(() => useSelectedElementStore.getState().refreshState());
    wait(SETTLE_MS * 2);
    expect(status.textContent).toBe(announced);
  });

  it('says No Selection when the selection is cleared', () => {
    const status = renderStatus();

    select(rect1);
    wait(SETTLE_MS);
    select(null);
    wait(SETTLE_MS);
    expect(status.textContent).toBe('No Selection');
  });

  it('is silent on a quick change that comes back to the spoken selection', () => {
    const status = renderStatus();

    select(rect1);
    wait(SETTLE_MS);

    const announced = status.textContent;

    select(rect2);
    select(rect1);
    wait(SETTLE_MS);
    expect(status.textContent).toBe(announced);
  });

  it('still speaks a different object described by the same words', () => {
    const status = renderStatus();

    select(rect1);
    wait(SETTLE_MS);

    const first = status.textContent;

    select(rect2);
    wait(SETTLE_MS);
    expect(status.textContent).not.toBe(first);
    expect(status.textContent?.trim()).toBe('Rectangle selected in layer Layer 1.');
  });

  it('takes the selection of an opened document silently', () => {
    const status = renderStatus();

    select(rect1);
    act(() => TopBarController.updateTitle('Opened file', false));
    select(null);
    wait(SETTLE_MS * 2);
    expect(status).toHaveTextContent('');

    // the next real change is spoken against the new starting point
    select(rect2);
    wait(SETTLE_MS);
    expect(status.textContent).toBe('Rectangle selected in layer Layer 1.');
  });

  it('does not speak the selection being handed to node editing', () => {
    const status = renderStatus();

    select(rect1);
    wait(SETTLE_MS);

    const announced = status.textContent;

    act(() => useCanvasStore.setState({ mouseMode: 'pathedit' }));
    select(null);
    wait(SETTLE_MS);
    act(() => useCanvasStore.setState({ mouseMode: 'select' }));
    select(rect1);
    wait(SETTLE_MS);
    expect(status.textContent).toBe(announced);
  });
});
