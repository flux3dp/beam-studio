import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import type { Covers } from './sensors';

const mockConnect = jest.fn();

jest.mock('./connection', () => ({ connectMachine: () => mockConnect() }));

import OpticalGuide from './index';

const selection = { key: 'BM2test', model: 'fbm2' as const, uuid: '123' };

describe('guided optical inspection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });
  it('will not connect a bare model', () => {
    render(
      <OpticalGuide onClose={jest.fn()} onComplete={jest.fn()} selection={{ key: 'model:fbm2', model: 'fbm2' }} />,
    );
    expect(screen.getByText('Start check').closest('button')).toBeDisabled();
    expect(mockConnect).not.toHaveBeenCalled();
  });
  it('requires a cover cycle, an explicit pulse and verified cleanup before recording', async () => {
    const onComplete = jest.fn();
    const fire = jest.fn().mockResolvedValue('done');
    let receive: (value: Covers) => void;
    const lid = (open: boolean) => act(() => receive({ back: false, bottom: false, lid: open, remote: false }));

    mockConnect.mockResolvedValue({
      fire,
      stop: jest.fn(),
      watchCovers(fn: typeof receive) {
        receive = fn;

        return jest.fn();
      },
    });
    render(<OpticalGuide onClose={jest.fn()} onComplete={onComplete} selection={selection} />);
    fireEvent.click(screen.getByText('Start check'));

    const pulse = (await screen.findByText('Tape ready, pulse')).closest('button')!;

    lid(false);
    expect(pulse).toBeDisabled();
    lid(true);
    expect(pulse).toBeDisabled();
    lid(false);
    expect(fire).not.toHaveBeenCalled();
    fireEvent.click(pulse);

    const good = await screen.findByText('One round dot in the centre');

    expect(good.closest('button')).toBeDisabled();
    lid(true);
    fireEvent.click(good);

    const finish = screen.getByText('Log inspection').closest('button')!;

    expect(finish).toBeDisabled();
    expect(onComplete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(finish);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(fire).toHaveBeenCalledTimes(1);
  });
});
