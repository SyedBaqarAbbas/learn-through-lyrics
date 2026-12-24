import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { YouTubePlayer } from '../features/video/YouTubePlayer';
import type { PlayerState, VideoPlayerAdapter } from '../types/player';
import recording from './train.mp3?inline';

interface Props {
  videoId: string;
  ready: (adapter: VideoPlayerAdapter) => void;
  state: (state: PlayerState) => void;
  onPracticeText?: () => void;
  onTextOnly?: () => void;
}

function Recording({ ready, state }: Pick<Props, 'ready' | 'state'>) {
  const audio = useRef<HTMLAudioElement>(null);
  const connected = useEffectEvent(ready);
  const failed = useEffectEvent(() => state('error'));
  useEffect(() => {
    const el = audio.current!;
    let active = true;
    connected({
      play: () => {
        el.play().catch(error => {
          // A pause during startup cancels play without a playback failure.
          if (active && error.name !== 'AbortError') failed();
        });
      },
      pause: () => el.pause(),
      getCurrentTime: () => el.currentTime,
      getDuration: () => el.duration || 22.25,
      seekTo: seconds => { el.currentTime = seconds; },
      setPlaybackRate: speed => { el.playbackRate = speed; },
      isReady: () => active,
    });
    return () => { active = false; el.pause(); };
  }, []);
  return <audio ref={audio} src={recording} preload="auto"
    onPlay={() => state('playing')} onPause={() => state('paused')}
    onEnded={() => state('ended')} onError={() => state('error')} />;
}

export function Media({ videoId, ready, state, onTextOnly, onPracticeText }: Props) {
  const textAction = onTextOnly ? 'Text only' : 'Practice text';
  const [failure, setFailure] = useState('');
  const retry = useRef<HTMLButtonElement>(null);
  const status = useRef<'loading' | 'ready' | 'error'>('loading');
  function fail(message: string) {
    if (status.current === 'error') return;
    status.current = 'error';
    setFailure(message);
    state('error');
  }
  function connected(player: VideoPlayerAdapter) {
    if (status.current === 'error') return;
    status.current = 'ready';
    ready(player);
  }
  function update(value: PlayerState) {
    if (value === 'error') fail('Could not play the recording. Try again.');
    else if (status.current === 'ready') state(value);
  }

  const timeout = useEffectEvent(() => {
    if (status.current === 'loading') fail('YouTube took too long to load. Check the TV’s connection.');
  });
  useEffect(() => {
    if (failure || !videoId) return;
    const timer = setTimeout(timeout, 15000);
    return () => clearTimeout(timer);
  }, [videoId, failure]);

  useEffect(() => {
    if (failure) retry.current?.focus();
  }, [failure, textAction]);

  if (failure) return <div className="failure">
    <p role="alert">{failure}</p>
    <div data-row style={{ justifyContent: 'center', marginTop: '1.5vw' }}>
      <button ref={retry} onClick={() => {
        status.current = 'loading';
        state('loading');
        setFailure('');
      }}>Retry</button>
      {(onTextOnly || onPracticeText) && <button onClick={onTextOnly ?? onPracticeText}>{textAction}</button>}
    </div>
  </div>;
  if (!videoId) return <div className="coast">
    <Recording ready={connected} state={update} />
  </div>;
  return <YouTubePlayer videoId={videoId} embedded onReady={connected}
    onStateChange={update} onError={fail} />;
}
