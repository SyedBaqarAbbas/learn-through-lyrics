import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { saveProgress } from '../features/persistence/db';
import { parseCsv } from '../features/transcripts/subtitleParser';
import { useLearningStore } from '../stores/useLearningStore';
import { handleRemote } from './remote';
import { Lesson } from './Lesson';
import { usePlayback } from './usePlayback';
import type { TvProgress } from './round';

vi.mock('../features/persistence/db', () => ({ saveProgress: vi.fn() }));
vi.mock('./train.mp3?inline', () => ({ default: 'data:audio/wav;base64,' }));

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

function open(id: string, saved?: TvProgress) {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const store = useLearningStore.getState();
  store.setProject({
    id, title: id, youtubeVideoId: '', youtubeUrl: '', createdAt: '', updatedAt: '',
    tracks: [{ id, languageName: 'English', languageCode: 'en', filename: 'test.csv', format: 'csv',
      cues: parseCsv('Start,Duration,Text\n0,6,red\n6,6,blue') }],
  });
  store.setMode('multiple-choice');
  store.setPlayerState('loading');
  const view = render(<Lesson exit={vi.fn()} saved={saved}/>);
  const audio = view.container.querySelector('audio')!;
  if (!saved?.rounds?.['multiple-choice'].textOnly) fireEvent.play(audio);
  return { ...view, audio };
}

const latest = () => structuredClone(vi.mocked(saveProgress).mock.calls.at(-1)![0]) as TvProgress;
const button = (name: string) => screen.getByRole('button', { name });

function press(key: string) {
  handleRemote(new KeyboardEvent('keydown', { key, cancelable: true }));
}

it('previews separate attempts before switching and preserves the rejected Quiz choice', async () => {
  const first = open('mode-preview');
  const saved = latest();
  first.unmount();
  saved.rounds!['multiple-choice'].textOnly = saved.rounds!.typing.textOnly = true;
  const view = open('mode-preview', saved);
  fireEvent.click(button('red'));
  await screen.findByText(/Question 2\/2/);
  fireEvent.click(button('red'));
  button('blue').focus();
  act(() => {
    press('ArrowUp');
    press('ArrowRight');
  });
  expect(button('Type')).toHaveFocus();
  expect(button('Quiz')).toHaveAttribute('aria-pressed', 'true');
  expect(button('Type')).toHaveAccessibleDescription(/Quiz saved · Q2\/2 · 8 pts.*Type new · Q1\/2 · 0 pts.*separately/);
  fireEvent.click(document.activeElement!);
  const input = screen.getByPlaceholderText('Missing word');
  fireEvent.change(input, { target: { value: 'blue' } });
  fireEvent.click(button('Check'));
  input.focus();
  act(() => {
    press('ArrowUp');
    press('ArrowLeft');
  });
  expect(button('Quiz')).toHaveFocus();
  expect(button('Type')).toHaveAttribute('aria-pressed', 'true');
  expect(button('Quiz')).toHaveAccessibleDescription(/Quiz saved · Q2\/2 · 8 pts.*Type saved · Q1\/2 · 0 pts/);
  fireEvent.click(document.activeElement!);
  expect(view.container.querySelector('.exercise')).toHaveTextContent('Question 2/2');
  expect(screen.getByText('8 pts')).toBeVisible();
  expect(button('red')).toBeDisabled();
  view.unmount();
});

it('returns Up from either first-row answer to Quiz without switching modes', () => {
  const view = open('quiz-navigation');
  const progress = latest();
  const answers = view.container.querySelector('.choices')!.querySelectorAll('button');
  expect(answers).toHaveLength(2);
  for (const answer of answers) {
    answer.focus();
    expect(answer).toHaveFocus();
    press('ArrowUp');
    expect(button('Quiz')).toHaveFocus();
    press('ArrowLeft');
    expect(button('Karaoke')).toHaveFocus();
    press('ArrowRight');
    press('ArrowRight');
    expect(button('Type')).toHaveFocus();
    expect(button('Quiz')).toHaveAttribute('aria-pressed', 'true');
    expect(latest()).toEqual(progress);
  }
  view.unmount();
});

it('returns Up from Missing word to Type with the draft and attempt intact', () => {
  const view = open('type-navigation');
  fireEvent.click(button('Type'));
  fireEvent.play(view.audio);
  const input = screen.getByPlaceholderText('Missing word');
  fireEvent.change(input, { target: { value: 'green' } });
  fireEvent.click(button('Check'));
  fireEvent.change(input, { target: { value: 're' } });
  const progress = latest();
  expect(progress.totalAttempts).toBe(1);
  input.focus();
  press('ArrowUp');
  expect(button('Type')).toHaveFocus();
  expect(button('Type')).toHaveAttribute('aria-pressed', 'true');
  expect(input).toHaveValue('re');
  expect(latest()).toEqual(progress);
  view.unmount();
});

