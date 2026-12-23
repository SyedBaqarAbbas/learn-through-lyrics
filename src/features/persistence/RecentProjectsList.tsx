import React from 'react';
import type { VideoProject } from '../../types/transcript';
import { PlayIcon, TrashIcon, DownloadIcon, YoutubeIcon } from '../../components/icons';

interface RecentProjectsListProps {
  projects: VideoProject[];
  onSelectProject: (project: VideoProject) => void;
  onNewAttempt?: (project: VideoProject) => void;
  onDeleteProject: (projectId: string) => void;
  onExportProject: (project: VideoProject) => void;
  className?: string;
}

export const RecentProjectsList: React.FC<RecentProjectsListProps> = ({
  projects,
  onSelectProject,
  onNewAttempt,
  onDeleteProject,
  onExportProject,
  className = '',
}) => {
  if (!projects || projects.length === 0) {
    return null;
  }

  // The list is newest first. Number attempts from the oldest saved copy.
  const attempts = new Map<string, VideoProject[]>();
  for (const project of projects) {
    const group = attempts.get(project.youtubeVideoId) ?? [];
    group.push(project);
    attempts.set(project.youtubeVideoId, group);
  }

  return (
    <div className={`w-full max-w-4xl mx-auto space-y-4 ${className}`}>
      <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2 px-1">
        <YoutubeIcon className="w-5 h-5 text-indigo-400" />
        <span>Recent lessons</span>
      </h3>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {projects.map((proj) => {
          const group = attempts.get(proj.youtubeVideoId)!;
          const attempt = group.length > 1 ? `Attempt ${group.length - group.indexOf(proj)}` : '';
          const track = proj.tracks[0];
          const lineCount = track?.cues.length ?? 0;
          const langName = track?.format === 'lrc' && track.languageCode === 'und'
            ? 'Synced lyrics' : track?.languageName || 'Subtitles';
          const title = proj.title || `YouTube Video (${proj.youtubeVideoId})`;
          const filename = track?.format === 'lrc' ? '' : track?.filename;
          const thumbUrl = `https://img.youtube.com/vi/${proj.youtubeVideoId}/hqdefault.jpg`;

          return (
            <div
              key={proj.id}
              className="group relative flex gap-3 p-3 sm:gap-4 sm:p-4 bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800 hover:border-indigo-500/50 rounded-2xl transition-all shadow-xl cursor-pointer"
            >
              {/* Thumbnail */}
              <div className="relative w-24 sm:w-32 h-20 bg-slate-950 rounded-xl overflow-hidden shrink-0 border border-slate-800">
                <img
                  src={thumbUrl}
                  alt="YouTube thumbnail"
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                  onError={(e) => {
                    // Fallback to placeholder if thumbnail fails
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
                <div className="absolute inset-0 bg-slate-950/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                  <div className="p-2 bg-indigo-600 text-white rounded-full shadow-lg">
                    <PlayIcon className="w-4 h-4" />
                  </div>
                </div>
              </div>

              {/* Info */}
              <div className="flex-1 flex flex-col justify-between min-w-0">
                <div>
                  <h4 className="text-sm font-bold text-slate-100 group-hover:text-indigo-300 transition">
                    <button
                      type="button"
                      onClick={() => onSelectProject(proj)}
                      aria-label={`Open ${title}${filename ? `, ${filename}` : ''}${attempt ? `, ${langName}, ${attempt}` : ''}`}
                      className="block w-full text-left truncate cursor-pointer after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-indigo-400"
                    >
                      {title}
                    </button>
                  </h4>
                  {filename && <p className="text-xs text-slate-400 truncate" title={filename}>{filename}</p>}
                  <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 bg-indigo-950 text-indigo-300 rounded-md font-medium text-[11px] border border-indigo-500/30">
                      {langName}
                    </span>
                    {attempt && <span>{attempt}</span>}
                    <span>{lineCount} {lineCount === 1 ? 'line' : 'lines'}</span>
                  </p>
                </div>

                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-800/60">
                  <span className="text-[10px] text-slate-500 font-mono">
                    {new Date(proj.updatedAt).toLocaleDateString()}
                  </span>

                  <div className="relative flex items-center gap-1">
                    {track && onNewAttempt && (
                      <button type="button" onClick={() => onNewAttempt(proj)}
                        className="text-xs font-semibold text-indigo-300 hover:underline cursor-pointer">
                        New attempt
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onExportProject(proj);
                      }}
                      className="p-1.5 text-slate-400 hover:text-indigo-300 hover:bg-slate-700/60 rounded-lg transition"
                      title="Export Project JSON"
                    >
                      <DownloadIcon className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm('Delete this lesson and its progress?')) {
                          onDeleteProject(proj.id);
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition"
                      title="Delete lesson"
                    >
                      <TrashIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
