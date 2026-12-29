import { useTvDialog } from './useTvDialog';
import type { DifficultyLevel } from '../stores/useLearningStore';

interface Props {
  level: DifficultyLevel;
  mode: string;
  last: boolean;
  apply?: () => void;
  confirm: () => void;
  cancel: () => void;
}

export function RestartDialog({ level, mode, last, apply, confirm, cancel }: Props) {
  const dialog = useTvDialog(cancel);
  const name = level[0].toUpperCase() + level.slice(1);
  return <dialog ref={dialog} aria-labelledby="restart-title" aria-describedby="restart-detail" className="restart-dialog"
    onCancel={e => { e.preventDefault(); window.tvBack?.(); }}>
    <h2 id="restart-title">{apply ? `Switch ${mode} to ${name}?` : 'Restart quiz?'}</h2>
    <p id="restart-detail">{apply
      ? `Use ${name} from the next ${last ? 'round' : 'question'} in ${mode}. Keep this question, answers, points and mistakes. Restart round clears this mode’s progress and starts at question 1 with ${name}.`
      : `Start again at question 1 on ${name}. Your answers, mistakes and score for this quiz will be cleared.`}</p>
    <div data-row>
      <button onClick={() => { dialog.current?.close(); cancel(); }}>Cancel</button>
      {apply && <button onClick={() => { dialog.current?.close(); apply(); }}>{last ? 'Next round' : 'Next question'}</button>}
      <button onClick={confirm}>{apply ? 'Restart round' : 'Restart quiz'}</button>
    </div>
  </dialog>;
}
