import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Quiz } from './Quiz';
import { practiceCues } from './practiceCues';
import { newRound, revealAnswer, submit } from './round';
import { starter } from './starter';

const cues = practiceCues(starter.tracks[0].cues, false);

function TypeExercise() {
  const [round, setRound] = useState(() => newRound('expert'));
  return <Quiz index={0} cues={cues} mode="typing" round={round} available
    onReveal={() => setRound(revealAnswer(round))}
    onAnswer={answer => setRound(submit(round, cues, 0, answer))}/>;
}

it('allows an optional reveal without a hint and requires a correct retype for just this blank', () => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  render(<TypeExercise/>);
  const input = screen.getByRole('textbox');
  const guess = (value: string) => {
    fireEvent.change(input, { target: { value } });
    fireEvent.submit(input.closest('form')!);
  };
  const reveal = { name: 'Reveal' };
  guess('I');
  guess('I');
  expect(screen.queryByRole('button', reveal)).toBeNull();
  guess('You');
  expect(screen.getByRole('heading').querySelector('strong')).toHaveTextContent('____');
  const button = screen.getByRole('button', reveal);
  button.focus();
  fireEvent.click(button);
  expect(input).toHaveFocus();
  expect(input).toHaveValue('');
  expect(screen.getByRole('heading').querySelector('strong')).toHaveTextContent('We');
  expect(screen.getByRole('status')).toHaveTextContent('Retype the word');
  guess('They');
  expect(screen.getByText(/Blank 1\/8/)).toBeVisible();
  guess('we');
  expect(screen.getByText(/Blank 2\/8/)).toBeVisible();
  expect(screen.getByRole('heading').querySelector('strong')).toHaveTextContent('____');
  expect(screen.queryByRole('button', reveal)).toBeNull();
  expect(screen.getByRole('button', { name: 'Hint' })).toBeEnabled();
  expect(input).toHaveFocus();
});
