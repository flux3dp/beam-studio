import React from 'react';

import useI18n from '@core/helpers/useI18n';

import styles from './PathPreview.module.scss';
import { PlayState } from './playState';

interface PlayControlsProps {
  onPause: () => void;
  onPlay: () => void;
  onStop: () => void;
  playState: PlayState;
}

function PlayControls({ onPause, onPlay, onStop, playState }: PlayControlsProps): React.JSX.Element {
  const LANG = useI18n().beambox.path_preview;
  const isPlaying = playState === PlayState.PLAY;
  const isStopped = playState === PlayState.STOP;
  // Keep focus off the buttons on mouse clicks, so Space still pans the preview afterwards instead of
  // re-activating the last clicked control.
  const preventFocus = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div className={styles['play-control']}>
      {isPlaying ? (
        <button
          aria-label={LANG.pause}
          key="pause"
          onClick={onPause}
          onMouseDown={preventFocus}
          title={LANG.pause}
          type="button"
        >
          <img alt="" src="img/Pause.svg" />
        </button>
      ) : (
        <button
          aria-label={LANG.play}
          key="play"
          onClick={onPlay}
          onMouseDown={preventFocus}
          title={LANG.play}
          type="button"
        >
          <img alt="" src="img/Play.svg" />
        </button>
      )}
      <button
        aria-label={LANG.stop}
        disabled={isStopped}
        key="stop"
        onClick={isStopped ? undefined : onStop}
        onMouseDown={preventFocus}
        title={LANG.stop}
        type="button"
      >
        <img alt="" className={isStopped ? 'disabled' : undefined} src="img/Stop.svg" />
      </button>
    </div>
  );
}

export default PlayControls;
