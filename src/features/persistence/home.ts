import type { VideoProject } from '../../types/transcript';
import { getProgress, type SavedProjectProgress } from './db';

export function lessonIdentity(project: VideoProject) {
  const track = project.tracks[0];
  const generic = !project.title || project.title === project.youtubeVideoId ||
    project.title === `YouTube Video (${project.youtubeVideoId})`;
  const title = generic && track?.filename ? track.filename : project.title || project.youtubeVideoId;
  const detail = generic ? project.youtubeVideoId : track?.format === 'lrc' ? undefined : track?.filename;
  const language = track?.format === 'lrc' && track.languageCode === 'und'
    ? 'Synced lyrics' : track?.languageName || track?.languageCode || 'Language unknown';
  return { title, detail, language };
}

export function exerciseStatus(mode: string, index: number, total: number, blank: number, reviews: number) {
  const next = index < 0 ? `Complete · ${total} of ${total}`
    : `Question ${index + 1} of ${total} · Blank ${blank + 1}`;
  return { unfinished: index >= 0, text: `${mode} · ${next} · ${reviews} to review` };
}

export type HomeStatus = ReturnType<typeof exerciseStatus>;
export interface HomeLibrary {
  projects: VideoProject[];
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
  return { projects, statuses, resume };
}
