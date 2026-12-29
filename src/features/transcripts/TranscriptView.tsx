import React, { useEffect, useRef } from 'react';
import type { SubtitleCue } from '../../types/transcript';
import type { LearningMode } from '../../stores/useLearningStore';
import { WordHighlighter } from './WordHighlighter';
import { useLearningStore } from '../../stores/useLearningStore';
import { PlayIcon, CheckIcon, EyeOffIcon } from '../../components/icons';

interface TranscriptViewProps {
  cues: SubtitleCue[];
  activeCueIndex: number;
  completedCueIds: Set<string>;
  onSeekToCue: (cue: SubtitleCue) => void;
  mode?: LearningMode;
  subtitlesVisible?: boolean;
  className?: string;
}

export function formatTimeMs(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

export const TranscriptView: React.FC<TranscriptViewProps> = ({
  cues,
  activeCueIndex,
  completedCueIds,
  onSeekToCue,
  mode,
  subtitlesVisible = true,
  className = '',
}) => {
  const activeCueRef = useRef<HTMLDivElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const currentTimeMs = useLearningStore((state) => state.currentTimeMs);
  const paused = useLearningStore(state => state.playerState === 'paused');
  const reviewing = useLearningStore(state => state.review?.active);

  const isExerciseMode = mode === 'multiple-choice' || mode === 'typing';
  const hideUncompletedLyrics = isExerciseMode || subtitlesVisible === false;

  // Auto-scroll active cue into view when activeCueIndex changes
  useEffect(() => {
    const list = listContainerRef.current;
    const cue = activeCueRef.current;
    if (!list || !cue) return;
    // Only move the transcript. Scrolling the document can hide the player on mobile.
    const bounds = list.getBoundingClientRect();
    const line = cue.getBoundingClientRect();
    if (line.top < bounds.top || line.bottom > bounds.bottom) {
      const top = line.top < bounds.top ? line.top - bounds.top : line.bottom - bounds.bottom;
      list.scrollBy({ top, behavior: 'smooth' });
    }
  }, [activeCueIndex]);

  if (!cues || cues.length === 0) {
    return (
      <div className={`p-8 text-center text-slate-400 bg-slate-900/60 rounded-2xl border border-slate-800 ${className}`}>
        No subtitles available for this track.
      </div>
    );
  }

  return (
    <div
      ref={listContainerRef}
      className={`line-list w-full overflow-y-auto space-y-2 p-2 pr-3 scroll-smooth ${className}`}
      style={{ maxHeight: 'calc(100vh - 240px)' }}
    >
      {cues.map((cue) => {
        const isActive = activeCueIndex === cue.index;
        const isCompleted = completedCueIds.has(cue.id);
        const isLyricsHidden = (isExerciseMode && reviewing) || (hideUncompletedLyrics && !isCompleted);

        return (
          <div
            key={cue.id}
            aria-current={isActive || undefined}
            ref={isActive ? activeCueRef : null}
            onClick={isExerciseMode ? undefined : () => onSeekToCue(cue)}
            className={`group relative flex items-start gap-3 p-3.5 rounded-xl border transition-all ${isExerciseMode ? '' : 'cursor-pointer'} select-none ${
              isActive
                ? 'bg-indigo-950/70 border-indigo-500/80 text-white shadow-lg shadow-indigo-950/50 ring-1 ring-indigo-500/30'
                : 'bg-slate-900/60 hover:bg-slate-800/80 border-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            {/* Timestamp button indicator */}
            <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
              <span className={`text-[11px] font-mono font-medium px-2 py-0.5 rounded ${
                isActive ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-800 text-slate-400 group-hover:text-slate-200'
              }`}>
                {formatTimeMs(cue.startMs)}
              </span>
              <button
                type="button"
                className={`p-1 rounded-full transition opacity-0 group-hover:opacity-100 ${
                  isActive ? 'opacity-100 text-indigo-300' : 'text-slate-400 hover:text-white'
                }`}
                disabled={isExerciseMode}
                title="Jump to this subtitle"
              >
                <PlayIcon className="w-3 h-3" />
              </button>
            </div>

            {/* Cue display text */}
            <div className="flex-1 text-sm font-medium leading-relaxed">
              {isLyricsHidden ? (
                <span
                  className="text-slate-500 font-mono tracking-widest italic select-none text-xs flex items-center gap-1.5 py-0.5"
                  title={isExerciseMode ? "Lyrics hidden during exercise mode" : "Subtitles hidden"}
                >
                  <EyeOffIcon className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>••••••••••••</span>
                </span>
              ) : isActive ? (
                <WordHighlighter
                  lookupEnabled={paused && subtitlesVisible && !isExerciseMode}
                  cue={cue}
                  currentTimeMs={currentTimeMs}
                  wordClassName="text-slate-300 transition-colors duration-150"
                  spokenWordClassName="text-slate-100 transition-colors duration-150"
                  activeWordClassName="text-amber-300 font-bold bg-amber-500/20 px-1 py-0.5 rounded border-b border-amber-400 transition-all duration-150"
                />
              ) : (
                cue.text
              )}
            </div>

            {/* Completed badge if exercise answered */}
            {isCompleted && (
              <div className="shrink-0 p-1 bg-emerald-500/20 text-emerald-400 rounded-full border border-emerald-500/30" title="Completed exercise">
                <CheckIcon className="w-3.5 h-3.5" />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
