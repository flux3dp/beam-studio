import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import HintTooltip from './HintTooltip';

const flush = async () => {
  await act(async () => {
    jest.runAllTimers();
  });
};

describe('HintTooltip', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('opens on hover', async () => {
    render(
      <HintTooltip title="Union">
        <button type="button">u</button>
      </HintTooltip>,
    );

    fireEvent.mouseEnter(screen.getByRole('button').parentElement!);
    await flush();
    expect(screen.getByRole('tooltip')).toHaveTextContent('Union');
  });

  test('opens on keyboard focus and closes on Escape', async () => {
    render(
      <HintTooltip title="Union">
        <button type="button">u</button>
      </HintTooltip>,
    );

    const button = screen.getByRole('button');

    fireEvent.focus(button);
    await flush();
    expect(screen.getByRole('tooltip')).toHaveTextContent('Union');

    fireEvent.keyDown(button, { key: 'Escape' });
    await flush();
    expect(document.querySelector('.ant-tooltip-hidden')).toBeInTheDocument();
  });

  test('a disabled control still shows its tooltip on hover', async () => {
    render(
      <HintTooltip inline title="Union">
        <button disabled type="button">
          u
        </button>
      </HintTooltip>,
    );

    const wrapper = screen.getByRole('button').parentElement!;

    expect(wrapper.tagName).toBe('SPAN');
    expect(wrapper).not.toHaveAttribute('tabindex');
    fireEvent.mouseEnter(wrapper);
    await flush();
    expect(screen.getByRole('tooltip')).toHaveTextContent('Union');
  });

  test('no title, no tooltip', async () => {
    render(
      <HintTooltip>
        <button type="button">u</button>
      </HintTooltip>,
    );

    fireEvent.mouseEnter(screen.getByRole('button').parentElement!);
    await flush();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
