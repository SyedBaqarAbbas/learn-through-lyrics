import React from 'react';
import { PLAYBACK_SPEEDS } from '../../types/player';
import type { SubtitleCue } from '../../types/transcript';
import type { RepeatModeState } from '../../stores/useLearningStore';
import { RepeatIcon, RotateCcwIcon, ChevronLeftIcon, ChevronRightIcon } from '../../components/icons';

export const CUE_REPLAY_LEAD_IN_MS = 250;

interface LineRepeatControlsProps {
  currentCue: SubtitleCue | null;
  repeatState: RepeatModeState;
  allowRepeat?: boolean;
  playbackSpeed: number;
  onSetRepeatMode: (state: RepeatModeState) => void;
  onReplayLine: (leadInMs?: number) => void;
  disablePrevious?: boolean;
  disableNext?: boolean;
  onPrevLine: () => void;
  onNextLine: () => void;
  onChangeSpeed: (speed: number) => void;
  className?: string;
}

export const LineRepeatControls: React.FC<LineRepeatControlsProps> = ({
  currentCue,
  allowRepeat = true,
  repeatState,
  playbackSpeed,
  onSetRepeatMode,
  onReplayLine,
  disablePrevious,
  disableNext,
  onPrevLine,
  onNextLine,
  onChangeSpeed,
  className = '',
}) => {
  return (
    <div className={`playback-options p-4 bg-slate-900/80 border border-slate-800 rounded-2xl shadow-lg flex flex-wrap items-center justify-between gap-3 text-sm ${className}`}>
      {/* Replay Modes */}
      {allowRepeat && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5 mr-1">
            <RepeatIcon className="w-4 h-4 text-indigo-400" />
            <span>Line Repeat:</span>
          </span>

          <button
            onClick={() => onReplayLine(CUE_REPLAY_LEAD_IN_MS)}
            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <RotateCcwIcon className="w-3.5 h-3.5" />
            <span>Replay (R)</span>
          </button>

          <button
            disabled={!currentCue}
            onClick={() => onSetRepeatMode({ mode: 'once', count: 1 })}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
              repeatState.mode === 'once'
                ? 'bg-indigo-950/80 border-indigo-500 text-indigo-300 font-bold'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Repeat 1x
          </button>

          <button
            disabled={!currentCue}
            onClick={() => onSetRepeatMode({ mode: 'three', count: 3 })}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
              repeatState.mode === 'three'
                ? 'bg-indigo-950/80 border-indigo-500 text-indigo-300 font-bold'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Repeat 3x
          </button>

          <button
            disabled={!currentCue}
            onClick={() => onSetRepeatMode({ mode: 'loop', count: Infinity })}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
              repeatState.mode === 'loop'
                ? 'bg-indigo-950/80 border-indigo-500 text-indigo-300 font-bold animate-pulse'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Looping
          </button>

          {repeatState.mode !== 'off' && (
            <button
              onClick={() => onSetRepeatMode({ mode: 'off', count: 0 })}
              className="px-2.5 py-1.5 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-xl text-xs font-medium transition cursor-pointer"
            >
              Stop
            </button>
          )}
        </div>
      )}

      {/* Navigation and playback speed */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Playback speed" className="flex flex-wrap items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
          <span className="text-[11px] text-slate-400 px-1.5">Speed:</span>
          {PLAYBACK_SPEEDS.map((speed) => (
            <button
              key={speed}
              aria-pressed={playbackSpeed === speed}
              onClick={() => onChangeSpeed(speed)}
              className={`px-2 py-0.5 rounded text-xs font-mono font-medium transition cursor-pointer ${
                playbackSpeed === speed
                  ? 'bg-indigo-600 text-white font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {speed}x
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            disabled={disablePrevious}
            onClick={onPrevLine}
            className="p-2 bg-slate-800 hover:enabled:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
            title="Previous Subtitle"
          >
            <ChevronLeftIcon className="w-4 h-4" />
          </button>

          <button
            disabled={disableNext}
            onClick={onNextLine}
            className="p-2 bg-slate-800 hover:enabled:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
            title="Next Subtitle"
          >
            <ChevronRightIcon className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
