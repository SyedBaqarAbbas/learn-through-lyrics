import { z } from 'zod';
import { getDB, progressSchema, projectExportSchema } from '../features/persistence/db';
import { migrateWebProgress, QUIZ_VERSION } from '../features/persistence/webProgress';
import { exerciseStatus } from '../features/persistence/home';
import { generateMultipleChoiceQuestion, practiceLines, prepareQuizCues } from '../features/exercises/exerciseGenerator';
import { newRound, type TvProgress } from './round';
import { parseSubtitleFile } from '../features/transcripts/subtitleParser';
import { extractYouTubeVideoId, YOUTUBE_ID_REGEX } from '../features/video/youtubeUrl';
import type { SubtitleTrack, VideoProject } from '../types/transcript';

const upload = z.object({
  filename: z.string().max(255), text: z.string().max(1024 * 1024),
  language: z.string().trim().max(64).optional(), title: z.string().max(100), url: z.string().max(4096),
});

export interface LessonPreview {
  project: VideoProject;
  message: string;
  progress?: TvProgress;
}

// Validate the lesson separately so unsupported progress never blocks a fresh copy.
const backup = projectExportSchema.extend({ progress: z.unknown().optional() });

export function importLesson(data: string): LessonPreview {
  let progress: unknown;
  const { filename, text, title, language, url } = upload.parse(JSON.parse(data));
  let name = title.trim() || filename.replace(/\.[^.]+$/, '');
  let videoId: string;
  let tracks: SubtitleTrack[];
  if (/\.json$/i.test(filename)) {
    const parsed = backup.safeParse(JSON.parse(text));
    if (!parsed.success) throw new Error('Choose a supported LTL project export.');
    const { project } = parsed.data;
    progress = parsed.data.progress;
    videoId = project.youtubeVideoId;
    name = project.title || name;
    tracks = project.tracks;
  } else {
    const video = extractYouTubeVideoId(url);
    if (!video) throw new Error('Check the YouTube link or video ID.');
    videoId = video.videoId;
    const format = filename.split('.').pop()?.toLowerCase();
    if (format !== 'csv' && format !== 'srt' && format !== 'vtt') throw new Error('Choose a CSV, SRT, VTT or JSON file.');
    tracks = [{ id: 'track', filename, format, languageName: language ?? '', languageCode: '',
      cues: parseSubtitleFile(text, filename) }];
  }
  if (!YOUTUBE_ID_REGEX.test(videoId)) throw new Error('Invalid YouTube video ID.');
  if (!tracks.length || tracks.some(track => !track.cues.length || track.cues.some((cue, i, all) =>
    cue.startMs < 0 || cue.endMs <= cue.startMs || !cue.text.trim()
    || (i > 0 && cue.startMs < all[i - 1].startMs)))) {
    throw new Error('Check that the subtitles have valid times and text.');
  }
  const project = createLesson(videoId, name, tracks);
  if (progress == null) return fresh(project, 'Lesson only.');
  const result = progressSchema.safeParse(progress);
  if (!result.success || ![2, 3, QUIZ_VERSION].includes(result.data.quizVersion ?? 0)) {
    return fresh(project, 'TV cannot read this progress format.');
  }
  const migrated = migrateWebProgress(project, result.data);
  return migrated ? previewAttempt(project, migrated) : fresh(project, 'The saved questions do not match this TV lesson.');
}

export function createLesson(videoId: string, name: string, tracks: SubtitleTrack[]): VideoProject {
  // Use local IDs so an upload cannot overwrite another lesson or target the offline recording.
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), youtubeVideoId: videoId,
    youtubeUrl: 'https://www.youtube.com/watch?v=' + videoId, title: name.slice(0, 100) || videoId,
    createdAt: now, updatedAt: now, tracks };
}

function fresh(project: VideoProject, reason: string): LessonPreview {
  return { project, message: reason + ' TV will start fresh in Watch at line 1.' };
}

function previewAttempt(project: VideoProject, saved: z.infer<typeof progressSchema>): LessonPreview {
  const { mode, difficulty, completedCueIds, partialAnswer: partial, exerciseLockedCueId: locked,
    correctAnswers, totalAttempts, score, mistakes = [] } = saved;
  if ((mode !== 'typing' && mode !== 'multiple-choice') || saved.review) {
    return fresh(project, 'Only unfinished Typing and Multiple Choice attempts can resume.');
  }
  const track = project.tracks[0];
  const autoSegment = !!saved.autoSegment;
  const preferUnique = saved.preferUnique ?? !partial;
  const web = prepareQuizCues(track.cues, project.title, track.languageCode, {
    autoSegment, preferUnique, singleGapStart: saved.singleGapStart,
  });
  const tv = practiceLines(track.cues, autoSegment);
  const completed = new Set(completedCueIds);
  const ids = new Set(tv.map(c => c.id));
  if (web.length !== tv.length || web.some((c, i) => c.id !== tv[i].id ||
      c.text !== tv[i].text) ||
      completed.size !== completedCueIds.length || completedCueIds.some(id => !ids.has(id))) {
    return fresh(project, 'The saved questions do not match this TV lesson.');
  }
  const index = tv.findIndex(c => !completed.has(c.id));
  const cue = web[index];
  if (!cue) return fresh(project, 'There is no unfinished question to resume.');
  const round = newRound(difficulty, saved.exerciseSeed);
  const blank = partial?.activeBlankIndex ?? 0;
  const item = generateMultipleChoiceQuestion(cue, web, difficulty, round.seed, track.languageCode)?.items[blank];
  if (partial?.revealed || partial?.disabledOptions.length) {
    return fresh(project, 'TV cannot restore a revealed answer or disabled choices.');
  }
  if (!item || (partial && partial.cueId !== cue.id) || (locked && locked !== cue.id && !completed.has(locked))
      || (saved.questionDifficulty && saved.questionDifficulty !== difficulty)
      || correctAnswers > totalAttempts || score > correctAnswers * 10) {
    return fresh(project, 'TV cannot restore this answer or its history.');
  }

  const rounds = { typing: newRound(), 'multiple-choice': newRound() };
  rounds[mode] = { ...round, autoSegment, preferUnique, singleGapStart: saved.singleGapStart,
    submissionMode: saved.submissionMode ?? undefined,
    webLanguage: track.languageCode, activeId: cue.id, blank,
    draft: mode === 'typing' ? partial?.draft : undefined,
    assisted: !!(partial?.hinted || saved.outcomes?.assisted || saved.outcomes?.revealed),
    hinted: mode === 'typing' && !!partial?.hinted,
    completedCueIds, mistakes, correctAnswers, totalAttempts, score };
  const progress = { projectId: project.id, mode, rounds, quizVersion: QUIZ_VERSION, difficulty, activeCueIndex: index,
    currentTimeMs: cue.startMs, score, correctAnswers, totalAttempts, mistakes, completedCueIds,
    updatedAt: project.updatedAt };
  const status = exerciseStatus(mode === 'typing' ? 'Type' : 'Quiz', index, tv.length, blank, mistakes.length);
  return { project, progress, message: status.text + ' · ' + score + ' points' };
}

export async function saveLesson({ project, progress }: LessonPreview, resume: boolean) {
  const db = await getDB();
  const tx = db.transaction(['projects', 'progress'], 'readwrite');
  const updatedAt = new Date().toISOString();
  await Promise.all([
    tx.objectStore('projects').add({ ...project, updatedAt }),
    resume && progress && tx.objectStore('progress').add({ ...progress, updatedAt }),
    tx.done,
  ]);
}
