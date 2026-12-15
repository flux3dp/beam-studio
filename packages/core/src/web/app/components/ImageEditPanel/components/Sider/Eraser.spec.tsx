import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { isMac } from '@core/helpers/system-helper';

import { useImageEditPanelStore } from '../../store';

import Eraser from './Eraser';

jest.mock('@core/helpers/system-helper', () => ({ isMac: jest.fn() }));

const stroke = { points: [110, 270, 210, 270], strokeWidth: 76 };

describe('test Eraser', () => {
  beforeEach(() => useImageEditPanelStore.getState().resetState());

  it('should render correctly', () => {
    const { container } = render(<Eraser onClose={jest.fn()} />);

    expect(container).toMatchSnapshot();
  });

  it('keeps Erase selected by default and enables Restore only after a manual stroke', () => {
    const { getByRole, getByTitle } = render(<Eraser onClose={jest.fn()} />);
    const restore = getByRole('radio', { name: 'Restore' });
    const state = useImageEditPanelStore.getState();

    expect(getByRole('radiogroup', { name: 'Eraser' })).toBeInTheDocument();
    expect(getByRole('radio', { name: 'Erase' })).toBeChecked();
    expect(getByTitle('Erase part of the image first.')).toContainElement(restore);
    expect(restore).toBeDisabled();

    act(() => {
      state.addFilter(jest.fn());
      state.setCornerRadius(40);
    });
    expect(restore).toBeDisabled();

    act(() => state.addLine(stroke));
    fireEvent.click(restore);
    expect(restore).toBeChecked();
    expect(getByRole('status')).toHaveTextContent('Paint back only what you erased in this edit.');
    act(() => {
      state.lineStart(stroke);
      state.lineFinish(false);
    });
    expect(getByRole('status')).toHaveTextContent('Nothing erased here to restore.');
    act(() => state.undo());
    expect(restore).toBeDisabled();
    expect(getByRole('radio', { name: 'Erase' })).toBeChecked();
  });

  it.each([
    { mac: true, platform: 'macOS' },
    { mac: false, platform: 'Windows and Linux' },
  ])('uses only $platform panel shortcuts on the mode radios', ({ mac }) => {
    jest.mocked(isMac).mockReturnValue(mac);

    const modifier = mac ? { metaKey: true } : { ctrlKey: true };
    const wrongModifier = mac ? { ctrlKey: true } : { metaKey: true };
    const onClose = jest.fn();
    const { getByRole } = render(<Eraser onClose={onClose} />);
    const state = useImageEditPanelStore.getState();

    act(() => {
      state.addLine(stroke);
      state.addLine(stroke);
    });

    const restore = getByRole('radio', { name: 'Restore' });

    fireEvent.click(restore);
    restore.focus();
    expect(fireEvent.keyDown(restore, { ...wrongModifier, key: 'z' })).toBe(true);
    expect(fireEvent.keyDown(restore, { ctrlKey: true, key: 'z', metaKey: true })).toBe(true);
    expect(useImageEditPanelStore.getState().lines).toHaveLength(2);

    fireEvent.keyDown(restore, { ...modifier, key: 'z' });
    expect(useImageEditPanelStore.getState().lines).toHaveLength(1);
    expect(fireEvent.keyDown(restore, { ...wrongModifier, key: 'Z', shiftKey: true })).toBe(true);
    expect(fireEvent.keyDown(restore, { ctrlKey: true, key: 'Y', shiftKey: true })).toBe(true);
    expect(fireEvent.keyDown(restore, { key: 'y', metaKey: true })).toBe(true);
    expect(useImageEditPanelStore.getState().lines).toHaveLength(1);

    fireEvent.keyDown(restore, { ctrlKey: true, key: 'y' });
    expect(useImageEditPanelStore.getState().lines).toHaveLength(mac ? 1 : 2);

    if (!mac) fireEvent.keyDown(restore, { ...modifier, key: 'z' });

    fireEvent.keyDown(restore, { ...modifier, key: 'Z', shiftKey: true });
    expect(useImageEditPanelStore.getState().lines).toHaveLength(2);
    fireEvent.keyDown(restore, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const input = getByRole('spinbutton');

    fireEvent.keyDown(input, { ...modifier, key: 'z' });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(useImageEditPanelStore.getState().lines).toHaveLength(2);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the original brush range and remembers each size without adding history', () => {
    const { getByRole } = render(<Eraser onClose={jest.fn()} />);
    const input = getByRole('spinbutton', { name: 'Brush Size' });
    const slider = getByRole('slider', { name: 'Brush Size' });

    expect(slider).toHaveAttribute('aria-valuemin', '1');
    expect(slider).toHaveAttribute('aria-valuemax', '128');
    expect(input).toHaveValue('20');
    fireEvent.change(input, { target: { value: '76' } });
    act(() => useImageEditPanelStore.getState().addLine(stroke));
    fireEvent.click(getByRole('radio', { name: 'Restore' }));
    expect(input).toHaveValue('36');
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.click(getByRole('radio', { name: 'Erase' }));
    expect(input).toHaveValue('76');
    fireEvent.click(getByRole('radio', { name: 'Restore' }));
    expect(input).toHaveValue('12');
    expect(slider).toHaveAttribute('aria-valuenow', '12');
    expect(useImageEditPanelStore.getState().history.index).toBe(1);
  });
});
