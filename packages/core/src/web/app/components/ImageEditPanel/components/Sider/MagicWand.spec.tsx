import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { useImageEditPanelStore } from '../../store';
import { sampleWand } from '../../utils/getMagicWandFilter';

import MagicWand from './MagicWand';

const state = useImageEditPanelStore.getState;

const sample = () => {
  const image = new ImageData(4, 1);

  image.data.set([5, 0, 0, 255, 5, 0, 0, 255, 99, 0, 0, 255, 5, 0, 0, 255]);
  act(() => state().setWandPreview(sampleWand(image, { x: 0, y: 0 }, state().tolerance, state().wandPreview!)));
};

describe('test MagicWand', () => {
  beforeEach(() => state().resetState());

  it('should render correctly', () => {
    const { container, getByRole } = render(<MagicWand />);

    expect(container).toMatchSnapshot();

    const input = getByRole('spinbutton', { name: 'Tolerance' });

    expect(input).toHaveValue('40');
    fireEvent.change(input, { target: { value: '70' } });
    expect(state().tolerance).toBe(70);
    expect(state().wandPreview).toBeNull();
  });

  it('keeps the sample through scope changes and commits all areas as one undoable filter', () => {
    const { getByRole } = render(<MagicWand />);

    fireEvent.click(getByRole('button', { name: 'Preview selection' }));
    expect(getByRole('radio', { name: 'Adjacent only' })).toBeChecked();
    expect(getByRole('button', { name: 'Remove (0)' })).toBeDisabled();
    sample();
    expect(getByRole('button', { name: /Remove \(1\)/ })).toBeEnabled();
    fireEvent.click(getByRole('radio', { name: 'All matches' }));
    expect(state().history.index).toBe(0);
    fireEvent.click(getByRole('button', { name: 'Remove (2)' }));
    expect(state().wandPreview).toBeNull();
    expect(state().history.index).toBe(1);

    const [filter] = state().filters;

    act(() => state().undo());
    expect(state().filters).toHaveLength(0);
    act(() => state().redo());
    expect(state().filters).toEqual([filter]);
  });

  it('only enables submission for the latest tolerance and prevents clearing the image', () => {
    jest.useFakeTimers();

    try {
      const { getByRole } = render(<MagicWand />);

      fireEvent.click(getByRole('button', { name: 'Preview selection' }));
      sample();

      const input = getByRole('spinbutton');

      fireEvent.change(input, { target: { value: '50' } });
      fireEvent.change(input, { target: { value: '99' } });
      expect(getByRole('button', { name: /Remove \(1\)/ })).toBeDisabled();
      act(() => jest.advanceTimersByTime(100));
      expect(getByRole('alert')).toHaveTextContent('erase the entire image');
      expect(getByRole('button', { name: /Remove \(1\)/ })).toBeDisabled();
      expect(state().wandPreview?.selection?.tolerance).toBe(99);

      fireEvent.change(input, { target: { value: '40' } });
      fireEvent.keyDown(input, { key: 'Escape' });
      act(() => jest.advanceTimersByTime(100));
      expect(state().wandPreview).toBeNull();
      expect(state().history.index).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it('discards drafts on cancel, Esc, undo or redo while retaining the appropriate previous edits', () => {
    state().addFilter(jest.fn());

    const { getByRole } = render(<MagicWand />);
    const open = () => {
      fireEvent.click(getByRole('button', { name: 'Preview selection' }));
      expect(getByRole('radio', { name: 'Adjacent only' })).toBeChecked();
      fireEvent.click(getByRole('radio', { name: 'All matches' }));
      sample();
    };

    open();
    fireEvent.click(getByRole('button', { name: 'Cancel' }));
    expect(state().history.index).toBe(1);
    open();
    fireEvent.keyDown(getByRole('radio', { name: 'All matches' }), { key: 'Escape' });
    expect(state().history.index).toBe(1);
    open();
    act(() => state().undo());
    expect(state().history.index).toBe(0);
    open();
    act(() => state().redo());
    expect(state().wandPreview).toBeNull();
    expect(state().history.index).toBe(1);
    expect(state().history.operations).toHaveLength(1);
  });
});