it('keeps each lesson speed with its quiz attempt when reopened', ({ onTestFinished }) => {
  const prototype = HTMLDialogElement.prototype;
  Object.assign(prototype, {
    showModal(this: HTMLDialogElement) { this.open = true; },
    close(this: HTMLDialogElement) { this.open = false; },
  });
  onTestFinished(() => {
    Reflect.deleteProperty(prototype, 'showModal');
    Reflect.deleteProperty(prototype, 'close');
  });
  const first = open('first');
  fireEvent.click(button('1×'));
  fireEvent.click(button('1.5×'));
  fireEvent.click(button('blue'));
  const fast = latest();
  expect(fast).toMatchObject({ playbackSpeed: 1.5, totalAttempts: 1 });
  first.unmount();

  const second = open('second');
  expect(second.audio.playbackRate).toBe(1);
  fireEvent.click(button('1×'));
  fireEvent.click(button('0.75×'));
  const slow = latest();
  expect(slow.playbackSpeed).toBe(0.75);
  second.unmount();

  for (const saved of [fast, slow]) {
    const resumed = open(saved.projectId, saved);
    expect(button(saved.playbackSpeed + '×')).toBeVisible();
    expect(resumed.audio.playbackRate).toBe(saved.playbackSpeed);
    expect(latest()).toMatchObject({ rounds: saved.rounds, score: saved.score, activeCueIndex: saved.activeCueIndex });
    if (saved === slow) {
      fireEvent.click(button('0.75×'));
      fireEvent.click(button('1×'));
      expect(resumed.audio.playbackRate).toBe(1);
    }
    resumed.unmount();
  }
});

it.each([undefined, 9, 1.5])('falls back to normal for missing or unavailable speed %s', saved => {
  const [cue] = parseCsv('Start,Duration,Text\n0,6,orange');
  const adapter = {
    play: vi.fn(), pause: vi.fn(), seekTo: vi.fn(), isReady: () => true,
    getDuration: () => 6, getCurrentTime: () => 0,
    getAvailablePlaybackRates: () => [0.75, 1, 1.25], setPlaybackRate: vi.fn(),
  };
  const { result } = renderHook(() => usePlayback(cue, false, false, false, saved));
  act(() => result.current.ready(adapter));
  expect(result.current.speed).toBe(1);
  expect(adapter.setPlaybackRate).toHaveBeenCalledWith(1);
  expect(result.current.speeds).toEqual([0.75, 1, 1.25]);
  act(() => result.current.selectSpeed(0.5));
  expect(adapter.setPlaybackRate).toHaveBeenCalledTimes(1);
  act(() => result.current.selectSpeed(0.75));
  expect(adapter.setPlaybackRate).toHaveBeenLastCalledWith(0.75);
});

it.each(['Quiz', 'Karaoke'])('restores the chosen Type input and focus after visiting %s', mode => {
  const view = open('colors');
  const enterType = () => {
    fireEvent.click(button('Type'));
    fireEvent.play(view.audio);
  };
  enterType();
  fireEvent.click(button('Letters'));
  fireEvent.click(button('r'));
  fireEvent.click(button(mode));
  enterType();

  const focused = document.activeElement!;
  expect([button('r'), button('e'), button('d')]).toContain(focused);
  expect(focused).toBeEnabled();
  expect(view.container.querySelector('.letter-bank b')).toHaveTextContent(/^r$/);
  fireEvent.click(focused);
  const draft = 'r' + focused.textContent;
  expect(latest().rounds?.typing).toMatchObject({ draft, assisted: true, totalAttempts: 0 });

  fireEvent.click(button('Keyboard'));
  fireEvent.click(button(mode));
  enterType();
  expect(screen.getByRole('textbox')).toHaveFocus();
  expect(screen.getByRole('textbox')).toHaveValue(draft);
  expect(latest().rounds?.typing.assisted).toBe(true);
  view.unmount();
});

