import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowDownUp, BookOpen, Check, CircleCheck, RotateCcw, Trophy, X } from 'lucide-react';
import { quizResult } from '../features/exercises/quizResult';
import { useLearningStore } from '../stores/useLearningStore';

interface Props {
  lines: number;
  restart: () => void;
  exit: () => void;
}

export function QuizSummary({ lines, restart, exit }: Props) {
  const { score, totalAttempts, correctAnswers, mistakes } = useLearningStore();
  const { accuracy, title, rating, wrongAnswers } = quizResult(correctAnswers, totalAttempts, mistakes.length);
  const review = useRef<HTMLDivElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const [scrollable, setScrollable] = useState(false);

  useLayoutEffect(() => {
    const list = review.current;
    const overflows = !!list && list.scrollHeight > list.clientHeight;
    setScrollable(overflows);
    if (overflows) list.focus();
    else again.current?.focus();
  }, [mistakes]);

  return <section className="summary">
    <div className="result">
      <div>
        <span className="eyebrow"><Trophy/> Lesson complete</span>
        <h2>{title}</h2>
      </div>
      <dl>
        <div><dt>Score</dt><dd>{score}</dd></div>
        <div><dt>Accuracy</dt><dd>{accuracy}%</dd></div>
        <div><dt>Lines mastered</dt><dd>{lines} / {lines}</dd></div>
        <div><dt>Wrong answers</dt><dd>{wrongAnswers}</dd></div>
      </dl>
    </div>
    <div className="review-title">
      <h3><BookOpen/> Words to revise{mistakes.length > 0 && ` (${mistakes.length})`}</h3>
      {scrollable && <span><ArrowDownUp/> Scroll</span>}
    </div>
    {mistakes.length ? <div className="review-row" data-row>
      <div ref={review} tabIndex={-1} data-scroll={scrollable || undefined}
        role="region" aria-label="Missed words" className="review">
        {mistakes.map(({ targetWord, cueText, incorrectOptions }, i) =>
          <article key={i}>
            <div>
              <h4><Check aria-label="Correct word"/><bdi>{targetWord}</bdi></h4>
              <p dir="auto">{cueText}</p>
            </div>
            <div>
              <span>{incorrectOptions.length} incorrect {incorrectOptions.length === 1 ? 'answer' : 'answers'}</span>
              <div className="guesses">
                {incorrectOptions.map(option => <s key={option}><X/><bdi>{option}</bdi></s>)}
              </div>
            </div>
          </article>
        )}
      </div>
    </div> : rating === 'perfect' ? <div className="review-message">
      <CircleCheck/>
      <h3>Flawless listening!</h3>
      <p>You got every word right on your first try.</p>
    </div> : <div className="review-message">
      <h3>Only the score and totals were saved</h3>
      <p>Play again to see each missed word, the full line and your answers.</p>
    </div>}
    <div className="result-actions" data-row>
      <button ref={again} onClick={restart}><RotateCcw/> Practice again</button>
      <button onClick={exit}>Done</button>
    </div>
  </section>;
}
