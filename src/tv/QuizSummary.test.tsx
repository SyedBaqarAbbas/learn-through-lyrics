import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { cleanTargetWord, quizWords } from '../features/exercises/exerciseGenerator';
import { starter } from './starter';
import { newRound, reviewTargets } from './round';
import { QuizSummary } from './QuizSummary';

beforeAll(() => { HTMLElement.prototype.scrollIntoView = vi.fn(); });
afterAll(() => { Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView'); });

it('keeps the grade for an older quiz without claiming its lost answers were correct', () => {
  const round = { ...newRound(), correctAnswers: 22, totalAttempts: 29 };
  render(<QuizSummary questions={22} round={round} targets={[]} replay={vi.fn()}
    retry={vi.fn()} restart={vi.fn()} exit={vi.fn()}/>);
  expect(screen.getByText('Great Effort!')).toBeVisible();
  expect(screen.getByText('76%')).toBeVisible();
  expect(screen.getByText('Submission accuracy')).toBeVisible();
  expect(screen.getByText('Questions completed')).toBeVisible();
  expect(screen.getByText('22 of 29 submissions correct')).toBeVisible();
  expect(screen.getByText('7')).toBeVisible();
  expect(screen.getByText('Only the score and totals were saved')).toBeVisible();
  expect(screen.queryByText(/flawless/i)).toBeNull();
});

it.each(['quartz', 'hello world', 'put'])('shows unavailable before selection for imported %s', targetWord => {
  const mistakes = [{ targetWord, cueText: 'I put my bag beside the door.', incorrectOptions: ['guess'] }];
  render(<QuizSummary questions={1} round={{ ...newRound(), mistakes }}
    targets={[{ mistakeIndex: 0, questionIndex: 2, wordIndex: 1 }]}
    replay={vi.fn()} retry={vi.fn()} restart={vi.fn()} exit={vi.fn()}/>);
  expect(screen.getByText('Meaning unavailable')).toBeVisible();
  expect(screen.queryByRole('button', { name: /Meaning/ })).toBeNull();
  expect(screen.getByRole('button', { name: /Replay/ })).toHaveAccessibleDescription('Meaning unavailable');
});

it('provides an offline meaning for every starter position, including repeated articles', () => {
  const cues = starter.tracks[0].cues;
  const mistakes = cues.flatMap(cue => quizWords(cue.text).map((word, wordIndex) => ({
    cueText: cue.text, cueId: cue.id, wordIndex, targetWord: cleanTargetWord(word), incorrectOptions: ['guess'],
  })));
  const targets = reviewTargets(mistakes, cues);
  render(<QuizSummary isStarter questions={6} round={{ ...newRound(), mistakes }} targets={targets}
    replay={vi.fn()} retry={vi.fn()} restart={vi.fn()} exit={vi.fn()}/>);
  const buttons = screen.getAllByRole('button', { name: /^Meaning of/ });
  expect(buttons).toHaveLength(41);
  const meanings = buttons.map(button => {
    fireEvent.click(button);
    const meaning = screen.getByRole('status').querySelector('span')!.textContent;
    expect(meaning).toMatch(/\w+ \w+/);
    expect(meaning).not.toMatch(/unavailable/i);
    return meaning;
  });
  expect(meanings[2]).toMatch(/train/);
  expect(meanings[6]).toMatch(/sea/);
  expect(meanings[16]).toMatch(/bag/);
  expect(meanings[23]).toMatch(/flat/);
  expect(meanings[32]).toMatch(/get off/);
  expect(meanings[33]).toMatch(/distance/);
  expect(meanings[39]).toMatch(/return/);
});

it.each([
  ['«TOUJOURS!»', 'French · always, still'],
  ['DORMEZ‑VOUS', 'French · are you sleeping?'],
])('looks up the whole reviewed term %s and consumes Back once', (targetWord, meaning) => {
  const mistakes = [{ targetWord, cueText: 'Example', incorrectOptions: ['guess'] }];
  const round = { ...newRound(), mistakes, correctAnswers: 1, totalAttempts: 2 };
  const exit = vi.fn();
  render(<QuizSummary questions={1} round={round} targets={[]} replay={vi.fn()} retry={vi.fn()} restart={vi.fn()} exit={exit}/>);
  const trigger = screen.getByRole('button', { name: 'Meaning of ' + targetWord });
  expect(screen.queryByText(meaning)).toBeNull();
  trigger.focus();
  fireEvent.click(trigger);
  expect(screen.getByText(meaning)).toBeVisible();
  act(() => { expect(window.tvBack?.()).toBe(true); });
  expect(screen.queryByText(meaning)).toBeNull();
  expect(trigger).toHaveFocus();
  expect(screen.getByText('1 of 2 submissions correct')).toBeVisible();
  expect(screen.getByText('guess')).toBeVisible();
  expect(exit).not.toHaveBeenCalled();
  expect(window.tvBack).toBeUndefined();
});

it.each([
  { attempts: 6, accuracy: '100%', perfect: true },
  { attempts: 7, accuracy: '86%', perfect: false },
])('describes six completed quiz questions in $attempts submissions', ({ attempts, accuracy, perfect }) => {
  const mistakes = perfect ? [] : [
    { targetWord: 'parcel', cueText: 'The parcel arrived today.', incorrectOptions: ['letter'] },
  ];
  const round = { ...newRound(), correctAnswers: 6, totalAttempts: attempts, mistakes };
  render(<QuizSummary questions={6} round={round} targets={[]} replay={vi.fn()}
    retry={vi.fn()} restart={vi.fn()} exit={vi.fn()}/>);

  expect(screen.getByText(`6 of ${attempts} submissions correct`)).toBeVisible();
  expect(screen.getByText(accuracy)).toBeVisible();
  expect(screen.getByText('Questions completed').nextElementSibling).toHaveTextContent('6 / 6');
  expect(screen.getByText('Wrong submissions').nextElementSibling).toHaveTextContent(String(attempts - 6));
  expect(screen.queryByText(/listening/i)).toBeNull();
  if (perfect) {
    expect(screen.getByText('You filled every blank correctly on your first try.')).toBeVisible();
  } else {
    expect(screen.queryByText(/first try/i)).toBeNull();
    expect(screen.getByText('parcel')).toBeVisible();
  }
});
