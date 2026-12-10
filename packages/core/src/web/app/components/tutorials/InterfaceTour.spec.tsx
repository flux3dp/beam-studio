import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import type { ITutorialDialog } from '@core/interfaces/ITutorial';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

import InterfaceTour from './InterfaceTour';

const addTarget = (id: string, rect: { height: number; left: number; top: number; width: number }) => {
  const element = document.createElement('div');

  element.id = id;
  element.getBoundingClientRect = () =>
    ({ ...rect, bottom: rect.top + rect.height, right: rect.left + rect.width, x: rect.left, y: rect.top }) as DOMRect;
  document.body.appendChild(element);

  return element;
};

const steps: ITutorialDialog[] = [
  { placement: 'right', refElementId: 'target-a', text: 'Card A' },
  { highlightElementIds: ['target-b', 'target-c'], placement: 'right', refElementId: 'target-b', text: 'Card B' },
];

describe('InterfaceTour', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';
    addTarget('target-a', { height: 40, left: 10, top: 100, width: 40 });
    addTarget('target-b', { height: 40, left: 10, top: 300, width: 40 });
    addTarget('target-c', { height: 40, left: 10, top: 350, width: 40 });
  });

  it('rings the target, walks the cards and finishes on Done', async () => {
    const onClose = jest.fn();
    const { container, getByText } = render(<InterfaceTour endAlert="end" onClose={onClose} steps={steps} />);

    expect(getByText('Card A')).toBeInTheDocument();
    expect(getByText('1/2')).toBeInTheDocument();
    expect(container.querySelector('.ring')).toHaveStyle({ height: '48px', left: '6px', top: '96px', width: '48px' });

    await act(async () => fireEvent.click(getByText('Next')));
    expect(getByText('Card B')).toBeInTheDocument();
    // the ring surrounds both highlighted controls
    expect(container.querySelector('.ring')).toHaveStyle({ height: '98px', top: '296px' });

    await act(async () => fireEvent.click(getByText('Done')));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('swallows clicks outside the card', () => {
    const onClose = jest.fn();
    const targetClick = jest.fn();

    document.getElementById('target-a')!.addEventListener('click', targetClick);

    const { container, getByText } = render(<InterfaceTour endAlert="end" onClose={onClose} steps={steps} />);

    fireEvent.click(container.querySelector('.overlay')!);
    expect(targetClick).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(getByText('Card A')).toBeInTheDocument();
  });
});
