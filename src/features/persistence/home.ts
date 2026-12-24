import type { VideoProject } from '../../types/transcript';
import { getProgress, type SavedProjectProgress } from './db';

export function lessonIdentity(project: VideoProject) {
  const track = project.tracks[0];
  const supplied = project.title?.trim();
  const filename = track?.filename?.trim();
  const generic = !supplied || supplied === project.youtubeVideoId ||
    supplied === `YouTube Video (${project.youtubeVideoId})`;
  const title = generic ? filename || project.youtubeVideoId : supplied;
  const detail = !generic && track?.format !== 'lrc' && filename && filename !== title ? filename : undefined;
  const name = track?.languageName?.trim();
  const code = track?.languageCode?.trim();
  let language = 'Language unknown';
  if (track?.format === 'lrc' && code === 'und') language = 'Synced lyrics';
  else if (name && name !== 'Unknown') language = name;
  else if (code && code !== 'und' && code !== 'other') language = code;
  return { title, detail, language };
}

// Number copies that would otherwise have identical labels, newest first.
export function lessonAttempts(projects: VideoProject[]) {
  const groups = new Map<string, string[]>();
  for (const project of projects) {
    const key = JSON.stringify([project.youtubeVideoId, lessonIdentity(project)]);
    const group = groups.get(key) ?? [];
    group.push(project.id);
    groups.set(key, group);
  }
  const attempts = new Map<string, string>();
  for (const ids of groups.values()) {
    if (ids.length > 1) ids.forEach((id, i) => attempts.set(id, `Attempt ${ids.length - i}`));
  }
  return attempts;
}

export function exerciseStatus(mode: string, index: number, total: number, blank: number, reviews: number) {
  const next = index < 0 ? `Complete · ${total} of ${total}`
    : `Question ${index + 1} of ${total} · Blank ${blank + 1}`;
  return { unfinished: index >= 0, text: `${mode} · ${next} · ${reviews} to review` };
}

export type HomeStatus = ReturnType<typeof exerciseStatus>;
export interface HomeLibrary {
  projects: VideoProject[];
  attempts: Map<string, string>;
  statuses: Map<string, HomeStatus>;
  resume?: VideoProject;
}

export async function homeLibrary(projects: VideoProject[],
  exercise: (project: VideoProject, saved: SavedProjectProgress) => HomeStatus | undefined
): Promise<HomeLibrary> {
  const statuses = new Map<string, HomeStatus>();
  let resume: VideoProject | undefined;
  let latest = '';
  // A failed preview read must keep the card available for a retry when opened.
  const records = await Promise.allSettled(projects.map(project => getProgress(project.id)));
  projects.forEach((project, i) => {
    const record = records[i];
    if (record.status === 'rejected') return;
    const saved = record.value;
    if (!saved || !project.tracks[0]?.cues.length) return;
    const status = exercise(project, saved);
    if (status?.unfinished && (!resume || saved.updatedAt > latest)) {
      resume = project;
      latest = saved.updatedAt;
    }
    const line = Math.max(1, saved.activeCueIndex + 1);
    statuses.set(project.id, status ?? {
      unfinished: false,
      text: `${saved.mode === 'karaoke' ? 'Karaoke' : 'Watch'} · Line ${line} of ${project.tracks[0].cues.length}`,
    });
  });
  return { projects, statuses, resume, attempts: lessonAttempts(projects) };
}
