import { scoringRule } from './scoring';

export function ScoringNote() {
  return (
    <p className="text-xs text-slate-400">
      {scoringRule}
    </p>
  );
}

export function QuizScore({ score, correctAnswers, totalAttempts }: {
  score: number;
  correctAnswers: number;
  totalAttempts: number;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 font-mono">
        <span>Score: <strong className="text-indigo-400">{score}</strong></span>
        <span>Submission Accuracy: <strong className="text-emerald-400">
          {totalAttempts ? `${Math.round(correctAnswers / totalAttempts * 100)}% (${correctAnswers}/${totalAttempts})` : '—'}
        </strong></span>
      </div>
      <ScoringNote />
    </>
  );
}
