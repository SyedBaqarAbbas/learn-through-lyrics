import { Headphones, Pause, Play, Video, VideoOff } from 'lucide-react';
import type { PlayerState } from '../../types/player';
import { formatTimeMs } from '../transcripts/TranscriptView';
import type { useLessonAudio } from './lessonAudio';
import './audioPanel.css';

interface SourceProps {
  audio: ReturnType<typeof useLessonAudio>;
  noVideo: boolean;
  onToggleVideo: () => void;
}

export function AudioSourceControl({ audio, noVideo, onToggleVideo }: SourceProps) {
  const Icon = noVideo ? Video : VideoOff;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <button type="button" onClick={onToggleVideo} disabled={audio.pending}
        aria-describedby={noVideo ? undefined : 'audio-file-info'}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-semibold text-indigo-200 hover:bg-slate-800 focus-visible:outline-indigo-300">
        <Icon aria-hidden="true" size={16}/>
        {noVideo ? 'Video' : 'No video'}
      </button>
      {noVideo && (
        <button type="button" onClick={audio.choose} disabled={audio.pending} aria-describedby="audio-file-info"
          className="inline-flex items-center gap-2 py-2 font-semibold text-indigo-300 underline underline-offset-4 hover:text-white">
          <Headphones aria-hidden="true" size={16}/>
          {audio.file ? 'Change audio' : 'Open audio file'}
        </button>
      )}
      <span id="audio-file-info" className="min-w-32 flex-1 text-left text-xs text-slate-400">
        {audio.pending ? 'Checking recording…' : audio.file ? 'Local file · This session only'
          : noVideo ? 'Choose a matching recording. It stays on this device.'
            : audio.hasFile ? 'Use your recording from this session.' : 'Practice silently or use a local recording.'}
      </span>
      {noVideo && audio.error && <p role="alert" className="w-full text-left text-amber-300">{audio.error}</p>}
    </div>
  );
}

// Decorative playback status only. No access to the audio stream.
function PlaybackBars({ playing = false }: { playing?: boolean }) {
  return (
    <span aria-hidden="true" data-playing={playing} className="lesson-playback-bars">
      {[5, 11, 18, 9, 14, 22, 12, 16, 8, 13, 5].map((height, index) =>
        <span key={index} style={{ height, animationDelay: `-${index * 137}ms` }} />)}
    </span>
  );
}

interface PanelProps {
  filename: string;
  state: PlayerState;
  timeMs: number;
  durationMs?: number;
  toggle: () => void;
}

export function AudioPanel(props: PanelProps | { state?: never }) {
  if (!props.state) return (
    <div role="status" className="flex items-center gap-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
      <PlaybackBars/>
      <div>
        <p className="font-semibold text-indigo-300">Video off</p>
        <p className="mt-1 text-sm text-slate-300">YouTube playback has stopped. You can keep practicing in silence.</p>
      </div>
    </div>
  );

  const { filename, state, timeMs, durationMs, toggle } = props;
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
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs">
          <span className="inline-flex items-center gap-2 font-semibold text-indigo-300">
            <PlaybackBars playing={state === 'playing'}/> Audio only
          </span>
          <span className="font-mono text-slate-400">{formatTimeMs(timeMs)} / {durationMs ? formatTimeMs(durationMs) : '–:––'}</span>
        </div>
        <p className="mt-1 truncate text-sm font-medium" title={filename}>{filename}</p>
        <progress className="block mt-3 h-1.5 w-full accent-indigo-400" aria-label="Audio progress"
          value={durationMs ? timeMs : undefined} max={durationMs}/>
      </div>
    </div>
  );
}
