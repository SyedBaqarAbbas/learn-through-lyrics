import { useEffect, useEffectEvent, useRef } from 'react';
import type { DifficultyLevel } from '../stores/useLearningStore';

interface Props {
  level: DifficultyLevel;
  confirm: () => void;
  cancel: () => void;
}

export function DifficultyDialog({ level, confirm, cancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dismiss = useEffectEvent(cancel);
  useEffect(() => {
    const previous = window.tvBack;
    const el = dialog.current!;
    el.showModal();
    window.tvBack = () => { el.close(); dismiss(); return true; };
    return () => { el.close(); window.tvBack = previous; };
  }, []);
  return <dialog ref={dialog} aria-labelledby="change-title" className="difficulty"
    onCancel={e => { e.preventDefault(); window.tvBack?.(); }}>
    <h2 id="change-title">Switch to {level}?</h2>
    <p>This will restart the round and clear its score and mistakes.</p>
    <div data-row>
      <button onClick={() => { dialog.current?.close(); cancel(); }}>Cancel</button>
      <button onClick={confirm}>Restart round</button>
    </div>
  </dialog>;
}
