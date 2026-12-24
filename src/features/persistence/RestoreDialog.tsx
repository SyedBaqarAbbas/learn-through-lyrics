import { useLayoutEffect, useRef } from 'react';
import { completedPractice, exercisePosition } from './webProgress';
import type { VideoProject } from '../../types/transcript';
import { progressSchema, type SavedProjectProgress } from './db';

export interface Snapshot {
  project: VideoProject;
  progress?: SavedProjectProgress;
}

function describeAttempt({ project, progress }: Snapshot) {
  if (!progress) return 'No saved progress';
  const parsed = progressSchema.safeParse(progress);
  if (!parsed.success) return 'Unreadable progress';
  const { difficulty, mode, score } = parsed.data;
  const { completed, total, partial } = exercisePosition(project, parsed.data);
  const complete = total > 0 && completed.size === total;
  const practice = complete ? completedPractice(parsed.data) : mode.replace('-', ' ');
  const status = complete ? 'Complete' : `${completed.size} of ${total} lines done`;
  const blank = partial ? ` · Blank ${partial.activeBlankIndex + 1}` : '';
  return `${difficulty} · ${practice} · ${status}${blank} · Score ${score}`;
}

interface RestoreDialogProps {
  local: Snapshot;
  backup: Snapshot;
  onCancel: () => void;
  onRestore: (choice: 'both' | 'replace') => void;
}

export function RestoreDialog({ local, backup, onCancel, onRestore }: RestoreDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="restore-title" onCancel={onCancel}
      onKeyDown={event => event.stopPropagation()}
      className="m-auto w-full max-w-md rounded-2xl bg-slate-900 p-6 text-slate-100 backdrop:bg-slate-950/80">
      <h2 id="restore-title" className="text-lg font-bold">This lesson is already saved</h2>
      <p className="mt-2 break-words">{local.project.title || local.project.youtubeVideoId}</p>
      <div className="my-4 space-y-3 text-sm text-slate-300">
        <p><strong>Local progress</strong><br />{describeAttempt(local)}</p>
        <p><strong>Backup progress</strong><br />{describeAttempt(backup)}</p>
        <p>Replacing the local lesson permanently removes its current progress.</p>
      </div>
      <div className="flex flex-wrap gap-3 text-sm font-semibold">
        <button className="rounded-xl bg-indigo-600 px-4 py-2 hover:bg-indigo-500" onClick={() => onRestore('both')}>Keep both</button>
        <button className="px-2 py-2 text-red-300 hover:text-red-200" onClick={() => onRestore('replace')}>Replace local</button>
        <button className="px-2 py-2" onClick={onCancel}>Cancel</button>
      </div>
    </dialog>
  );
}
