import { useCallback, useEffect, useRef, useState } from 'react';
import { useLearningStore } from '../stores/useLearningStore';
import { PLAYBACK_SPEEDS, type PlayerState, type VideoPlayerAdapter } from '../types/player';
import type { SubtitleCue } from '../types/transcript';

export function usePlayback(cue: SubtitleCue, practice: boolean, repeat: boolean, inactive: boolean,
  savedSpeed?: number, follow?: SubtitleCue) {
  const { currentTimeMs, setCurrentTimeMs, playerState, setPlayerState } = useLearningStore();
  const player = useRef<VideoPlayerAdapter | null>(null);
  const pendingPlay = useRef(practice && !inactive);
  const position = useRef(practice ? cue.startMs : currentTimeMs);
  const [speed, setSpeed] = useState<number>(() => PLAYBACK_SPEEDS.find(rate => rate === savedSpeed) ?? 1);
  const [speeds, setSpeeds] = useState<readonly number[]>(PLAYBACK_SPEEDS);
  const [duration, setDuration] = useState(0);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const playing = playerState === 'playing' || playerState === 'buffering';

  // Simultaneous lines, earlier unfinished questions and timestamps past the
  // end of the recording cannot be reached just by letting the player run.
  const continuous = !!follow && follow.startMs > cue.startMs && (!duration || follow.startMs < duration);

  useEffect(() => {
    // A natural transition changes the retry position without issuing a seek.
    if (practice) position.current = cue.startMs;
  }, [practice, cue.startMs]);

  const ready = useCallback((adapter: VideoPlayerAdapter) => {
    player.current = adapter;
    if (position.current > 0) adapter.seekTo(position.current / 1000);
    setCurrentTimeMs(position.current);
    setDuration(adapter.getDuration() * 1000);
    setPlayerState('paused');
    const available = adapter.getAvailablePlaybackRates?.();
    const supported = PLAYBACK_SPEEDS.filter(rate => rate === 1 || !available || available.includes(rate));
    setSpeeds(supported);
    const rate = supported.find(value => value === speed) ?? 1;
    adapter.setPlaybackRate(rate);
    setSpeed(rate);
    if (pendingPlay.current) {
      pendingPlay.current = false;
      adapter.play();
    } else adapter.pause();
  }, [setCurrentTimeMs, setPlayerState, speed]);

  const state = useCallback((status: PlayerState) => {
    if (status === 'error' || status === 'loading') {
      player.current = null;
      pendingPlay.current = status === 'loading' && practice;
      setStarted(false);
      setFinished(false);
    }
    if (status === 'playing') setStarted(true);
    if (status === 'ended') setFinished(true);
    setPlayerState(status);
  }, [practice, setPlayerState]);

  useEffect(() => {
    if (!inactive) return;
    player.current = null;
    pendingPlay.current = false;
    setStarted(false);
    setPlayerState('paused');
  }, [inactive, setPlayerState]);

  useEffect(() => {
    const adapter = player.current;
    if (inactive || playerState !== 'playing' || !adapter) return;
    const timer = setInterval(() => {
      const now = Math.round(adapter.getCurrentTime() * 1000);
      const length = Math.round(adapter.getDuration() * 1000);
      if (length > 0) setDuration(length);
      const end = length > 0 ? Math.min(cue.endMs, length) : cue.endMs;
      if ((repeat || (practice && !continuous)) && now >= end - 30) {
        if (repeat) {
          adapter.seekTo(cue.startMs / 1000);
          setCurrentTimeMs(cue.startMs);
        } else {
          adapter.pause();
          setFinished(true);
          setCurrentTimeMs(now);
        }
      } else setCurrentTimeMs(now);
    }, practice || repeat ? 45 : 90);
    return () => clearInterval(timer);
  }, [inactive, playerState, practice, repeat, continuous, cue, setCurrentTimeMs]);

  const pause = useCallback(() => {
    pendingPlay.current = false;
    player.current?.pause();
  }, []);

  const resumeAfterClip = useCallback(() => {
    setFinished(false);
    player.current?.play();
  }, []);

  const start = useCallback((line: SubtitleCue, autoplay = true) => {
    position.current = line.startMs;
    setCurrentTimeMs(line.startMs);
    setStarted(false);
    setFinished(false);
    const adapter = player.current;
    pendingPlay.current = autoplay && !adapter;
    if (!adapter) return;
    adapter.seekTo(line.startMs / 1000);
    if (autoplay) {
      // A seek within a playing recording does not fire a new play event.
      if (useLearningStore.getState().playerState === 'playing') setStarted(true);
      adapter.play();
    }
  }, [setCurrentTimeMs]);

  function toggle(first: SubtitleCue) {
    if (playing || pendingPlay.current) pause();
    else if (practice && (finished || playerState === 'ended' || currentTimeMs < cue.startMs)) start(cue);
    else if (playerState === 'ended') start(first);
    else if (player.current) player.current.play();
    else pendingPlay.current = true;
  }
  function changeSpeed(direction: -1 | 1) {
    const next = speeds[(speeds.indexOf(speed) + direction + speeds.length) % speeds.length];
    player.current?.setPlaybackRate(next);
    setSpeed(next);
  }
  return { state, ready, start, toggle, pause, playing, started, finished, duration, speed, canSlow: speed > speeds[0], changeSpeed, continuous, resumeAfterClip };
}
