import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowDownUp, BookOpen, Check, CircleCheck, ListChecks, Play, RotateCcw, Trophy, X } from 'lucide-react';
import { lookupMeaning, normalizeTerm } from '../features/transcripts/glossary';
import { quizResult } from '../features/exercises/quizResult';
import type { VideoProject } from '../types/transcript';
import { Artwork } from './Artwork';
import { credits } from './home';
import { starterMeaning } from './starter';
import { pendingReviews, points, type ReviewTarget, type Round } from './round';

interface Props {
  project?: VideoProject;
  typing?: boolean;
  canReplay?: boolean;
  isStarter?: boolean;
  questions: number;
  round: Round;
  targets: ReviewTarget[];
  replay: (target: ReviewTarget) => void;
  retry: () => void;
  focusIndex?: number;
  restart: () => void;
  exit: () => void;
}

export function QuizSummary({ project, isStarter, typing, questions, round, canReplay = !round.textOnly, targets, replay, retry, focusIndex, restart, exit }: Props) {
  const { totalAttempts, correctAnswers, mistakes, drill } = round;
  const textOnly = round.textOnly || round.practicedSilently;
  const method = round.submissionMode ?? (typing ? 'typing' : 'multiple-choice');
  const pending = pendingReviews(round, targets.length);
  const reviewTitle = pending ? `Words to revise (${pending})`
    : targets.length ? 'Review complete' : 'Review';
  const actionLabel = pending
    ? `${drill ? 'Resume' : 'Retry'} ${pending} missed ${pending === 1 ? 'word' : 'words'}`
    : `Repeat review · ${targets.length} ${targets.length === 1 ? 'word' : 'words'}`;
  const { accuracy, title, rating, wrongAnswers } = quizResult(correctAnswers, totalAttempts, mistakes.length);
  const assisted = round.assisted || mistakes.some(mistake => mistake.revealed);
  const heading = assisted || textOnly ? 'Practice complete' : title;
  const review = useRef<HTMLDivElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const [scrollable, setScrollable] = useState(false);
  const byMistake = new Map(targets.map(target => [target.mistakeIndex, target]));

  useLayoutEffect(() => {
    const list = review.current;
    const overflows = !!list && list.scrollHeight > list.clientHeight;
    setScrollable(overflows);
    const row = list?.children[focusIndex ?? 0];
    const focusReview = focusIndex !== undefined || (overflows && mistakes.length > 1);
    const action = focusReview && row?.querySelector<HTMLElement>('button, [data-scroll]');
    (action || again.current)?.focus();
  }, [mistakes, focusIndex]);

  const [lookup, setLookup] = useState<{ index: number; trigger: HTMLButtonElement }>();
  const word = lookup && mistakes[lookup.index]?.targetWord;
  const meanings = mistakes.map(({ targetWord }, i) => {
    const target = byMistake.get(i);
    return isStarter && target
      ? starterMeaning(target.questionIndex, target.wordIndex)
      : lookupMeaning(normalizeTerm(targetWord));
  });
  useLayoutEffect(() => {
    if (!lookup) return;
    const previous = window.tvBack;
    window.tvBack = () => {
      setLookup(undefined);
      lookup.trigger.focus();
      return true;
    };
    return () => { window.tvBack = previous; };
  }, [lookup]);

  return <section className="summary">
    <div className="result">
      <div className="record">
        {project && <Artwork videoId={project.youtubeVideoId}/>}
        <div>
          {project && <h1 dir="auto">{credits(project).title}</h1>}
          <p>{method === 'mixed' ? 'Mixed practice · Multiple Choice and Typing'
            : method === 'typing' ? 'Typing practice' : 'Word recognition'}</p>
        </div>
      </div>
      <span className="eyebrow"><Trophy/> Lesson complete{assisted && " · Assisted"}{textOnly && ' · Text only'}</span>
      <h2>{heading}</h2>
      <dl>
        <div><dt>Score</dt><dd>{points(round)}</dd></div>
        <div><dt>Submission accuracy</dt><dd>{accuracy}%</dd></div>
        <div><dt>Questions completed</dt><dd>{questions} / {questions}</dd></div>
        <div><dt>Wrong submissions</dt><dd>{wrongAnswers}</dd></div>
      </dl>
      <p>{correctAnswers} of {totalAttempts} submissions correct</p>
    </div>
    <div className="review-title">
      {lookup && word ? <div className="review-meaning" role="status">
        <strong><bdi>{word}</bdi></strong>
        <span>{meanings[lookup.index]}</span>
      </div> : <h3><BookOpen/> {reviewTitle}</h3>}
      {drill && <span><Check/> Practiced {drill.index} of {drill.total}</span>}
      {scrollable && <span><ArrowDownUp/> Scroll</span>}
    </div>
    {mistakes.length ? <div ref={review} role="region" aria-label="Missed words" className="review">
      {mistakes.map(({ targetWord, cueText, incorrectOptions, question, revealed }, i) => {
        const target = byMistake.get(i);
        const unavailableId = meanings[i] ? undefined : `meaning-unavailable-${i}`;
        return <article key={i} data-row onFocus={e => e.currentTarget.scrollIntoView({ block: 'nearest' })}>
          <div>
            <h4><Check aria-label="Correct word"/><bdi>{targetWord}</bdi></h4>
            <p dir="auto">{cueText}</p>
            {question && <small>Question {question}{revealed && ' · Answer revealed'}</small>}
          </div>
          <div className="guesses">
            <span>{incorrectOptions.length} incorrect {incorrectOptions.length === 1 ? 'answer' : 'answers'}</span>
            {incorrectOptions.map(option => <s key={option}><X/><bdi>{option}</bdi></s>)}
          </div>
          {!canReplay ? <span/> : target ? <button aria-describedby={unavailableId} onClick={() => replay(target)}
            aria-label={'Replay phrase for ' + targetWord + (question ? ', question ' + question : '')}>
            <Play/> Replay phrase
          </button> : <span aria-describedby={unavailableId} tabIndex={-1} data-scroll>Replay unavailable</span>}
          {unavailableId ? <span id={unavailableId} data-scroll={!canReplay || undefined} tabIndex={canReplay ? undefined : -1}>Meaning unavailable</span> :
          <button aria-label={`Meaning of ${targetWord}`} aria-expanded={lookup?.index === i}
            onClick={event => setLookup(lookup?.index === i ? undefined : { index: i, trigger: event.currentTarget })}
            onBlur={() => setLookup(undefined)}>
            {lookup?.index === i ? 'Hide meaning' : 'Meaning'}
          </button>}
        </article>;
      })}
    </div> : rating === 'perfect' ? <div className="review-message">
      <CircleCheck/>
      <h3>All submissions correct</h3>
      <p>{assisted ? 'You completed the blanks with help.' : 'You filled every blank correctly on your first try.'}</p>
    </div> : <div className="review-message">
      <h3>Only the score and totals were saved</h3>
      <p>Play again to see each missed word, the full line and your answers.</p>
    </div>}
    <div className="result-actions" data-row>
      {targets.length > 0 && <button ref={again} data-resume onClick={retry}>
        <ListChecks/> {actionLabel}
      </button>}
      <button ref={targets.length ? undefined : again} onClick={restart}>
        <RotateCcw/> Practice again · {questions === 1 ? '1 question' : 'All ' + questions + ' questions'}
      </button>
      <button onClick={exit}>Done</button>
    </div>
  </section>;
}
