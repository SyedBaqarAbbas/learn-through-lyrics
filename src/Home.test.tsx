import { act, render, screen, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { prepareQuizCues } from './features/exercises/exerciseGenerator';
import { QUIZ_VERSION } from './features/persistence/webProgress';
import { App } from './App';
import { TvApp } from './tv/main';
import { starter } from './tv/starter';
import { getAllProjects, getProgress, saveProgress } from './features/persistence/db';
import { useLearningStore } from './stores/useLearningStore';

vi.mock('react-dom/client', async importOriginal => ({
  ...await importOriginal<typeof import('react-dom/client')>(),
  createRoot: vi.fn(() => ({ render: vi.fn() })),
}));
vi.mock('./features/video/YouTubePlayer', () => ({ YouTubePlayer: () => null }));
vi.mock('./tv/Lesson', () => ({ Lesson: () => null }));
vi.mock('./features/persistence/db', { spy: true });

function library(unreadable = new Set<string>()) {
  useLearningStore.getState().setProject(null);
  vi.mocked(saveProgress).mockClear().mockResolvedValue(undefined);
  const projects = ['done', 'older', 'recent'].map(id => ({
    ...starter, id, title: 'YouTube Video (abcdefghijk)', youtubeVideoId: 'abcdefghijk',
    tracks: [{ ...starter.tracks[0], filename: id + '.csv' }],
  }));
  const questions = prepareQuizCues(starter.tracks[0].cues);
  vi.mocked(getAllProjects).mockResolvedValue(projects);
  vi.mocked(getProgress).mockImplementation(async id => {
    if (unreadable.has(id)) throw new Error('Progress read failed');
    if (id === starter.id) return;
    return {
      projectId: id, quizVersion: QUIZ_VERSION, mode: 'typing', difficulty: 'expert', currentTimeMs: 0, activeCueIndex: -1,
      score: 0, totalAttempts: 1, correctAnswers: 0,
      mistakes: [{ targetWord: 'train', cueText: 'train', incorrectOptions: ['rain'] }],
      completedCueIds: id === 'done' ? questions.map(c => c.id) : [questions[0].id],
      partialAnswer: { cueId: questions[1].id, activeBlankIndex: 1, disabledOptions: [] },
      updatedAt: '2026-01-0' + (id === 'done' ? 3 : id === 'recent' ? 2 : 1),
    };
  });
}

test('empty Home keeps web search and the focused TV starter', async () => {
  window.scrollTo = vi.fn();
  vi.mocked(getAllProjects).mockResolvedValue([]);
  vi.mocked(getProgress).mockResolvedValue(undefined);
  const web = render(<App/>);
  expect(await screen.findByRole('button', { name: /Try a starter lesson/ })).toBeVisible();
  expect(screen.getByRole('searchbox')).toBeVisible();
  expect(screen.queryByRole('button', { name: /^Continue/ })).toBeNull();
  web.unmount();
  render(<TvApp/>);
  expect(screen.getByRole('button', { name: 'Open lesson' })).toHaveFocus();
  expect(screen.getByText('The Last Train')).toBeVisible();
});

beforeEach(mockStarterStorage);
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function mockStarterDialog(container: HTMLElement) {
  // jsdom lacks the native modal methods.
  const dialog = container.querySelector('dialog')!;
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; fireEvent(dialog, new Event('close')); };
  return dialog;
}

async function starterHome() {
  vi.mocked(getAllProjects).mockResolvedValue([]);
  vi.mocked(saveProgress).mockClear();
  const { container, unmount } = render(<App/>);
  const start = await screen.findByRole('button', { name: /Try a starter lesson/ });
  const dialog = mockStarterDialog(container);
  return { start, dialog, unmount };
}

async function openStarter() {
  const { start, dialog, unmount } = await starterHome();
  fireEvent.click(start);
  expect(screen.getByText('We caught the last ____ to the sea.')).toBeVisible();
  return { start, dialog, unmount };
}

