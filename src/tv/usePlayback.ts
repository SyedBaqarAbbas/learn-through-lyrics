import { LineSeek } from '../features/video/lineSeek';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLearningStore } from '../stores/useLearningStore';
import { PLAYBACK_SPEEDS, type PlayerState, type VideoPlayerAdapter } from '../types/player';
import type { SubtitleCue } from '../types/transcript';

export function usePlayback(cue: SubtitleCue, practice: boolean, repeat: boolean, inactive: boolean,
  savedSpeed?: number, follow?: SubtitleCue) {
  const { currentTimeMs, setCurrentTimeMs, playerState, setPlayerState } = useLearningStore();
  const [lineSeek] = useState(() => new LineSeek());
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

  const ready = useCallback((adapter: VideoPlayerAdapter) => {
    lineSeek.cancel();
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
  }, [lineSeek, setCurrentTimeMs, setPlayerState, speed]);

  const state = useCallback((status: PlayerState) => {
    if (status !== 'playing' && status !== 'buffering') lineSeek.cancel();
    if (status === 'error' || status === 'loading') {
      // Retry the current question from its start, including after a natural transition.
      if (practice) position.current = cue.startMs;
      player.current = null;
      pendingPlay.current = status === 'loading' && practice;
      setStarted(false);
      setFinished(false);
    }
    if (status === 'playing') setStarted(true);
    if (status === 'ended') setFinished(true);
    setPlayerState(status);
  }, [lineSeek, practice, cue.startMs, setPlayerState]);

  useEffect(() => {
    if (!inactive) return;
    lineSeek.cancel();
    player.current = null;
    pendingPlay.current = false;
    setStarted(false);
    setPlayerState('paused');
  }, [lineSeek, inactive, setPlayerState]);

  useEffect(() => {
    lineSeek.keepCue(cue.id);
  }, [lineSeek, cue.id]);

  useEffect(() => {
    const adapter = player.current;
    if (inactive || playerState !== 'playing' || !adapter) return;
    const timer = setInterval(() => {
      const now = Math.round(adapter.getCurrentTime() * 1000);
      const seek = lineSeek.check(adapter, now);
      if (seek === 'waiting') return;
      if (seek === 'failed') {
        clearInterval(timer);
        adapter.pause();
        setFinished(practice);
        return;
      }
      const length = Math.round(adapter.getDuration() * 1000);
      if (length > 0) setDuration(length);
      const end = length > 0 ? Math.min(cue.endMs, length) : cue.endMs;
      if ((repeat || (practice && !continuous)) && now >= Math.max(cue.startMs, end - 30)) {
        if (repeat) {
          lineSeek.seek(adapter, cue.id, cue.startMs);
          setCurrentTimeMs(cue.startMs);
        } else {
          adapter.pause();
          setFinished(true);
          setCurrentTimeMs(now);
        }
      } else setCurrentTimeMs(now);
    }, practice || repeat ? 45 : 90);
    return () => clearInterval(timer);
  }, [lineSeek, inactive, playerState, practice, repeat, continuous, cue, setCurrentTimeMs]);

  const pause = useCallback(() => {
    lineSeek.cancel();
    const wasPlaying = playing || pendingPlay.current;
    pendingPlay.current = false;
    player.current?.pause();
    return wasPlaying;
  }, [lineSeek, playing]);

  const play = useCallback(() => {
    if (player.current) player.current.play();
    else pendingPlay.current = true;
  }, []);

  const resumeAfterClip = useCallback(() => {
    setFinished(false);
    play();
  }, [play]);

  function getCurrentTimeMs() {
    if (!player.current) return playerState === 'error' && !practice ? currentTimeMs : position.current;
    const time = player.current.getCurrentTime();
    return Number.isFinite(time) ? Math.round(time * 1000) : currentTimeMs;
  }

  function switchSource(resume?: boolean, silent = false) {
    // A source change keeps the current question open, even after a clip has stopped.
    position.current = getCurrentTimeMs();
    const wasPlaying = pause();
    player.current = null;
    pendingPlay.current = resume ?? wasPlaying;
    setCurrentTimeMs(position.current);
    setPlayerState(silent ? 'paused' : 'loading');
    return wasPlaying;
  }

  const start = useCallback((line: SubtitleCue, autoplay = true) => {
    const adapter = player.current;
    if (adapter && !lineSeek.seek(adapter, line.id, line.startMs)) return;
    position.current = line.startMs;
    setCurrentTimeMs(line.startMs);
    setStarted(false);
    setFinished(false);
    pendingPlay.current = autoplay && !adapter;
    if (!adapter) return;
    if (autoplay) {
      // A seek within a playing recording does not fire a new play event.
      if (useLearningStore.getState().playerState === 'playing') setStarted(true);
      adapter.play();
    }
  }, [lineSeek, setCurrentTimeMs]);

  function toggle(first: SubtitleCue) {
    if (playing || pendingPlay.current) pause();
    else if (practice && (finished || playerState === 'ended' || currentTimeMs < cue.startMs)) start(cue);
    else if (playerState === 'ended') start(first);
    else play();
  }
  function changeSpeed(direction: -1 | 1) {
    const next = speeds[(speeds.indexOf(speed) + direction + speeds.length) % speeds.length];
    player.current?.setPlaybackRate(next);
    setSpeed(next);
  }
  return { cancelSeek: () => lineSeek.cancel(), state, ready, start, toggle, pause, play, playing, started, finished, duration, speed,
    canSlow: speed > speeds[0], changeSpeed, continuous, resumeAfterClip, getCurrentTimeMs, switchSource };
}