it('returns Back to the library handler after restarting Type from Letters', () => {
  const back = vi.fn(() => true);
  vi.stubGlobal('tvBack', back);
  const showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
    return window.tvBack;
  });
  Object.assign(HTMLDialogElement.prototype, { showModal, close: vi.fn() });
  const view = open('letters');
  try {
    const { audio } = view;
    fireEvent.click(button('Type'));
    fireEvent.play(audio);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'green' } });
    fireEvent.click(button('Check'));
    expect(latest().totalAttempts).toBe(1);
    fireEvent.click(button('Letters'));
    expect(window.tvBack).not.toBe(back);
    fireEvent.click(button('beginner'));
    // The dialog must never capture a handler tied to the old keyed Quiz.
    expect(showModal.mock.results[0].value).toBe(back);
    act(() => { window.tvBack?.(); });
    expect(button('Keyboard')).toBeVisible();
    expect(window.tvBack).not.toBe(back);
    fireEvent.click(button('beginner'));
    fireEvent.click(button('Restart round'));
    expect(latest().totalAttempts).toBe(0);
    expect(latest().rounds?.typing.draft).toBeUndefined();
    expect(screen.getByRole('textbox')).toHaveValue('');
    act(() => { window.tvBack?.(); });
    expect(back).toHaveBeenCalledOnce();
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  }
});

it('resumes letters and Hint after Back without resubmitting the draft', () => {
  const first = open('colors');
  fireEvent.click(button('Type'));
  fireEvent.play(first.audio);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'green' } });
  fireEvent.click(button('Check'));
  fireEvent.click(button('Hint'));
  fireEvent.click(button('Letters'));
  for (let i = 0; i < 'green'.length; i++) fireEvent.click(button('Delete'));
  fireEvent.click(button('r'));
  fireEvent.click(button('e'));
  act(() => { window.tvBack?.(); });
  expect(screen.getByRole('textbox')).toHaveValue('re');
  const saved = latest();
  first.unmount();

  const resumed = open('colors', saved);
  expect(latest().rounds?.['multiple-choice']).not.toHaveProperty('draft');
  fireEvent.click(button('Type'));
  fireEvent.play(resumed.audio);
  expect(screen.getByRole('textbox')).toHaveValue('re');
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('r____');
  expect(screen.getByRole('status')).toHaveTextContent(/Previous/);
  expect(latest()).toMatchObject({ activeCueIndex: 0, score: 0, totalAttempts: 1, rounds: { typing: { assisted: true } } });
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'red' } });
  fireEvent.click(button('Check'));
  expect(latest().rounds?.typing.draft).toBeUndefined();
  expect(latest().rounds?.typing.hinted).toBeFalsy();
  const solved = latest();
  resumed.unmount();

  const next = open('colors', solved);
  fireEvent.click(button('Type'));
  fireEvent.play(next.audio);
  expect(latest().activeCueIndex).toBe(1);
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(button('Hint')).toBeEnabled();
  next.unmount();
});

it('explains Letters before use and keeps assisted points after Back without exposing the next answer', async () => {
  const first = open('colors');
  const saved = latest();
  first.unmount();
  saved.rounds!.typing.textOnly = true;
  const view = open('colors', saved);
  fireEvent.click(button('Type'));
  const letters = button('Letters');
  letters.focus();
  expect(letters).toHaveAccessibleDescription(/assisted.*earn points.*next question starts without letters/i);
  expect(screen.getByText(/revealing letters/i)).toBeVisible();
  press('ArrowLeft');
  expect(button('Hint')).toHaveFocus();
  expect(view.container.querySelector('.letter-bank')).toBeNull();
  expect(latest().rounds!.typing.assisted).toBeFalsy();

  fireEvent.click(letters);
  expect(button('d')).toHaveFocus();
  expect(latest().rounds!.typing.assisted).toBe(true);
  fireEvent.click(button('r'));
  act(() => press('Escape'));
  expect(screen.getByRole('textbox')).toHaveFocus();
  expect(screen.getByRole('textbox')).toHaveValue('r');
  expect(latest().rounds!.typing.assisted).toBe(true);
  fireEvent.click(button('Letters'));
  expect(button('Keep Letters on for later questions')).toHaveAttribute('aria-pressed', 'false');
  for (const letter of 'ed') fireEvent.click(button(letter));
  fireEvent.click(button('Check'));
  await screen.findByText(/Question 2\/2/);
  expect(screen.getByRole('textbox')).toHaveFocus();
  expect(view.container.querySelector('.letter-bank')).toBeNull();
  expect(latest().rounds!.typing).toMatchObject({ assisted: true, score: 10, totalAttempts: 1 });
  view.unmount();
});