function missFirstAnswer(dialog: HTMLDialogElement) {
  const wrong = screen.getAllByRole('button').find(button =>
    dialog.contains(button) && !['train', 'Choose a song'].includes(button.textContent!))!;
  fireEvent.click(wrong);
  expect(wrong).toBeDisabled();
  expect(screen.getByText('Try another word.')).toBeVisible();
}

test('the guide opens the starter once and keeps the app path on reload', async () => {
  const previous = location.href;
  history.replaceState(null, '', '/learn-through-lyrics/app/?lang=en#starter');
  const show = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
  const original = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = show;
  try {
    vi.mocked(getAllProjects).mockResolvedValue([]);
    const first = render(<App/>);
    expect(await screen.findByRole('dialog', { name: 'Starter lesson' })).toBeVisible();
    expect(location.pathname + location.search + location.hash).toBe('/learn-through-lyrics/app/?lang=en');
    first.unmount();
    await starterHome();
    expect(show).toHaveBeenCalledTimes(1);
  } finally {
    HTMLDialogElement.prototype.showModal = original;
    history.replaceState(null, '', previous);
  }
});

test('starter confirms once, cancels on close and confirms the final correction before recap', async () => {
  const { dialog, start } = await openStarter();
  vi.useFakeTimers();
  const lesson = within(dialog);
  const answer = (name: string) => lesson.getByRole('button', { name });
  const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  const train = answer('train');
  train.focus();
  fireEvent.click(train);
  expect(lesson.getByText('Correct!').closest('[aria-live="polite"]'))
    .toHaveTextContent('We caught the last train to the sea.');
  expect(train).toHaveFocus();
  advance(300);
  fireEvent.click(answer('Choose a song'));
  fireEvent.click(start);
  fireEvent.click(answer('train'));
  fireEvent.click(answer('train'));
  fireEvent.click(lesson.getAllByRole('button').find(button => button.textContent !== 'train')!);
  advance(500);
  expect(lesson.getByText('Correct!')).toBeVisible();
  advance(500);
  expect(lesson.getByText('The ____ was pink above the trees.')).toBeVisible();
  expect(fireEvent.keyDown(document.activeElement!, { key: 'Enter', repeat: true })).toBe(false);
  fireEvent.click(answer('sea'));
  fireEvent.click(answer('sky'));
  expect(lesson.getByText('Corrected!').closest('[aria-live="polite"]'))
    .toHaveTextContent('The sky was pink above the trees.');
  expect(lesson.queryByText('Starter complete!')).toBeNull();
  fireEvent.click(answer('sky'));
  advance(1000);
  expect(lesson.getByText('1 of 2 correct on the first try · 1 corrected')).toBeVisible();
  expect(lesson.getByRole('button', { name: /Continue English practice/ })).toHaveFocus();
});

function answerStarter(name: string) {
  vi.useFakeTimers();
  try {
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
    act(() => { vi.advanceTimersByTime(1000); });
  } finally {
    vi.useRealTimers();
  }
}

test('the opening starter hides the answer in the heading and restores the title in the recap', async () => {
  const { dialog } = await openStarter();
  const sentence = starter.tracks[0].cues[0].text;
  expect(screen.getByText(sentence.replace('train', '____'))).toBeVisible();
  expect(screen.getByRole('heading', { level: 2, name: 'Starter lesson' })).toBeVisible();
  expect(dialog).not.toHaveAccessibleName(/train/i);
  answerStarter('train');
  answerStarter('sky');
  expect(dialog).toHaveAccessibleName(starter.title);
  expect(screen.getByRole('heading', { name: starter.title })).toBeVisible();
  expect(screen.getByText(sentence)).toBeVisible();
});

