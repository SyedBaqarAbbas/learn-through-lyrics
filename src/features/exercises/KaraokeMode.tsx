import React from 'react';
import type { SubtitleCue } from '../../types/transcript';
import { RotateCcwIcon, ChevronLeftIcon, ChevronRightIcon, PlayIcon, PauseIcon } from '../../components/icons';

interface KaraokeModeProps {
  currentCue: SubtitleCue | null;
  previousCue: SubtitleCue | null;
  nextCue: SubtitleCue | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onReplayLine: () => void;
  onPrevLine: () => void;
  onNextLine: () => void;
}

export const KaraokeMode: React.FC<KaraokeModeProps> = ({
  currentCue,
  previousCue,
  nextCue,
  isPlaying,
  onTogglePlay,
  onReplayLine,
  onPrevLine,
  onNextLine,
}) => {
  return (
    <div className="w-full space-y-6">
      {/* Main Karaoke View Container */}
      <div className="relative p-8 sm:p-12 bg-slate-900/90 border border-indigo-500/30 rounded-3xl shadow-2xl overflow-hidden flex flex-col items-center justify-center text-center gap-6 min-h-[220px]">
        {/* Glow ambient effect */}
        <div className="absolute inset-0 bg-gradient-to-b from-indigo-500/10 via-transparent to-purple-500/10 pointer-events-none" />

        {/* Previous Cue Preview */}
        {previousCue ? (
          <p className="text-sm sm:text-base font-medium text-slate-500 line-clamp-1 transition-all">
            {previousCue.text}
          </p>
        ) : (
          <p className="text-xs text-slate-600 italic">Beginning of video</p>
        )}

        {/* Active Karaoke Highlighted Line */}
        <div className="relative py-3 px-6 rounded-2xl bg-indigo-950/80 border border-indigo-500/60 shadow-xl shadow-indigo-950/60 max-w-3xl">
          {currentCue ? (
            <h2 className="text-2xl sm:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-white via-indigo-100 to-indigo-300 leading-tight tracking-wide animate-in fade-in zoom-in-95 duration-150">
              {currentCue.text}
            </h2>
          ) : (
            <p className="text-base text-slate-400 italic">Listening for next lyrics line...</p>
          )}
        </div>

        {/* Next Cue Preview */}
        {nextCue ? (
          <p className="text-sm sm:text-base font-medium text-slate-400/80 line-clamp-1 transition-all">
            {nextCue.text}
          </p>
        ) : (
          <p className="text-xs text-slate-600 italic">End of subtitles</p>
        )}
      </div>

      {/* Karaoke Action Controls */}
      <div className="flex items-center justify-center gap-3 p-4 bg-slate-900/80 border border-slate-800 rounded-2xl shadow-lg">
        <button
          onClick={onPrevLine}
          className="p-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
          title="Previous Line"
        >
          <ChevronLeftIcon className="w-5 h-5" />
        </button>

        <button
          onClick={onTogglePlay}
          className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl transition shadow-lg shadow-indigo-600/30 flex items-center gap-2 cursor-pointer"
        >
          {isPlaying ? <PauseIcon className="w-5 h-5" /> : <PlayIcon className="w-5 h-5" />}
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>

        <button
          onClick={onReplayLine}
          className="p-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
          title="Replay Current Line"
        >
          <RotateCcwIcon className="w-5 h-5" />
        </button>

        <button
          onClick={onNextLine}
          className="p-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
          title="Next Line"
        >
          <ChevronRightIcon className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
