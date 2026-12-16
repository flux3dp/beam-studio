import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { langs } from '@core/app/lang';
import { setStorage } from '@core/app/stores/storageStore';

import { useStampMakerPanelStore } from '../../store';

import Content from './Content';

jest.unmock('@core/app/widgets/UnitInput');

const t = langs.en.support.stamp_ui;
const state = useStampMakerPanelStore.getState;

function edit(name: string, value: string) {
  const input = screen.getByRole('spinbutton', { name });

  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

describe('stamp controls', () => {
  beforeEach(() => {
    state().resetState();
    setStorage('default-units', 'mm');
  });

  afterEach(() => {
    setStorage('default-units', 'mm');
  });

  it('starts with a readable print, a linear shoulder and no initial undo operation', () => {
    render(<Content />);

    expect(screen.getByRole('switch', { name: 'Invert' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Horizontal Flip' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Linear' })).toBeChecked();
    expect(screen.getByRole('spinbutton', { name: 'Bevel Radius' })).toHaveDisplayValue('0.35');
    expect(state().history.operations).toHaveLength(0);
    expect(screen.getByText('How to make a stamp?')).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: t.widening })).toBeNull();
  });

  it('makes the optional cut layer reversible and defaults it to off', () => {
    render(<Content />);

    const toggle = screen.getByRole('switch', { name: t.cut_line });

    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(state().options.cutLine).toBe(true);
    act(() => state().undo());
    expect(toggle).not.toBeChecked();
    act(() => state().redo());
    expect(toggle).toBeChecked();
    act(() => state().restore());
    expect(toggle).not.toBeChecked();
  });

  it('records width and ink choices separately and restores the default border', () => {
    render(<Content />);
    edit(t.padding, '1');
    fireEvent.click(screen.getByRole('radio', { name: t.padding_ink }));
    expect(state().options).toMatchObject({ paddingInk: true, paddingWidth: 1 });
    act(() => state().undo());
    expect(screen.getByRole('radio', { name: t.padding_clear })).toBeChecked();
    expect(state().options.paddingWidth).toBe(1);
  });

  it('shows only real contact pixels, reflects the paper once and opens each view', () => {
    const bitmap = {
      canvas: document.createElement('canvas'),
      contact: new Uint8ClampedArray([255, 0]),
      mm: { height: 10, width: 30 },
      pixels: { height: 1, width: 2 },
    };
    const onView = jest.fn();
    const { container, rerender } = render(<Content bitmap={bitmap} onView={onView} />);
    const [face, proof] = Array.from(container.querySelectorAll('canvas'));
    const read = (canvas: HTMLCanvasElement) =>
      jest.mocked(canvas.getContext('2d')!.putImageData).mock.calls[0][0].data;

    expect(face.width / face.height).toBe(3);
    expect(Array.from(read(face).slice(0, 4))).toEqual([255, 255, 255, 255]);
    expect(Array.from(read(face).slice(-4))).toEqual([0, 0, 0, 255]);
    expect(read(proof)[3]).toBe(0);
    expect(Array.from(read(proof).slice(-4))).toEqual([191, 51, 44, 255]);
    expect(bitmap.canvas.getContext('2d')!.getImageData).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: t.die }));
    fireEvent.click(screen.getByRole('button', { name: t.imprint }));
    expect(onView.mock.calls).toEqual([['3d'], ['imprint']]);
    rerender(<Content bitmap={null} onView={onView} />);
    expect(container.querySelector('canvas')).toBeNull();
    expect(screen.getByRole('button', { name: t.imprint })).toBeDisabled();
  });

  it('changes polarity and orientation independently', () => {
    render(<Content />);
    fireEvent.click(screen.getByText('Horizontal Flip'));
    expect(state().options).toMatchObject({ horizontalFlip: false, inverted: true });
    fireEvent.click(screen.getByRole('switch', { name: 'Invert' }));
    expect(state().options).toMatchObject({ horizontalFlip: false, inverted: false });
  });

  it('shows an illustration on hover or focus and dismisses pinned help before closing the panel', async () => {
    const onKeyDown = jest.fn();

    render(
      <div onKeyDown={onKeyDown}>
        <Content />
      </div>,
    );

    const help = screen.getByRole('button', { name: 'Help for Invert' });

    fireEvent.mouseEnter(screen.getByText('Invert'));
    await waitFor(() =>
      expect(document.querySelector('[id$="-popover"] svg')).toHaveAttribute('viewBox', '0 0 240 88'),
    );
    fireEvent.click(help);
    fireEvent.mouseLeave(help);
    expect(help).toHaveAttribute('aria-expanded', 'true');
    expect(state().options.inverted).toBe(true);
    fireEvent.keyDown(help, { key: 'Escape' });
    expect(help).toHaveAttribute('aria-expanded', 'false');
    expect(onKeyDown).not.toHaveBeenCalled();
    fireEvent.blur(help);
    fireEvent.focus(help);
    expect(help).toHaveAttribute('aria-expanded', 'true');
  });

  it('retains the selected slope while the shoulder is disabled', () => {
    render(<Content />);

    const broad = screen.getByRole('radio', { name: 'Broad' });

    fireEvent.click(broad);
    expect(state().options.profile).toBe('broad');
    edit('Bevel Radius', '0');
    expect(broad).toBeDisabled();
    edit('Bevel Radius', '12');
    expect(state().options.bevelRadius).toBe(10);
    expect(broad).toBeEnabled();
    expect(broad).toBeChecked();
  });

  it('keeps the initial threshold, clamps signed offsets, and keeps edits across disclosure changes', () => {
    state().resetState(62);
    render(<Content />);

    const expand = screen.getByRole('button', { name: 'Fine adjustments' });

    fireEvent.click(expand);

    const threshold = screen.getByRole('spinbutton', { name: 'Threshold' });

    expect(threshold).toHaveDisplayValue('62');
    edit('Threshold', '0');
    expect(state().options.threshold).toBe(1);
    fireEvent.click(screen.getByRole('switch', { name: 'Black and white' }));
    expect(threshold).toBeDisabled();
    edit(t.widening, '-5');
    edit('Clear margin', '0.85');
    expect(state().options).toMatchObject({ binary: false, margin: 0.85, widening: -1 });
    fireEvent.click(expand);
    fireEvent.click(expand);
    expect(screen.getByRole('spinbutton', { name: t.widening })).toHaveDisplayValue('-1.00');
  });

  it('converts inch edits once and preserves exact values on untouched blur', () => {
    setStorage('default-units', 'inches');
    render(<Content />);

    const bevel = screen.getByRole('spinbutton', { name: 'Bevel Radius' });

    expect(bevel).toHaveDisplayValue('0.0138');
    fireEvent.blur(bevel);
    expect(state().options.bevelRadius).toBe(0.35);
    expect(state().history.operations).toHaveLength(0);
    edit('Bevel Radius', '0.1');
    expect(state().options.bevelRadius).toBeCloseTo(2.54);
  });
});
