import { PlayIcon } from '../../components/icons';
import { useLearningStore } from '../../stores/useLearningStore';

export function QuizStart({ available, onPlay }: { available: boolean; onPlay: () => void }) {
  const state = useLearningStore(store => store.playerState);
  const message = !available ? 'No lines available to practice.'
    : state === 'error' ? 'Video unavailable. Try another song.'
    : state === 'loading' || state === 'unstarted' || state === 'buffering' ? 'Loading video…'
    : state === 'playing' ? 'Waiting for the first line…'
    : null;

  if (message) return <p role="status" className="text-slate-300">{message}</p>;

  return (
    <button type="button" onClick={onPlay}
      className="px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
      <PlayIcon className="w-4 h-4" />
      Play first line
    </button>
  );
}