it('keeps Letters across Type questions and missed words while clearing each draft and hint', async () => {
  const first = open('colors');
  const saved = latest();
  first.unmount();
  saved.rounds!.typing.textOnly = true;
  const view = open('colors', saved);
  fireEvent.click(button('Type'));

  for (const retry of [false, true]) {
    if (retry) fireEvent.click(button('Retry 2 missed words'));
    fireEvent.click(button('Hint'));
    fireEvent.click(button('Letters'));
    fireEvent.click(button('Keep Letters on for later questions'));
    expect(button('Keep Letters on for later questions')).toHaveAttribute('aria-pressed', 'true');
    for (const word of ['red', 'blue']) {
      const key = await screen.findByRole('button', { name: word === 'red' ? 'd' : 'b' });
      expect(key).toHaveFocus();
      expect(key).toBeEnabled();
      expect(view.container.querySelector('.letter-bank b')).toHaveTextContent(/^____$/);
      if (!retry) {
        fireEvent.click(key);
        fireEvent.click(button('Check'));
        fireEvent.click(button('Delete'));
      }
      for (const letter of word) fireEvent.click(button(letter));
      const round = latest().rounds!.typing;
      expect((retry ? round.drill : round)?.hinted).toBe(word === 'red');
      fireEvent.click(button('Check'));
    }
    await screen.findByRole('button', { name: retry ? 'Repeat review · 2 words' : 'Retry 2 missed words' });
  }
  view.unmount();
}, 10000);

it.each([false, true])('respects Keep Letters = %s when leaving a solved review before auto-advance', keep => {
  const first = open('review-letters');
  const saved = latest();
  first.unmount();
  saved.rounds!.typing.textOnly = true;
  const view = open('review-letters', saved);
  fireEvent.click(button('Type'));
  vi.useFakeTimers();
  try {
    for (const word of ['red', 'blue']) {
      for (const attempt of ['gray', word]) {
        fireEvent.change(screen.getByRole('textbox'), { target: { value: attempt } });
        fireEvent.click(button('Check'));
      }
      act(() => vi.advanceTimersByTime(450));
    }

    fireEvent.click(button('Retry 2 missed words'));
    fireEvent.click(button('Letters'));
    if (keep) fireEvent.click(button('Keep Letters on for later questions'));
    fireEvent.click(button('r'));
    // Leaving an unfinished word must preserve both the draft and its Letters.
    fireEvent.click(button('Back to results'));
    fireEvent.click(button('Resume 2 missed words'));
    expect(view.container.querySelector('.letter-bank b')).toHaveTextContent(/^r$/);
    for (const letter of 'ed') fireEvent.click(button(letter));
    fireEvent.click(button('Check'));
    expect(screen.getByRole('status')).toHaveTextContent('Correct!');
    fireEvent.click(button('Back to results'));
    fireEvent.click(button('Resume 1 missed word'));
    expect(screen.getByText('Missed word 2 of 2')).toBeVisible();
    if (keep) {
      expect(button('b')).toHaveFocus();
      expect(view.container.querySelector('.letter-bank b')).toHaveTextContent(/^____$/);
    } else {
      expect(view.container.querySelector('.letter-bank')).toBeNull();
      expect(screen.getByRole('textbox')).toHaveFocus();
    }
  } finally {
    view.unmount();
    vi.useRealTimers();
  }
});

it('keeps rapid Down and OK inside correct feedback through Quiz and missed-word review', () => {
  const first = open('remote-colors');
  const saved = latest();
  first.unmount();
  saved.rounds!['multiple-choice'].textOnly = true;
  const view = open('remote-colors', saved);
  vi.useFakeTimers();
  function ok() {
    const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    Object.defineProperty(event, 'timeStamp', { value: Date.now() });
    handleRemote(event);
    if (!event.defaultPrevented) fireEvent.click(document.activeElement!);
  }
  try {
    for (const retry of [false, true]) {
      if (retry) {
        ok();
        act(() => vi.advanceTimersByTime(450));
      }
      for (const [index, word] of ['red', 'blue'].entries()) {
        expect(document.activeElement?.matches('.choices button:enabled')).toBe(true);
        if (!retry) fireEvent.click(button(index === 0 ? 'blue' : 'red'));
        button(word).focus();
        vi.mocked(saveProgress).mockClear();
        ok();
        const feedback = screen.getByRole('status');
        expect(feedback).toHaveTextContent('Correct!');
        expect(button(word)).toBeDisabled();
        press('ArrowDown');
        expect(button('Library')).not.toHaveFocus();
        expect(view.container.querySelector('.exercise')).toContainElement(feedback);
        expect(feedback).toHaveFocus();
        ok();
        expect(saveProgress).toHaveBeenCalledTimes(1);
        const round = latest().rounds!['multiple-choice'];
        expect(round.totalAttempts).toBe(retry ? 4 : (index + 1) * 2);
        expect(retry ? round.drill : round).toMatchObject({ solved: true });
        act(() => vi.advanceTimersByTime(450));
      }
      expect(button(retry ? 'Repeat review · 2 words' : 'Retry 2 missed words')).toHaveFocus();
    }
  } finally {
    view.unmount();
    press('ArrowLeft');
    vi.useRealTimers();
  }
});
