import { PlayState } from './playState';
import type { SendState } from './sendState';
import { getSendState, isSendEnabled } from './sendState';

const base = {
  endMargin: 0.5,
  hasPath: true,
  isLoaded: true,
  isSending: false,
  playState: PlayState.STOP,
  simTime: 0,
  simTimeMax: 10.5,
};

describe('getSendState', () => {
  it('is whole at the start and from inside the job', () => {
    expect(getSendState(base)).toBe('whole');
    expect(getSendState({ ...base, simTime: 0.1 })).toBe('from');
    expect(getSendState({ ...base, playState: PlayState.PAUSE, simTime: 5 })).toBe('from');
  });

  it('protects the ambiguous final tick but makes the exact endpoint a whole job', () => {
    expect(getSendState({ ...base, simTime: 10 - 1e-9 })).toBe('from');
    expect(getSendState({ ...base, simTime: 10 })).toBe('end');
    expect(getSendState({ ...base, simTime: 10.5 })).toBe('whole');
  });

  it('is loading, empty, sending or playing before anything else', () => {
    expect(getSendState({ ...base, isLoaded: false })).toBe('loading');
    expect(getSendState({ ...base, hasPath: false })).toBe('empty');
    expect(getSendState({ ...base, isSending: true, simTime: 5 })).toBe('sending');
    expect(getSendState({ ...base, playState: PlayState.PLAY, simTime: 5 })).toBe('playing');
  });
});

describe('isSendEnabled', () => {
  it('enables only whole and from', () => {
    const states: SendState[] = ['empty', 'end', 'from', 'loading', 'playing', 'sending', 'whole'];

    expect(states.filter(isSendEnabled)).toEqual(['from', 'whole']);
  });
});
