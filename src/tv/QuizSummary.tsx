import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowDownUp, BookOpen, Check, CircleCheck, RotateCcw, Trophy, X } from 'lucide-react';
import { quizResult } from '../features/exercises/quizResult';
import { points, type Round } from './round';

interface Props {
  questions: number;
  round: Round;
  restart: () => void;
  exit: () => void;
}

export function QuizSummary({ questions, round, restart, exit }: Props) {
  const { totalAttempts, correctAnswers, mistakes, textOnly } = round;
  const { accuracy, title, rating, wrongAnswers } = quizResult(correctAnswers, totalAttempts, mistakes.length);
  const heading = textOnly ? (rating === 'perfect' ? 'Perfect score!' : 'Practice complete') : title;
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
        <span className="eyebrow"><Trophy/> Lesson complete{textOnly && ' · Text only'}</span>
        <h2>{heading}</h2>
        <p>{correctAnswers} of {totalAttempts} answers correct</p>
      </div>
      <dl>
        <div><dt>Score</dt><dd>{points(round)}</dd></div>
        <div><dt>Accuracy</dt><dd>{accuracy}%</dd></div>
        <div><dt>Questions</dt><dd>{questions} / {questions}</dd></div>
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
        {mistakes.map(({ targetWord, cueText, incorrectOptions, question, revealed }, i) =>
          <article key={i}>
            <div>
              <h4><Check aria-label="Correct word"/><bdi>{targetWord}</bdi></h4>
              <p dir="auto">{cueText}</p>
              {question && <small>Question {question}{revealed && ' · Answer revealed'}</small>}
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
      <h3>{textOnly ? 'Flawless practice!' : 'Flawless listening!'}</h3>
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
