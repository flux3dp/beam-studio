import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { createPointerFocusGuard } from './pointerFocusGuard';

describe('createPointerFocusGuard', () => {
  let time = 0;

  const renderSurface = () => {
    const guard = createPointerFocusGuard(() => time);
    const { getByTestId } = render(
      <div data-testid="surface" tabIndex={0} {...guard}>
        <button type="button">inside</button>
      </div>,
    );

    return getByTestId('surface');
  };

  beforeEach(() => {
    time = 10000;
  });

  it('keeps keyboard focus', () => {
    const surface = renderSurface();

    surface.focus();
    expect(document.activeElement).toBe(surface);
  });

  it('hands back a focus that comes with a mouse or touch press', () => {
    const surface = renderSurface();

    fireEvent.pointerDown(surface);
    time += 50;
    surface.focus();
    expect(document.activeElement).toBe(document.body);

    // a touch tap focuses on the late compatibility mousedown, after pointerup
    fireEvent.pointerUp(surface);
    time += 400;
    surface.focus();
    expect(document.activeElement).toBe(document.body);
  });

  it('lets the surface take keyboard focus again later', () => {
    const surface = renderSurface();

    fireEvent.pointerDown(surface);
    fireEvent.pointerUp(surface);
    time += 2000;
    surface.focus();
    expect(document.activeElement).toBe(surface);
  });

  it('leaves focus on a control inside the surface', () => {
    const surface = renderSurface();
    const button = surface.querySelector('button')!;

    fireEvent.pointerDown(button);
    button.focus();
    expect(document.activeElement).toBe(button);
  });
});