test('starter recap compares only the first wrong choice on corrected questions', async () => {
  const { dialog } = await openStarter();
  const lesson = within(dialog);
  fireEvent.click(lesson.getByRole('button', { name: 'back' }));
  fireEvent.click(lesson.getByRole('button', { name: 'Show clue' }));
  answerStarter('train');
  answerStarter('sky');

  expect(lesson.getByText('1 of 2 correct on the first try · 1 corrected')).toBeVisible();
  expect(lesson.getByText('1 word to review')).toBeVisible();
  const [first, second] = lesson.getAllByRole('listitem');
  expect(first).toHaveTextContent('Your first choice: back');
  expect(first).toHaveTextContent('Correct answer: train');
  expect(first).toHaveTextContent(/catch a train.*get on it in time/i);
  expect(second).toHaveTextContent('The sky was pink above the trees.');
  expect(second).not.toHaveTextContent('Your first choice');
});

test('a vocabulary clue keeps the starter question open for another guess', async () => {
  await openStarter();
  answerStarter('train');
  expect(screen.queryByRole('button', { name: 'Show clue' })).toBeNull();
  const sea = screen.getByRole('button', { name: 'sea' });
  fireEvent.click(sea);
  const clue = screen.getByRole('button', { name: 'Show clue' });
  expect(clue).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(clue);
  expect(screen.getByText(/look up/i)).not.toHaveTextContent(/sky/i);
  expect(screen.getByText('The ____ was pink above the trees.')).toBeVisible();
  expect(sea).toBeDisabled();
  answerStarter('sky');
  expect(screen.getByText('Starter complete!')).toBeVisible();
  expect(screen.queryByText(/look up/i)).toBeNull();
  expect(saveProgress).not.toHaveBeenCalled();
});

function mockStarterStorage() {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
}

test('Home reload keeps starter review alongside a completed Typing lesson', async () => {
  const first = await openStarter();
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  answerStarter('train');
  click('sea');
  click('Show clue');
  answerStarter('sky');
  expect(within(first.dialog).getByText('Starter complete!')).toBeVisible();
  expect(within(first.dialog).getByText('1 of 2 correct on the first try · 1 corrected')).toBeVisible();
  expect(within(first.dialog).getByText('1 word to review')).toBeVisible();
  click('Back to Home');
  first.unmount();

  // The saved library now includes a completed full Typing quiz.
  library();
  const { container } = render(<App/>);
  const recent = await screen.findByRole('button', { name: /^Open done.csv/ });
  expect(screen.getByRole('button', { name: /Try a starter lesson/ }))
    .toHaveTextContent('Starter complete · 1 corrected · 1 word to review');
  const dialog = mockStarterDialog(container);
  click('Review missed words (1)');
  expect(screen.getByText('The ____ was pink above the trees.')).toBeVisible();
  answerStarter('sky');
  expect(screen.getByText('Review complete!')).toBeVisible();
  expect(within(dialog).getByText('0 words to review')).toBeVisible();
  click('Back to Home');
  expect(screen.getByRole('button', { name: /Try a starter lesson/ }))
    .toHaveTextContent('Starter complete · 1 corrected · 0 words to review · Reviewed');
  expect(recent).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /Continue English practice/ }));
  expect(within(dialog).getByText('I put my ____ beside the door.')).toBeVisible();
});

test('saved review and Home continue into unused English sets until only repeats remain', async () => {
  const more = /Continue English practice · 2 more questions/;
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const first = await openStarter();
  answerStarter('train');
  click('sea');
  answerStarter('sky');
  click('Back to Home');
  first.unmount();

  const reopened = await starterHome();
  click('Review missed words (1)');
  answerStarter('sky');
  const review = within(reopened.dialog);
  expect(review.getByText('Review complete!')).toBeVisible();
  fireEvent.click(review.getByRole('button', { name: more }));
  answerStarter('bag');
  answerStarter('map');
  click('Back to Home');
  expect(screen.getByRole('button', { name: more })).toBeVisible();
  reopened.unmount();

  const resumed = await starterHome();
  click(more);
  answerStarter('stop');
  answerStarter('walked');
  click('Back to Home');
  expect(screen.queryByRole('button', { name: /Continue English practice/ })).toBeNull();
  click('Review again · 1 previously missed word');
  answerStarter('sky');
  const recap = within(resumed.dialog);
  expect(recap.queryByRole('button', { name: /Continue English practice/ })).toBeNull();
  fireEvent.click(recap.getByRole('button', { name: 'Review again · 1 previously missed word' }));
  expect(recap.getByRole('button', { name: 'sky' })).toBeVisible();
  answerStarter('sky');
  click('Back to Home');
  click('Repeat English practice');
  answerStarter('bag');
  answerStarter('map');
  expect(recap.queryByRole('button', { name: /Continue English practice/ })).toBeNull();
  click('Repeat next set');
  expect(recap.getByRole('button', { name: 'stop' })).toBeVisible();
});

