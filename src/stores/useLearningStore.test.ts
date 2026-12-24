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

  it('selects the new line when adjacent subtitles share a boundary', () => {
    const store = useLearningStore.getState();
    const track = dummyProject.tracks[0];
    const cues = [track.cues[0], { ...track.cues[1], startMs: track.cues[0].endMs }];
    store.setProject({ ...dummyProject, tracks: [{ ...track, cues }] });
    store.setCurrentTimeMs(2999);
    expect(store.getActiveCueState().currentCue?.id).toBe('c1');
    store.setCurrentTimeMs(3000);
    expect(store.getActiveCueState().currentCue?.id).toBe('c2');
    store.setCurrentTimeMs(7000);
    expect(store.getActiveCueState().currentCue?.id).toBe('c2');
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

  it('counts every blank without prematurely completing the question', () => {
    const store = useLearningStore.getState();
    store.setProject(dummyProject);
    const partial = { cueId: 'c1', activeBlankIndex: 1, disabledOptions: [2] };
    store.recordCorrectBlank();
    store.setPartialAnswer(partial);
    store.recordAnswer('c1', false);
    store.setMode('karaoke');
    store.setMode('multiple-choice');
    expect(useLearningStore.getState()).toMatchObject({
      partialAnswer: partial, totalAttempts: 2, correctAnswers: 1, score: 0, completedCueIds: new Set(),
    });

    store.recordAnswer('c1', true);
    expect(useLearningStore.getState()).toMatchObject({
      partialAnswer: null, totalAttempts: 3, correctAnswers: 2, score: 10, completedCueIds: new Set(['c1']),
    });
  });

  it('resets partial blanks and mistakes on restart or a new project', () => {
    const store = useLearningStore.getState();
    const partial = { cueId: 'c1', activeBlankIndex: 1, disabledOptions: [2] };
    store.setPartialAnswer(partial);
    store.recordMistake('rain', 'rain falls', 'cloud');
    store.recordMistake('rain', 'rain falls', 'cloud');
    expect(useLearningStore.getState().mistakes[0].incorrectOptions).toEqual(['cloud', 'cloud']);
    store.setDifficulty('expert');
    expect(useLearningStore.getState().partialAnswer).toEqual(partial);
    store.resetProgress();
    expect(useLearningStore.getState()).toMatchObject({
      partialAnswer: null, mistakes: [], questionDifficulty: null, difficulty: 'expert',
    });
    store.setPartialAnswer(partial);
    store.setProject(dummyProject);
    expect(useLearningStore.getState().partialAnswer).toBeNull();
  });
});
