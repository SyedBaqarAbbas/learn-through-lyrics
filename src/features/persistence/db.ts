import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import type { BlankOutcomes, MistakeRecord, PartialAnswer } from '../../stores/useLearningStore';
import { subtitleTrackSchema, type VideoProject } from '../../types/transcript';
import { z } from 'zod';

export interface SavedProjectProgress {
  projectId: string;
  mode: string;
  difficulty: string;
  activeCueIndex: number;
  currentTimeMs: number;
  score: number;
  totalAttempts: number;
  correctAnswers: number;
  outcomes?: BlankOutcomes;
  completedCueIds: string[];
  mistakes?: MistakeRecord[];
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
export const progressSchema = z.object({
  mode: z.enum(['watch', 'karaoke', 'multiple-choice', 'typing']),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced', 'expert']),
  activeCueIndex: z.int().min(-1),
  currentTimeMs: z.number().nonnegative(),
  score: z.int().nonnegative(),
  totalAttempts: z.int().nonnegative(),
  correctAnswers: z.int().nonnegative(),
  outcomes: z.object({
    firstTry: z.int().nonnegative(),
    retry: z.int().nonnegative(),
    assisted: z.int().nonnegative(),
    revealed: z.int().nonnegative(),
  }).optional(),
  completedCueIds: z.array(z.string()),
  mistakes: z.array(z.object({
    targetWord: z.string(),
    cueText: z.string(),
    incorrectOptions: z.array(z.string()),
  })).optional(),
  partialAnswer: z.object({
    cueId: z.string(),
    activeBlankIndex: z.int().nonnegative(),
    typingAttempts: z.int().nonnegative().optional(),
    hinted: z.boolean().optional(),
    revealed: z.boolean().optional(),
    unknownHistory: z.boolean().optional(),
    disabledOptions: z.array(z.int().min(0).max(3)).max(3),
  }).nullish(),
  exerciseLockedCueId: z.string().nullish(),
});


export const projectExportSchema = z.object({
  version: z.literal(1),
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
    version: 1,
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
    throw new Error('Invalid JSON format.');
  }

  const validated = projectExportSchema.parse(parsed);
  return {
    project: validated.project as VideoProject,
    progress: validated.progress ? {
      projectId: validated.project.id,
      ...validated.progress,
      updatedAt: new Date().toISOString(),
    } : undefined,
  };
}