test('Home preserves starter mistakes through extra practice and review until a perfect replay', async () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const first = await openStarter();
  answerStarter('train');
  const choices = () => within(screen.getByRole('button', { name: 'sky' }).parentElement!)
    .getAllByRole('button').map(button => button.textContent);
  const original = choices();
  click('sea');
  answerStarter('sky');
  expect(screen.getByText('1 of 2 correct on the first try · 1 corrected')).toBeVisible();
  fireEvent.click(within(first.dialog).getByRole('button', { name: /Continue English practice/ }));
  answerStarter('bag');
  answerStarter('map');
  click('Back to Home');
  expect(first.start).toHaveTextContent('1 additional practice round complete');
  first.unmount();

  const reopened = await starterHome();
  expect(reopened.start).toHaveTextContent('Starter complete · 1 corrected · 1 word to review');
  expect(reopened.start).toHaveTextContent('1 additional practice round complete');
  click('Review missed words (1)');
  expect(screen.getByText(/Question 1 of 1/)).toBeVisible();
  expect(screen.getByText('The ____ was pink above the trees.')).toBeVisible();
  const retry = choices();
  expect(retry.indexOf('sky')).not.toBe(original.indexOf('sky'));
  expect([...retry].sort()).toEqual([...original].sort());
  click('sea');
  expect(choices()).toEqual(retry);
  click('Show clue');
  expect(choices()).toEqual(retry);
  expect(screen.getByRole('note')).toHaveTextContent(/look up/i);
  expect(screen.getByRole('button', { name: 'sea' })).toBeDisabled();
  answerStarter('sky');
  expect(screen.getByText('Review complete!')).toBeVisible();
  click('Choose a song');
  reopened.unmount();

  const reviewed = await starterHome();
  expect(reviewed.start).toHaveTextContent('Starter complete · 1 corrected · 0 words to review · Reviewed');
  expect(reviewed.start).toHaveTextContent('1 additional practice round complete');
  fireEvent.click(reviewed.start);
  answerStarter('train');
  answerStarter('sky');
  expect(screen.getByText('2 of 2 correct on the first try · 0 corrected')).toBeVisible();
  click('Choose a song');
  expect(reviewed.start).toHaveTextContent('Starter complete · 0 corrected · 0 words to review');
  expect(reviewed.start).toHaveTextContent('1 additional practice round complete');
  expect(screen.queryByRole('button', { name: 'Review missed words (1)' })).toBeNull();
});

