import { useEffect, useEffectEvent, useRef } from 'react';
import type { PlayerState, VideoPlayerAdapter } from '../../types/player';

interface AudioProps {
  file: File;
  onReady: (adapter: VideoPlayerAdapter) => void;
  onStateChange: (state: PlayerState) => void;
  onError: () => void;
}

// Use the same lesson clock and controls as the video player; only one source is mounted.
export function AudioPlayer({ file, onReady, onStateChange, onError }: AudioProps) {
  const ref = useRef<HTMLAudioElement>(null);
  const ready = useEffectEvent(onReady);
  const state = useEffectEvent(onStateChange);
  const fail = useEffectEvent(onError);

  useEffect(() => {
    const audio = ref.current!;
    const url = URL.createObjectURL(file);
    let active = true;
    audio.onloadedmetadata = () => ready({
      play: () => {
        audio.play().catch(error => {
          if (!active || error.name === 'AbortError') return;
          if (error.name === 'NotAllowedError') state('paused');
          else fail();
        });
      },
      pause: () => audio.pause(),
      getCurrentTime: () => audio.currentTime,
      getDuration: () => audio.duration,
      seekTo: seconds => { audio.currentTime = Math.max(0, Math.min(seconds, audio.duration)); },
      setPlaybackRate: rate => { audio.playbackRate = rate; },
      isReady: () => active,
    });
    audio.onplaying = () => state('playing');
    audio.onwaiting = () => { if (!audio.paused) state('buffering'); };
    audio.onpause = () => { if (!audio.ended) state('paused'); };
    audio.onended = () => state('ended');
    audio.onerror = () => fail();
    audio.src = url;
    return () => {
      active = false;
      audio.onloadedmetadata = audio.onplaying = audio.onwaiting = null;
      audio.onpause = audio.onended = audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return <audio hidden ref={ref} preload="metadata"/>;
}
