import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import type { BlankOutcomes, SolvedBlank, MistakeRecord, PartialAnswer, ReviewProgress, SubmissionMode } from '../../stores/useLearningStore';
import { subtitleTrackSchema, type VideoProject } from '../../types/transcript';
import { PLAYBACK_SPEEDS } from '../../types/player';
import { z } from 'zod';

export interface SavedProjectProgress {
  projectId: string;
  mode: string;
  difficulty: string;
  questionDifficulty?: string | null;
  activeCueIndex: number;
  currentTimeMs: number;
  playbackSpeed?: number;
  score: number;
  totalAttempts: number;
  correctAnswers: number;
  submissionMode?: SubmissionMode | null;
  outcomes?: BlankOutcomes;
  solvedBlanks?: SolvedBlank[];
  completedCueIds: string[];
  mistakes?: MistakeRecord[];
  review?: ReviewProgress | null;
  autoSegment?: boolean;
  quizVersion?: number;
  preferUnique?: boolean;
  singleGapStart?: boolean;
  exerciseSeed?: number;
  partialAnswer?: PartialAnswer | null;
  exerciseLockedCueId?: string | null;
  updatedAt: string;
}

interface LTLDBSchema extends DBSchema {
  projects: {
    key: string;
    value: VideoProject;
    indexes: { 'by-updatedAt': string };
  };
  progress: {
    key: string;
    value: SavedProjectProgress;
  };
}

const DB_NAME = 'LTL_Database_v1';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<LTLDBSchema>> | null = null;

export function getDB(): Promise<IDBPDatabase<LTLDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<LTLDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          const projectStore = db.createObjectStore('projects', { keyPath: 'id' });
          projectStore.createIndex('by-updatedAt', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('progress')) {
          db.createObjectStore('progress', { keyPath: 'projectId' });
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Save or update a VideoProject in IndexedDB.
 */
export async function saveProject(project: VideoProject): Promise<void> {
  const db = await getDB();
  project.updatedAt = new Date().toISOString();
  await db.put('projects', project);
}

/**
 * Retrieve a project by ID.
 */
export async function getProjectById(id: string): Promise<VideoProject | undefined> {
  const db = await getDB();
  return db.get('projects', id);
}

/**
 * Get all saved projects ordered by recent updatedAt.
 */
export async function getAllProjects(): Promise<VideoProject[]> {
  const db = await getDB();
  const all = await db.getAllFromIndex('projects', 'by-updatedAt');
  return all.reverse(); // Most recent first
}

/**
 * Delete a project and its progress.
 */
export async function deleteProject(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('projects', id);
  await db.delete('progress', id);
}

/**
 * Save user learning progress for a project.
 */
export async function saveProgress(progress: SavedProjectProgress): Promise<void> {
  const db = await getDB();
  progress.updatedAt = new Date().toISOString();
  await db.put('progress', progress);
}

/**
 * Retrieve saved progress for a project.
 */
export async function getProgress(projectId: string): Promise<SavedProjectProgress | undefined> {
  const db = await getDB();
  return db.get('progress', projectId);
}

/**
 * Clear all IndexedDB stores and localStorage settings.
 */
export async function clearAllLocalData(): Promise<void> {
  const db = await getDB();
  await db.clear('projects');
  await db.clear('progress');
  localStorage.clear();
}

// Older version 1 exports may have no progress, or just the question totals.
const difficultySchema = z.enum(['beginner', 'intermediate', 'advanced', 'expert']);
export const progressSchema = z.object({
  mode: z.enum(['watch', 'karaoke', 'multiple-choice', 'typing']),
  difficulty: difficultySchema,
  questionDifficulty: difficultySchema.nullish(),
  activeCueIndex: z.int().min(-1),
  currentTimeMs: z.number().nonnegative(),
  playbackSpeed: z.literal(PLAYBACK_SPEEDS).optional().catch(1),
  score: z.int().nonnegative(),
  totalAttempts: z.int().nonnegative(),
  correctAnswers: z.int().nonnegative(),
  submissionMode: z.enum(['multiple-choice', 'typing', 'mixed']).nullish(),
  outcomes: z.object({
    firstTry: z.int().nonnegative(),
    retry: z.int().nonnegative(),
    assisted: z.int().nonnegative(),
    revealed: z.int().nonnegative(),
  }).optional(),
  solvedBlanks: z.array(z.object({
    question: z.int().positive(),
    blank: z.int().positive(),
    outcome: z.enum(['firstTry', 'retry', 'assisted', 'revealed']),
    clue: z.enum(['automatic', 'requested']).optional(),
    previewed: z.boolean().optional(),
  })).optional(),
  completedCueIds: z.array(z.string()),
  mistakes: z.array(z.object({
    targetWord: z.string(),
    cueText: z.string(),
    incorrectOptions: z.array(z.string()),
  })).optional(),
  review: z.object({
    completed: z.int().nonnegative(),
    active: z.boolean(),
  }).nullish(),
  autoSegment: z.boolean().optional(),
  quizVersion: z.int().optional(),
  preferUnique: z.boolean().optional(),
  singleGapStart: z.boolean().optional(),
  exerciseSeed: z.int().min(1).max(2147483646).optional(),
  partialAnswer: z.object({
    cueId: z.string(),
    activeBlankIndex: z.int().nonnegative(),
    draft: z.string().optional().catch(undefined),
    typingAttempts: z.int().nonnegative().optional(),
    spellingMiss: z.object({ count: z.int().positive(), index: z.int().nonnegative(), shown: z.boolean() }).optional(),
    hinted: z.boolean().optional(),
    clue: z.enum(['automatic', 'requested']).optional(),
    previewed: z.boolean().optional(),
    revealed: z.boolean().optional(),
    unknownHistory: z.boolean().optional(),
    disabledOptions: z.array(z.int().min(0).max(3)).max(3),
  }).nullish(),
  exerciseLockedCueId: z.string().nullish(),
});

const BACKUP_VERSION = 1;
const BACKUP_HELP = 'Use Download Project in an LTL lesson, then select the .json file in Restore Backup.';

export const projectExportSchema = z.object({
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string(),
  project: z.object({
    id: z.string(),
    youtubeVideoId: z.string(),
    youtubeUrl: z.string(),
    title: z.string().optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
    tracks: z.array(subtitleTrackSchema),
  }),
  progress: progressSchema.optional(),
});

/**
 * Export project and optional progress to JSON string.
 */
export function exportProjectToJson(project: VideoProject, progress?: SavedProjectProgress): string {
  const data = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    project,
    progress,
  };
  return JSON.stringify(data, null, 2);
}

/**
 * Import project from JSON string.
 */
export function importProjectFromJson(jsonString: string): { project: VideoProject; progress?: SavedProjectProgress } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error(`This file contains incomplete or invalid JSON. ${BACKUP_HELP}`);
  }

  if (parsed && typeof parsed === 'object' && 'version' in parsed
      && typeof parsed.version === 'number' && parsed.version !== BACKUP_VERSION) {
    throw new Error(`LTL cannot restore this backup version. ${BACKUP_HELP}`);
  }

  const result = projectExportSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(`LTL could not recognize this backup. ${BACKUP_HELP}`);
  }
  const validated = result.data;
  return {
    project: validated.project as VideoProject,
    progress: validated.progress ? {
      projectId: validated.project.id,
      ...validated.progress,
      updatedAt: new Date().toISOString(),
    } : undefined,
  };
}
