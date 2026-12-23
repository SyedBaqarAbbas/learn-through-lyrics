import React from 'react';
import type { SubtitleCue } from '../../types/transcript';
import { WordHighlighter } from '../transcripts/WordHighlighter';
import { useLearningStore } from '../../stores/useLearningStore';
import { PlayIcon, PauseIcon, RotateCcwIcon, ChevronLeftIcon, ChevronRightIcon, SubtitlesIcon } from '../../components/icons';

interface WatchModeProps {
  currentCue: SubtitleCue | null;
  isPlaying: boolean;
  subtitlesVisible: boolean;
  playbackSpeed: number;
  onTogglePlay: () => void;
  onToggleSubtitles: () => void;
  onReplayLine: () => void;
  onPrevLine: () => void;
  onNextLine: () => void;
  onChangeSpeed: (speed: number) => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1.0, 1.25, 1.5];

export const WatchMode: React.FC<WatchModeProps> = ({
  currentCue,
  isPlaying,
  subtitlesVisible,
  playbackSpeed,
  onTogglePlay,
  onToggleSubtitles,
  onReplayLine,
  onPrevLine,
  onNextLine,
  onChangeSpeed,
}) => {
  const currentTimeMs = useLearningStore((state) => state.currentTimeMs);

  return (
    <div className="w-full space-y-4">
      {/* Active Subtitle Display Box */}
      <div className="relative p-6 sm:p-8 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl flex flex-col items-center justify-center text-center min-h-[140px] transition-all">
        {subtitlesVisible ? (
          currentCue ? (
            <p className="text-xl sm:text-2xl font-bold leading-relaxed tracking-wide animate-in fade-in duration-150">
              <WordHighlighter
                lookupEnabled={!isPlaying}
                cue={currentCue}
                currentTimeMs={currentTimeMs}
                wordClassName="text-slate-300 transition-colors duration-150"
                spokenWordClassName="text-slate-100 font-semibold transition-colors duration-150"
                activeWordClassName="text-amber-300 font-extrabold bg-amber-500/20 px-2 py-0.5 rounded-lg border-b-2 border-amber-400 shadow-md scale-105 inline-block transition-all duration-150"
              />
            </p>
          ) : (
            <p className="text-sm text-slate-500 italic">Listening... (no subtitle at current timestamp)</p>
          )
        ) : (
          <div className="flex flex-col items-center gap-2 text-slate-500">
            <SubtitlesIcon className="w-6 h-6" />
            <p className="text-sm">Subtitles Hidden. Click toggle to view.</p>
          </div>
        )}
      </div>

      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-900/80 border border-slate-800 rounded-2xl shadow-lg text-sm text-slate-300">
        {/* Playback Navigation */}
        <div className="flex items-center gap-2">
          <button
            onClick={onTogglePlay}
            className="p-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition shadow-md cursor-pointer"
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          >
            {isPlaying ? <PauseIcon className="w-5 h-5" /> : <PlayIcon className="w-5 h-5" />}
          </button>

          <button
            onClick={onReplayLine}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
            title="Replay Current Line (R)"
          >
            <RotateCcwIcon className="w-4 h-4" />
          </button>

          <button
            onClick={onPrevLine}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
            title="Previous Subtitle (Left Arrow)"
          >
            <ChevronLeftIcon className="w-4 h-4" />
          </button>

          <button
            onClick={onNextLine}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
            title="Next Subtitle (Right Arrow)"
          >
            <ChevronRightIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Speed Selector & Subtitle Toggle */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Subtitle Toggle */}
          <button
            onClick={onToggleSubtitles}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              subtitlesVisible
                ? 'bg-indigo-950/60 border-indigo-500/50 text-indigo-300'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="Toggle Subtitles (C)"
          >
            <SubtitlesIcon className="w-4 h-4" />
            <span>{subtitlesVisible ? 'Subtitles On' : 'Subtitles Off'}</span>
          </button>

          {/* Speed Selector */}
          <div className="flex flex-wrap items-center gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
            <span className="text-[11px] text-slate-400 px-2 font-medium">Speed:</span>
            {SPEED_OPTIONS.map((speed) => (
              <button
                key={speed}
                onClick={() => onChangeSpeed(speed)}
                className={`px-2 py-1 rounded-lg text-xs font-mono font-medium transition cursor-pointer ${
                  playbackSpeed === speed
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {speed}x
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
