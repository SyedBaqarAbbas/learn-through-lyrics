import { describe, it, expect, beforeEach } from 'vitest';
import { useLearningStore } from './useLearningStore';
import type { VideoProject } from '../types/transcript';

describe('Learning Store (Zustand)', () => {
  const dummyProject: VideoProject = {
    id: 'proj-1',
    youtubeVideoId: 'dQw4w9WgXcQ',
    youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    tracks: [
      {
        id: 'track-1',
        languageCode: 'en',
        languageName: 'English',
        filename: 'test.srt',
        format: 'srt',
        cues: [
          { id: 'c1', index: 0, startMs: 1000, endMs: 3000, text: 'Cue 1', normalizedText: 'cue 1' },
          { id: 'c2', index: 1, startMs: 4000, endMs: 7000, text: 'Cue 2', normalizedText: 'cue 2' },
          { id: 'c3', index: 2, startMs: 8000, endMs: 10000, text: 'Cue 3', normalizedText: 'cue 3' },
        ],
      },
    ],
  };

  beforeEach(() => {
    useLearningStore.getState().setProject(null);
  });

  it('initializes with null project and default settings', () => {
    const state = useLearningStore.getState();
    expect(state.project).toBeNull();
    expect(state.mode).toBe('watch');
    expect(state.difficulty).toBe('intermediate');
  });

  it('sets active project and finds active track', () => {
    useLearningStore.getState().setProject(dummyProject);
    const state = useLearningStore.getState();

    expect(state.project?.id).toBe('proj-1');
    expect(state.activeTrackId).toBe('track-1');
    expect(state.getActiveTrack()?.languageName).toBe('English');
  });

  it('starts each project before its first timestamp without carrying over playback or an exercise lock', () => {
    const store = useLearningStore.getState();
    store.setExerciseLockedCueId('previous-song');
    store.setRepeatMode({ mode: 'once', count: 1 });
    store.setPlayerState('playing');
    store.setProject(dummyProject);

    const fresh = useLearningStore.getState();
    expect(fresh.playerState).toBe('unstarted');
    expect(fresh.repeatMode.mode).toBe('off');
    expect(fresh.exerciseLockedCueId).toBeNull();
    expect(fresh.getActiveCueState().currentCue).toBeNull();
    fresh.setCurrentTimeMs(1000);
    expect(fresh.getActiveCueState().currentCue?.id).toBe('c1');
  });

  it('updates active cue index based on current time', () => {
    useLearningStore.getState().setProject(dummyProject);

    // Set time inside cue 2 (5000ms)
    useLearningStore.getState().setCurrentTimeMs(5000);
    const cueState = useLearningStore.getState().getActiveCueState();

    expect(cueState.currentCueIndex).toBe(1);
    expect(cueState.currentCue?.text).toBe('Cue 2');
    expect(cueState.previousCue?.text).toBe('Cue 1');
    expect(cueState.nextCue?.text).toBe('Cue 3');
  });

  it('records score and completed exercises', () => {
    useLearningStore.getState().setProject(dummyProject);

    useLearningStore.getState().recordAnswer('c1', true);
    let state = useLearningStore.getState();
    expect(state.score).toBe(10);
    expect(state.completedCueIds.has('c1')).toBe(true);

    useLearningStore.getState().recordAnswer('c2', false);
    state = useLearningStore.getState();
    expect(state.score).toBe(8);
    expect(state.totalAttempts).toBe(2);
    expect(state.correctAnswers).toBe(1);
    expect(state.completedCueIds.has('c2')).toBe(false);
  });
});
