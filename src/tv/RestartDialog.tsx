import { useEffect, useEffectEvent, useRef } from 'react';
import type { DifficultyLevel } from '../stores/useLearningStore';

interface Props {
  level?: DifficultyLevel;
  confirm: () => void;
  cancel: () => void;
}

export function RestartDialog({ level, confirm, cancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dismiss = useEffectEvent(cancel);
  useEffect(() => {
    const previous = window.tvBack;
    const el = dialog.current!;
    el.showModal();
    window.tvBack = () => { el.close(); dismiss(); return true; };
    return () => { el.close(); window.tvBack = previous; };
  }, []);
  return <dialog ref={dialog} aria-labelledby="restart-title" aria-describedby="restart-detail" className="restart-dialog"
    onCancel={e => { e.preventDefault(); window.tvBack?.(); }}>
    <h2 id="restart-title">{level ? `Switch to ${level}?` : 'Restart quiz?'}</h2>
    <p id="restart-detail">{level
      ? 'This will restart the round and clear its score and mistakes.'
      : 'Start again at question 1 with the same difficulty. Your answers, mistakes and score for this quiz will be cleared.'}</p>
    <div data-row>
      <button onClick={() => { dialog.current?.close(); cancel(); }}>Cancel</button>
      <button onClick={confirm}>{level ? 'Restart round' : 'Restart quiz'}</button>
    </div>
  </dialog>;
}
