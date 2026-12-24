import { Headphones, Pause, Play, Video } from 'lucide-react';
import type { PlayerState } from '../../types/player';
import { formatTimeMs } from '../transcripts/TranscriptView';
import type { useLessonAudio } from './lessonAudio';

export function AudioSourceControl({ audio }: { audio: ReturnType<typeof useLessonAudio> }) {
  const Icon = audio.file ? Video : Headphones;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <button type="button" onClick={audio.toggle} disabled={audio.pending}
        aria-describedby="audio-file-info"
        className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-semibold text-indigo-200 hover:bg-slate-800 focus-visible:outline-indigo-300">
        <Icon aria-hidden="true" size={16}/>
        {audio.file ? 'Video' : 'Audio only'}
      </button>
      {audio.hasFile && (
        <button type="button" onClick={audio.choose} disabled={audio.pending}
          className="py-2 text-indigo-300 underline underline-offset-4 hover:text-white">Change audio</button>
      )}
      <span id="audio-file-info" className="min-w-32 flex-1 text-left text-xs text-slate-400">
        {audio.pending ? 'Checking recording…' : audio.hasFile ? 'Local file · This session only'
          : 'Choose a matching recording from this device.'}
      </span>
      {audio.error && <p role="alert" className="w-full text-left text-amber-300">{audio.error}</p>}
    </div>
  );
}

interface PanelProps {
  filename: string;
  state: PlayerState;
  timeMs: number;
  durationMs?: number;
  toggle: () => void;
}

export function AudioPanel({ filename, state, timeMs, durationMs, toggle }: PanelProps) {
  const playing = state === 'playing' || state === 'buffering';
  const Icon = playing ? Pause : Play;
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
      <button type="button" aria-label={playing ? 'Pause audio' : 'Play audio'} onClick={toggle}
        disabled={state === 'loading'}
        className="shrink-0 rounded-full bg-indigo-600 p-3 text-white hover:bg-indigo-500 focus-visible:outline-indigo-300">
        <Icon aria-hidden="true" size={20} fill="currentColor"/>
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap justify-between gap-x-3 text-xs">
          <span className="font-semibold text-indigo-300">Audio only</span>
          <span className="font-mono text-slate-400">{formatTimeMs(timeMs)} / {durationMs ? formatTimeMs(durationMs) : '–:––'}</span>
        </div>
        <p className="mt-1 truncate text-sm font-medium" title={filename}>{filename}</p>
        <progress className="block mt-3 h-1.5 w-full accent-indigo-400" aria-label="Audio progress"
          value={durationMs ? timeMs : undefined} max={durationMs}/>
      </div>
    </div>
  );
}