test.each([false, true])('continue beginner English practice after starter (corrected answer: %s)', async correctMistake => {
  const { start, dialog } = await openStarter();
  if (correctMistake) missFirstAnswer(dialog);
  answerStarter('train');
  answerStarter('sky');
  expect(screen.getByText('Starter complete!')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Choose a song' })).toBeVisible();
  fireEvent.click(within(dialog).getByRole('button', { name: /Continue English practice/ }));
  expect(screen.getByText('I put my ____ beside the door.')).toBeVisible();
  answerStarter('bag');
  expect(start).not.toHaveTextContent('additional practice');
  expect(screen.getByText('You spread a ____ across the floor.')).toBeVisible();
  answerStarter('map');
  expect(screen.getByText('Practice complete!')).toBeVisible();
  expect(start).toHaveTextContent('1 additional practice round complete');
  expect(screen.getByText('2 of 2 correct on the first try · 0 corrected')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Choose a song' }));
  fireEvent.click(start);
  expect(screen.getByText('We caught the last ____ to the sea.')).toBeVisible();
  expect(saveProgress).not.toHaveBeenCalled();
});

test('a practice-only correction survives a perfect starter replay and clears on review', async () => {
  const first = await openStarter();
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  answerStarter('train');
  answerStarter('sky');
  fireEvent.click(within(first.dialog).getByRole('button', { name: /Continue English practice/ }));
  const options = within(screen.getByRole('button', { name: 'bag' }).parentElement!).getAllByRole('button');
  options.filter(button => button.textContent !== 'bag').slice(0, 2).forEach(button => fireEvent.click(button));
  answerStarter('bag');
  answerStarter('map');
  expect(screen.getByText('1 of 2 correct on the first try · 1 corrected')).toBeVisible();
  fireEvent.click(within(first.dialog).getByRole('button', { name: 'Review missed words (1)' }));
  expect(screen.getByText(/Question 1 of 1/)).toBeVisible();
  expect(screen.getByText('I put my ____ beside the door.')).toBeVisible();
  click('Choose a song');
  first.unmount();

  const replay = await openStarter();
  answerStarter('train');
  answerStarter('sky');
  click('Back to Home');
  click('Review missed words (1)');
  answerStarter('bag');
  expect(within(replay.dialog).getByText('0 words to review')).toBeVisible();
  click('Back to Home');
  replay.unmount();

  const reviewed = await starterHome();
  expect(reviewed.start).toHaveTextContent('1 corrected · 0 words to review');
  click('Review again · 1 previously missed word');
  expect(screen.getByText('I put my ____ beside the door.')).toBeVisible();
});

test('cleared starter mistakes stay distinct from the latest English pair', async () => {
  const { dialog } = await openStarter();
  const lesson = within(dialog);
  const click = (name: string | RegExp) => fireEvent.click(lesson.getByRole('button', { name }));
  missFirstAnswer(dialog);
  answerStarter('train');
  answerStarter('sky');
  expect(lesson.getByText('1 word to review')).toBeVisible();
  expect(lesson.queryByRole('button', { name: /previously missed/ })).toBeNull();
  click('Review missed words (1)');
  answerStarter('train');
  click(/Continue English practice/);
  answerStarter('bag');
  answerStarter('map');
  click(/Continue English practice/);
  answerStarter('stop');
  answerStarter('walked');

  expect(lesson.getByText('0 words to review')).toBeVisible();
  const revisit = 'Review again · 1 previously missed word';
  expect(lesson.getByRole('button', { name: revisit })).toBeVisible();
  click('Repeat this set');
  answerStarter('stop');
  answerStarter('walked');
  click(revisit);
  expect(dialog).toHaveAccessibleName('Review · The Last Train');
  expect(lesson.getByText(/Question 1 of 1/)).toBeVisible();
  expect(lesson.getByText('We caught the last ____ to the sea.')).toBeVisible();
});

test('the final English pair keeps the short line separate and supports clues and replay', async () => {
  const { dialog, start } = await openStarter();
  const lesson = within(dialog);
  const click = (name: string | RegExp) => fireEvent.click(lesson.getByRole('button', { name }));
  answerStarter('train');
  answerStarter('sky');
  click(/Continue English practice/);
  answerStarter('bag');
  answerStarter('map');
  click(/Continue English practice/);
  expect(lesson.getByText('We missed our ____ by half a mile.')).toBeVisible();
  answerStarter('stop');
  expect(lesson.getByText('And ____ back slowly.')).toBeVisible();
  const options = within(lesson.getByRole('button', { name: 'walked' }).parentElement!).getAllByRole('button');
  fireEvent.click(options.find(button => button.textContent !== 'walked')!);
  click('Show clue');
  expect(lesson.getByRole('note')).toHaveTextContent('travelling on foot');
  answerStarter('walked');
  expect(lesson.getByText('1 of 2 correct on the first try · 1 corrected')).toBeVisible();
  expect(lesson.getByText('And walked back slowly.')).toBeVisible();
  expect(start).toHaveTextContent('2 additional practice rounds complete');
  click('Repeat this set');
  answerStarter('stop');
  answerStarter('walked');
  click('Back to Home');
  expect(start).toHaveTextContent('0 corrected · 0 words to review');
  expect(start).toHaveTextContent('3 additional practice rounds complete');
  expect(saveProgress).not.toHaveBeenCalled();
});

test('review combines corrections from both sets once in lesson order', async () => {
  const { dialog } = await openStarter();
  const click = (name: string | RegExp) => fireEvent.click(within(dialog).getByRole('button', { name }));
  answerStarter('train');
  click('sea');
  answerStarter('sky');
  click(/Continue English practice/);
  const options = within(screen.getByRole('button', { name: 'bag' }).parentElement!).getAllByRole('button');
  fireEvent.click(options.find(button => button.textContent !== 'bag')!);
  answerStarter('bag');
  answerStarter('map');
  expect(within(dialog).getByText('2 words to review')).toBeVisible();
  click('Review missed words (2)');
  expect(screen.getByText(/Question 1 of 2/)).toBeVisible();
  answerStarter('sky');
  expect(screen.getByText(/Question 2 of 2/)).toBeVisible();
  answerStarter('bag');
  expect(within(dialog).getByRole('button', { name: 'Review again · 2 previously missed words' })).toBeVisible();
  expect(within(dialog).getByText('0 words to review')).toBeVisible();
  click('Back to Home');
  expect(screen.getByText(/2 corrected · 0 words to review/)).toBeVisible();
});

test.each([false, true])('older starter saves retain review status (reviewed: %s)', async reviewed => {
  localStorage.setItem('web.starter-train.v1', JSON.stringify({
    missed: [starter.tracks[0].cues[1].id], reviewed,
  }));
  const { start } = await starterHome();
  expect(start).toHaveTextContent(`1 corrected · ${reviewed ? '0 words to review' : '1 word to review'}`);
  fireEvent.click(screen.getByRole('button', { name: reviewed ? 'Review again · 1 previously missed word' : 'Review missed words (1)' }));
  expect(screen.getByText('The ____ was pink above the trees.')).toBeVisible();
});

test('the starter allows retries and finishes without saving a lesson', async () => {
  const { dialog } = await openStarter();
  missFirstAnswer(dialog);
  answerStarter('train');
  answerStarter('sky');
  expect(screen.getByText('Starter complete!')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Choose a song' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('searchbox')).toBeVisible();
  expect(saveProgress).not.toHaveBeenCalled();
});

test('Home prioritizes the last unfinished attempt across tracks of one video', async () => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
  library();
  render(<App/>);
  const resume = await screen.findByRole('button', { name: /^Continue/ });
  expect(resume).toHaveTextContent('recent.csv');
  expect(screen.getByRole('button', { name: /Try a starter lesson.*English.*No audio or files needed/ })).toBeVisible();
  expect(resume).toHaveTextContent('English');
  expect(resume).toHaveTextContent('Typing · Question 2 of 6 · Blank 2');
  expect(resume).toHaveTextContent('1 to review');
  expect(screen.getByRole('searchbox')).toBeVisible();
  fireEvent.click(resume);
  expect(await screen.findByText(/^Blank 2 of /)).toBeVisible();
  expect(useLearningStore.getState().project?.id).toBe('recent');
});

test.each([
  ['2026-01-03', 'done.csv'],
  ['2026-01-01', 'recent.csv'],
])('Home ranks a review saved on %s alongside unfinished quizzes', async (updatedAt, expected) => {
  library();
  const read = vi.mocked(getProgress).getMockImplementation()!;
  vi.mocked(getProgress).mockImplementation(async id => {
    const saved = await read(id);
    return saved && id === 'done'
      ? { ...saved, updatedAt, review: { active: true, completed: 0 } }
      : saved;
  });
  render(<App/>);
  expect(await screen.findByRole('button', { name: /^Continue/ })).toHaveTextContent(expected);
  const reviewStatus = 'Typed review · Missed word 1 of 1 · 1 to review';
  expect(screen.getAllByText(reviewStatus)).toHaveLength(expected === 'done.csv' ? 2 : 1);
});

test.each(['Open lesson', 'Continue'])('TV Back restores Add lesson above %s for an immediate retry', async primary => {
  library();
  if (primary === 'Open lesson') vi.mocked(getAllProjects).mockResolvedValue([]);
  await act(async () => { render(<TvApp/>); });
  const button = (name: string) => screen.getByRole('button', { name });
  // jsdom needs an explicit click to activate the focused button with OK.
  const pressOk = () => fireEvent.click(document.activeElement!);

  expect(button(primary)).toHaveFocus();
  fireEvent.keyDown(window, { key: 'ArrowUp' });
  expect(button('Search music')).toHaveFocus();
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(button('Add lesson')).toHaveFocus();
  pressOk();
  expect(button('Library')).toHaveFocus();

  await act(async () => { fireEvent.keyDown(window, { key: 'Escape' }); });
  expect(button('Add lesson')).toBeVisible();
  expect(button('Add lesson')).toHaveFocus();
  pressOk();
  expect(button('Library')).toHaveFocus();
  expect(useLearningStore.getState().project).toBeNull();
});

test('TV focuses Continue and resumes the right track via the remote', async () => {
  library();
  render(<TvApp/>);
  const resume = await screen.findByRole('button', { name: 'Continue' });
  expect(resume).toHaveFocus();
  expect(screen.getByRole('heading', { name: 'recent.csv' })).toBeVisible();
  expect(screen.getAllByText(/Type · Question 2 of 6/).length).toBeGreaterThan(0);
  fireEvent.keyDown(window, { key: 'ArrowUp' });
  expect(screen.getByRole('button', { name: 'Search music' })).toHaveFocus();
  fireEvent.keyDown(window, { key: 'ArrowDown' });
  expect(resume).toHaveFocus();
  fireEvent.click(resume);
  await vi.waitFor(() => expect(useLearningStore.getState().project?.id).toBe('recent'));
});

test('Home keeps every lesson and retries an unreadable quiz without saving a fresh attempt', async () => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
  const unreadable = new Set(['recent']);
  library(unreadable);
  const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
  try {
    render(<App/>);
    const resume = await screen.findByRole('button', { name: /^Continue/ });
    expect(resume).toHaveTextContent('older.csv');
    expect(screen.getByRole('button', { name: /^Open done.csv/ })).toBeVisible();
    expect(screen.getAllByText('6 lines')).toHaveLength(3);
    const retry = screen.getByRole('button', { name: /^Open recent.csv/ });
    fireEvent.click(retry);
    await vi.waitFor(() => expect(alert).toHaveBeenCalledWith(expect.stringContaining('saved progress')));
    expect(useLearningStore.getState().project).toBeNull();
    expect(saveProgress).not.toHaveBeenCalled();

    unreadable.clear();
    fireEvent.click(retry);
    expect(await screen.findByText(/^Blank 2 of /)).toBeVisible();
    expect(useLearningStore.getState().project?.id).toBe('recent');
  } finally {
    alert.mockRestore();
  }
});

test('TV keeps Continue available and reports a failed read before opening a lesson', async () => {
  const unreadable = new Set(['recent']);
  library(unreadable);
  render(<TvApp/>);
  expect(await screen.findByRole('heading', { name: 'older.csv' })).toBeVisible();
  const retry = screen.getByRole('button', { name: /^recent.csv/ });
  expect(retry).toHaveTextContent('6 lines');
  fireEvent.click(retry);
  expect(await screen.findByRole('alert')).toHaveTextContent('saved progress');
  expect(useLearningStore.getState().project).toBeNull();
  expect(saveProgress).not.toHaveBeenCalled();

  unreadable.clear();
  fireEvent.click(retry);
  await vi.waitFor(() => expect(useLearningStore.getState().project?.id).toBe('recent'));
});
