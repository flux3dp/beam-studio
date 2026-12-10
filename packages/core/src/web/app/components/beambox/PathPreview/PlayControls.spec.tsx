import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import PlayControls from './PlayControls';
import { PlayState } from './playState';

const mockOnPause = jest.fn();
const mockOnPlay = jest.fn();
const mockOnStop = jest.fn();

const renderControls = (playState: PlayState) =>
  render(<PlayControls onPause={mockOnPause} onPlay={mockOnPlay} onStop={mockOnStop} playState={playState} />);

describe('test PlayControls', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render Play and a disabled Stop when stopped', () => {
    renderControls(PlayState.STOP);

    const stop = screen.getByRole('button', { name: 'Stop' });

    expect(stop).toBeDisabled();
    fireEvent.click(stop);
    expect(mockOnStop).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(mockOnPlay).toHaveBeenCalledTimes(1);
  });

  it('should render Pause and Stop when playing', () => {
    renderControls(PlayState.PLAY);

    expect(screen.queryByRole('button', { name: 'Play' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(mockOnPause).toHaveBeenCalledTimes(1);

    const stop = screen.getByRole('button', { name: 'Stop' });

    expect(stop).toBeEnabled();
    fireEvent.click(stop);
    expect(mockOnStop).toHaveBeenCalledTimes(1);
  });

  it('should render Play and an enabled Stop when paused', () => {
    renderControls(PlayState.PAUSE);

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(mockOnPlay).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled();
  });
});
