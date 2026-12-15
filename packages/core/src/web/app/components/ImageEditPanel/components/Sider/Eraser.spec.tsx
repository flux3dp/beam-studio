import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { useImageEditPanelStore } from '../../store';

import Eraser from './Eraser';

const stroke = { points: [110, 270, 210, 270], strokeWidth: 76 };

describe('test Eraser', () => {
  beforeEach(() => useImageEditPanelStore.getState().resetState());

  it('should render correctly', () => {
    const { container } = render(<Eraser />);

    expect(container).toMatchSnapshot();
  });

  it('keeps Erase selected by default and enables Restore only after a manual stroke', () => {
    const { getByRole, getByTitle } = render(<Eraser />);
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

  it('keeps the original brush range and remembers each size without adding history', () => {
    const { getByRole } = render(<Eraser />);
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
