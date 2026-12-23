import { useEffect, useRef, useState } from 'react';
import { YouTubePlayer } from '../features/video/YouTubePlayer';
import type { PlayerState, VideoPlayerAdapter } from '../types/player';
import recording from './train.mp3?inline';

interface Props {
  videoId: string;
  ready: (adapter: VideoPlayerAdapter) => void;
  state: (state: PlayerState) => void;
}

function Recording({ ready, state }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const el = audio.current!;
    ready({
      play: () => { el.play().catch(() => state('error')); },
      pause: () => el.pause(),
      getCurrentTime: () => el.currentTime,
      getDuration: () => el.duration || 22.25,
      seekTo: seconds => { el.currentTime = seconds; },
      setPlaybackRate: speed => { el.playbackRate = speed; },
      isReady: () => true,
    });
    return () => el.pause();
  }, [ready, state]);
  return <audio ref={audio} src={recording} preload="auto"
    onPlay={() => state('playing')} onPause={() => state('paused')}
    onEnded={() => state('ended')} onError={() => state('error')} />;
}

export function Media(props: Props) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const loaded = useRef(false);
  useEffect(() => {
    if (!props.videoId) return;
    const timer = setTimeout(() => { if (!loaded.current) setFailed(true); }, 15000);
    return () => clearTimeout(timer);
  }, [props.videoId, attempt]);

  if (!props.videoId) return <div className="coast"><Recording {...props} /></div>;
  if (failed) return <div className="failure" data-row>
    <p>Couldn’t load YouTube. Check the TV’s connection.</p>
    <button onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>Retry</button>
  </div>;
  return <YouTubePlayer videoId={props.videoId} embedded
    onReady={player => { loaded.current = true; props.ready(player); }}
    onStateChange={props.state} onError={() => { loaded.current = true; props.state('error'); }} />;
}
