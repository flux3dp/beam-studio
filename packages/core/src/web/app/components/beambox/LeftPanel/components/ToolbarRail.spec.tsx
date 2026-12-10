import React from 'react';

import { fireEvent, render } from '@testing-library/react';

let mockEdges = { bottom: false, top: false };

jest.mock('../hooks/useScrollEdges', () => () => mockEdges);

import ToolbarRail from './ToolbarRail';

describe('test ToolbarRail', () => {
  it('draws a shadow only at the edges with buttons beyond them', () => {
    mockEdges = { bottom: true, top: false };

    const { container, rerender } = render(
      <ToolbarRail className="container">
        <button type="button">A</button>
      </ToolbarRail>,
    );

    expect(container.querySelector('.shadowBottom')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.shadowTop')).toBeNull();

    mockEdges = { bottom: false, top: true };
    rerender(
      <ToolbarRail className="container">
        <button type="button">A</button>
      </ToolbarRail>,
    );
    expect(container.querySelector('.shadowTop')).not.toBeNull();
    expect(container.querySelector('.shadowBottom')).toBeNull();
  });

  it('scrolls a focused button into view', () => {
    mockEdges = { bottom: false, top: false };

    const { getByRole } = render(
      <ToolbarRail className="container">
        <button type="button">A</button>
      </ToolbarRail>,
    );
    const button = getByRole('button');

    button.scrollIntoView = jest.fn();
    fireEvent.focus(button);
    expect(button.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });
});
