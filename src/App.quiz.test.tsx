import { RestoreDialog } from './features/persistence/RestoreDialog';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import type { YouTubePlayer } from './features/video/YouTubePlayer';
import { exportProjectToJson, importProjectFromJson } from './features/persistence/db';
import { captureProgress, openLesson, webExercise } from './features/persistence/webProgress';
import { useLearningStore } from './stores/useLearningStore';
import App from './App';

// Keep exercising silent practice while the source switch is unavailable by default.
vi.mock('./config/features', () => ({ noVideoEnabled: true }));
vi.mock('./useLessonNavigation', () => ({ useLessonNavigation: () => ['workspace'] }));
vi.mock('./features/persistence/db', async importOriginal => ({
  ...await importOriginal<typeof import('./features/persistence/db')>(),
  getAllProjects: async () => [],
  saveProgress: async () => {},
}));

let media: ComponentProps<typeof YouTubePlayer>;
vi.mock('./features/video/YouTubePlayer', () => ({
  YouTubePlayer: (props: typeof media) => {
    media = props;
    return null;
  },
}));

const player = {
  seekTo: vi.fn(), play: vi.fn(), pause: vi.fn(), setPlaybackRate: vi.fn(),
  getCurrentTime: vi.fn(() => 0), getDuration: () => 60, isReady: () => true,
};

async function renderLesson(startMs = 12000, lines = ['Rain falls']) {
  vi.clearAllMocks();
  player.getCurrentTime.mockReturnValue(0);
  HTMLElement.prototype.scrollIntoView = vi.fn();
  openLesson({
    id: 'lesson', youtubeVideoId: 'abcdefghijk', youtubeUrl: '', title: 'Weather',
    createdAt: '', updatedAt: '',
    tracks: [{
      id: 'track', languageCode: 'en', languageName: 'English', filename: 'weather.csv', format: 'csv',
      cues: lines.map((text, index) => ({
        id: 'line-' + index, index, startMs: startMs + index * 6000, endMs: 18000 + index * 6000,
        text, normalizedText: text.toLowerCase(),
      })),
    }],
  });
  await act(async () => { render(<App />); });
}

const start = () => screen.queryByRole('button', { name: /play first line/i });

it('keeps pointer focus on the selected mode when switching exercises on a phone', async () => {
  vi.stubGlobal('innerWidth', 390);
  try {
    await renderLesson(0, ['Rain falls', 'Wind rises']);
    for (const name of [/^typing$/i, /^multiple choice$/i, /^typing$/i]) {
      const button = screen.getByRole('button', { name });
      button.focus();
      fireEvent.click(button, { detail: 1 });
      expect(button).toHaveAttribute('aria-pressed', 'true');
      expect(button).toHaveFocus();
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it('orders phone exercise controls before media and settings, keeping desktop order on resize', async () => {
  vi.stubGlobal('innerWidth', 390);
  try {
    await renderLesson(0, ['Rain falls', 'Wind rises']);
    const typing = screen.getByRole('button', { name: /^typing$/i });
    fireEvent.click(typing);
    const difficulty = screen.getByRole('combobox', { name: 'Next question difficulty' });
    const mediaButton = screen.getByRole('button', { name: 'No video' });
    const answer = () => screen.getByRole('textbox', { name: 'Type missing word' });
    const precedes = (a: HTMLElement, b: HTMLElement) =>
      expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    precedes(typing, answer());
    precedes(answer(), mediaButton);
    precedes(mediaButton, difficulty);

    vi.stubGlobal('innerWidth', 1024);
    fireEvent(window, new Event('resize'));
    precedes(typing, screen.getByRole('combobox', { name: 'Next question difficulty' }));
    precedes(screen.getByRole('combobox', { name: 'Next question difficulty' }), mediaButton);
    precedes(mediaButton, answer());
  } finally {
    vi.unstubAllGlobals();
  }
});

it('keeps the Typing preview open across the desktop breakpoint in both directions', async () => {
  vi.stubGlobal('innerWidth', 390);
  try {
    await renderLesson(0, ['Rain falls', 'Wind rises']);
    fireEvent.click(screen.getByRole('button', { name: /^typing$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Preview line/i }));

    const back = screen.getByRole('button', { name: 'Back to Typing' });
    expect(back).toHaveFocus();
    for (const width of [1024, 390]) {
      vi.stubGlobal('innerWidth', width);
      fireEvent(window, new Event('resize'));
      expect(back).toBeVisible();
      expect(back).toHaveFocus();
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it('moves keyboard focus from Multiple Choice to the typing answer on a phone', async () => {
  vi.stubGlobal('innerWidth', 390);
  try {
    await renderLesson(0, ['Rain falls', 'Wind rises']);
    fireEvent.click(screen.getByRole('button', { name: /^multiple choice$/i }));
    const typing = screen.getByRole('button', { name: /^typing$/i });
    typing.focus();
    fireEvent.click(typing, { detail: 0 });
    const answer = screen.getByRole('textbox', { name: 'Type missing word' });
    expect(answer).toHaveFocus();
    fireEvent.change(answer, { target: { value: 'draft' } });
    typing.focus();
    fireEvent.click(typing, { detail: 0 });
    expect(answer).toHaveFocus();
    expect(answer).toHaveValue('draft');
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each(['multiple choice', 'typing'])('starts paused %s at the first line', async mode => {
  await renderLesson();
  act(() => media.onReady?.(player));
  const tab = screen.getByRole('button', { name: new RegExp(mode, 'i') });
  tab.focus();
  fireEvent.click(tab);
  expect(start()).toBeEnabled();
  expect(screen.queryByText(/waiting/i)).toBeNull();
  expect(screen.queryByRole('button', { name: /replay/i })).toBeNull();
  if (mode === 'typing') fireEvent.keyDown(document.activeElement!, { code: 'Space', key: ' ' });
  else fireEvent.click(start()!);
  expect(player.seekTo).toHaveBeenCalledWith(12);
  expect(player.play).toHaveBeenCalledTimes(1);
  player.getCurrentTime.mockReturnValue(12);
  act(() => media.onStateChange?.('playing'));
  expect(await screen.findByRole('button', { name: /replay/i })).toBeVisible();
});

it.each(['multiple choice', 'typing'])('preloads %s and accepts an answer before the player is ready', async mode => {
  await renderLesson(12000, ['rain', 'clouds']);
  fireEvent.click(screen.getByRole('button', { name: new RegExp(mode, 'i') }));
  expect(screen.getByText('Question 1 of 2')).toBeVisible();
  expect(screen.getByText('1 / 2')).toBeVisible();
  expect(screen.getByText(/loading video/i)).toBeVisible();
  if (mode === 'typing') {
    const input = screen.getByRole('textbox', { name: /type missing word/i });
    fireEvent.change(input, { target: { value: 'rain' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  } else {
    fireEvent.click(screen.getByRole('button', { name: /^\d\s*rain$/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Next Line' }));
  }
  expect(screen.getByText('Question 2 of 2')).toBeVisible();
  act(() => media.onReady?.(player));
  expect(screen.getByText('Question 2 of 2')).toBeVisible();
  expect(player.play).not.toHaveBeenCalled();
  expect(useLearningStore.getState().score).toBe(10);
});

it('preloads one shared Beginner gap even when ten percent would hide two words', async () => {
  const line = 'Please return all borrowed equipment to the front office before leaving campus for the long weekend after your final class';
  await renderLesson(12000, [line, 'Thanks']);
  for (const mode of ['multiple choice', 'typing']) {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(mode, 'i') }));
    expect(screen.getByRole('combobox', { name: 'Next question difficulty' })).toHaveValue('beginner');
    expect(screen.getByText('Question 1 of 2')).toBeVisible();
    expect(screen.getByText('____')).toBeVisible();
    expect(screen.getByText(/loading video/i)).toBeVisible();
  }
});

it('distinguishes loading, a playing intro and an unavailable video', async () => {
  await renderLesson();
  fireEvent.click(screen.getByRole('button', { name: /multiple choice/i }));
  expect(screen.getByText(/loading video/i)).toBeVisible();
  expect(start()).toBeNull();
  act(() => media.onReady?.(player));
  act(() => media.onStateChange?.('buffering'));
  expect(screen.getByText(/loading video/i)).toBeVisible();
  act(() => media.onStateChange?.('playing'));
  fireEvent.click(screen.getByRole('button', { name: 'Skip to first line' }));
  expect(player.seekTo).toHaveBeenCalledWith(12);
  expect(player.play).toHaveBeenCalledOnce();
  player.play.mockClear();
  act(() => media.onStateChange?.('paused'));
  expect(start()).toBeEnabled();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  act(() => media.onError?.('Video unavailable'));
  log.mockRestore();
  expect(screen.getByText(/video unavailable/i)).toBeVisible();
  expect(start()).toBeNull();
  expect(player.play).not.toHaveBeenCalled();
});

it('reads adjacent lines silently from the intro and restores the chosen position', async () => {
  await renderLesson(12000, ['rain', 'clouds']);
  act(() => media.onReady?.(player));
  fireEvent.click(screen.getByRole('button', { name: 'No video' }));
  expect(screen.getByText('1 / 2')).toBeVisible();
  fireEvent.click(screen.getByTitle('Next Subtitle (Right Arrow)'));
  expect(screen.getByText('2 / 2')).toBeVisible();
  fireEvent.keyDown(document, { key: 'ArrowLeft', code: 'ArrowLeft' });
  expect(screen.getByText('1 / 2')).toBeVisible();
  expect(player.play).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Video' }));
  act(() => media.onReady?.(player));
  expect(player.seekTo).toHaveBeenCalledWith(12);
  expect(player.play).not.toHaveBeenCalled();
});

it('keeps the question visible when the first line starts at zero', async () => {
  await renderLesson(0);
  act(() => media.onReady?.(player));
  fireEvent.click(screen.getByRole('button', { name: /multiple choice/i }));
  expect(screen.getByText('Select an option to proceed')).toBeVisible();
  fireEvent.click(start()!);
  expect(player.seekTo).toHaveBeenCalledWith(0);
  expect(start()).toBeEnabled();
  act(() => media.onStateChange?.('playing'));
  expect(screen.getByRole('button', { name: /replay/i })).toBeVisible();
});

it('retries the same recording and can practice without playback after another failure', async () => {
  await renderLesson();
  const original = media;
  act(() => media.onError?.('Connection failed'));
  expect(screen.getByRole('button', { name: 'Use this recording' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(media).not.toBe(original);
  expect(media.videoId).toBe(original.videoId);
  act(() => media.onReady?.(player));
  fireEvent.click(screen.getByRole('button', { name: /multiple choice/i }));
  fireEvent.click(start()!);
  expect(player.play).toHaveBeenCalledOnce();
  act(() => media.onError?.('Connection failed'));
  fireEvent.click(screen.getByRole('button', { name: 'Practice text' }));
  expect(screen.getByText(/text only/i)).toBeVisible();
  expect(screen.getByText('Select an option to proceed')).toBeVisible();
  expect(screen.queryByRole('button', { name: /replay line/i })).toBeNull();
  expect(start()).toBeNull();
});

it('continues saved answers from Watch without waiting for the clock', async () => {
  await renderLesson(12000, ['rain', 'clouds', 'sunshine']);
  const project = useLearningStore.getState().project!;
  const track = project.tracks[0];
  const lesson = { ...project, tracks: [{ ...track, id: 'other', cues: [] }, track] };
  act(() => {
    openLesson(lesson);
    useLearningStore.getState().setActiveTrackId(track.id);
    useLearningStore.getState().recordAnswer('line-0', true);
  });
  act(() => media.onError?.('Offline'));
  fireEvent.click(screen.getByRole('button', { name: 'Practice text' }));
  expect(screen.getByText('Question 2 of 3')).toBeVisible();
  expect(screen.getByText('2 / 3')).toBeVisible();
  expect(screen.getByText(/read the sentence.*context/i)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /^\d\s*rain$/i }));
  expect(screen.getByText(/reread the words/i, { selector: 'span' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /^\d\s*clouds$/i }));
  expect(screen.getByText('Question 3 of 3')).toBeVisible();
  expect(screen.getByText('3 / 3')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /typing/i }));
  expect(screen.queryByRole('button', { name: /replay audio/i })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Retry recording' }));
  act(() => media.onReady?.(player));
  expect(useLearningStore.getState().project).toBe(lesson);
  expect(useLearningStore.getState().activeTrackId).toBe('track');
  expect(useLearningStore.getState().completedCueIds).toEqual(new Set(['line-0', 'line-1']));
  expect(player.play).not.toHaveBeenCalled();
});

it('keeps retry and replacement without offering practice for nonverbal cues', async () => {
  await renderLesson(12000, ['[applause]', '...']);
  act(() => media.onError?.('Offline'));
  expect(screen.queryByRole('button', { name: 'Practice text' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Use this recording' })).toBeVisible();
});

it.each(['reload', 'backup'])('resumes Typing during correct feedback after each answer via %s', async source => {
  const words = ['rain', 'clouds', 'sunshine', 'wind'];
  await renderLesson(12000, words);
  act(() => useLearningStore.getState().setCurrentTimeMs(12000));
  fireEvent.click(screen.getByRole('button', { name: /typing/i }));
  const project = useLearningStore.getState().project!;

  for (const [index, word] of words.entries()) {
    expect(screen.getByText(`Question ${index + 1} of 4`)).toBeVisible();
    const input = screen.getByRole('textbox', { name: /type missing word/i });
    expect(input).toBeEnabled();
    fireEvent.change(input, { target: { value: word } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    const progress = captureProgress()!;
    const answered = index + 1;
    expect(webExercise(project, progress)?.text).toContain(
      answered === 4 ? 'Complete' : `Question ${answered + 1} of 4`,
    );

    cleanup();
    const saved = source === 'backup'
      ? importProjectFromJson(exportProjectToJson(project, progress))
      : { project, progress };
    openLesson(saved.project, saved.progress);
    await act(async () => { render(<App />); });
    expect(useLearningStore.getState()).toMatchObject({
      score: answered * 10, totalAttempts: answered, correctAnswers: answered,
    });
  }
  expect(screen.getByRole('heading', { name: 'How you solved 4 blanks' })).toBeVisible();
  expect(screen.getAllByText(/Unaided on first try/)).toHaveLength(4);
});

it('offers Next question after each immediate switch to Typing while playback is paused', async () => {
  const words = ['rain', 'clouds', 'sunshine'];
  await renderLesson(12000, words);
  act(() => media.onReady?.(player));
  const button = (name: string | RegExp) => screen.getByRole('button', { name });

  for (const [index, word] of words.slice(0, 2).entries()) {
    act(() => useLearningStore.getState().setCurrentTimeMs(12000 + index * 6000));
    fireEvent.click(button(/multiple choice/i));
    fireEvent.keyDown(window, { key: 'r' });
    const option = button(new RegExp(`^\\d\\s*${word}$`, 'i'));
    fireEvent.keyDown(window, { key: option.textContent!.trim()[0] });
    fireEvent.click(button(/^typing$/i));

    const next = button('Next question');
    expect(next).toBeEnabled();
    expect(next).toHaveFocus();
    fireEvent.click(next);
    expect(player.seekTo).toHaveBeenLastCalledWith(18 + index * 6);
    expect(screen.getByText(`Question ${index + 2} of 3`)).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Type missing word' })).toHaveFocus();
    expect(useLearningStore.getState()).toMatchObject({
      score: (index + 1) * 10, totalAttempts: index + 1, correctAnswers: index + 1,
    });
  }
});

it('holds a solved multiple choice question through feedback and clock jumps until Next Line', async () => {
  await renderLesson(12000, ['rain', 'clouds', 'sunshine']);
  act(() => media.onReady?.(player));
  act(() => useLearningStore.getState().setCurrentTimeMs(12000));
  fireEvent.click(screen.getByRole('button', { name: /multiple choice/i }));
  vi.useFakeTimers();
  try {
    fireEvent.click(screen.getByRole('button', { name: /^\d\s*rain$/i }));
    act(() => vi.advanceTimersByTime(1500));
    expect(player.play).not.toHaveBeenCalled();
    act(() => useLearningStore.getState().setCurrentTimeMs(24000));
    expect(screen.getByText('Question 1 of 3')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Next Line' }));
    expect(player.seekTo).toHaveBeenCalledWith(18);
    expect(player.play).toHaveBeenCalledOnce();
    expect(screen.getByText('Question 2 of 3')).toBeVisible();
    expect(useLearningStore.getState()).toMatchObject({
      score: 10, totalAttempts: 1, correctAnswers: 1, mistakes: [],
    });
  } finally {
    vi.useRealTimers();
  }
});

it.each([true, false])('labels only mixed offline results after switching modes (typed submission: %s)', async typed => {
  await renderLesson(0, ['rain', 'clouds']);
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  click('No video');
  expect(screen.getByText(/Multiple Choice and Typing share progress and score/)).toBeVisible();
  click(/multiple choice/i);
  click(/^\d\s*rain$/i);
  click(/^typing$/i);
  expect(screen.getByText('Question 2 of 2')).toBeVisible();
  if (typed) {
    fireEvent.change(screen.getByRole('textbox', { name: /type missing word/i }), { target: { value: 'wind' } });
    click('Submit');
  }
  click(/multiple choice/i);
  expect(screen.getByText('Question 2 of 2')).toBeVisible();
  expect(useLearningStore.getState().score).toBe(typed ? 8 : 10);
  click(/^\d\s*clouds$/i);
  expect(screen.getByText('Final Score').parentElement).toHaveTextContent(typed ? '18' : '20');
  const project = useLearningStore.getState().project!;
  const progress = captureProgress()!;
  cleanup();
  openLesson(project, progress);
  await act(async () => { render(<App />); });
  expect(screen.getByText('Final Score')).toBeVisible();
  const mixed = screen.queryByText('Mixed practice · Multiple Choice and Typing');
  if (typed) expect(mixed).toBeVisible();
  else expect(mixed).toBeNull();
  if (!typed) expect(screen.getByText('Multiple Choice · Word recognition')).toBeVisible();
});

it('requires a separate recall submission for each identical offline subtitle', async () => {
  await renderLesson(0, ['Hola', 'Hola']);
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  click('No video');
  click(/multiple choice/i);
  for (const i of [0, 1]) {
    fireEvent.keyDown(window, { key: '1' });
    expect(screen.getByText(`Question ${i + 1} of 2`)).toBeVisible();
    expect(useLearningStore.getState()).toMatchObject({ score: i * 10, totalAttempts: i });
    const input = screen.getByRole('textbox', { name: 'Type missing word' });
    expect(input).toHaveValue('');
    fireEvent.change(input, { target: { value: 'hola' } });
    click('Submit');
  }
  expect(screen.getByText('Final Score').parentElement).toHaveTextContent('20');
  expect(useLearningStore.getState().completedCueIds).toEqual(new Set(['line-0', 'line-1']));
  expect(screen.getByText('Typing practice')).toBeVisible();
});

it('reports typing practice for a perfect single-option question', async () => {
  await renderLesson(12000, ['parcel']);
  act(() => media.onError?.('Offline'));
  fireEvent.click(screen.getByRole('button', { name: 'Practice text' }));
  expect(screen.queryByRole('button', { name: /replay/i })).toBeNull();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'parcel' } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  expect(screen.getByText('Typing practice').parentElement).toHaveTextContent('Text only');
  expect(screen.getByText('100%')).toBeVisible();
  expect(screen.getByText('First try').nextElementSibling).toHaveTextContent('1');
  expect(screen.queryByText(/listen|flawless/i)).toBeNull();
});

it.each([0, 300])('replays a short quiz line with a %i ms clock delay', async delay => {
  await renderLesson(17800);
  act(() => media.onReady?.(player));
  fireEvent.click(screen.getByRole('button', { name: /multiple choice/i }));
  vi.useFakeTimers();
  try {
    player.getCurrentTime.mockReturnValue(18);
    act(() => media.onStateChange?.('playing'));
    act(() => vi.advanceTimersByTime(100));
    expect(player.pause).toHaveBeenCalledOnce();
    act(() => media.onStateChange?.('paused'));
    act(() => media.onStateChange?.('buffering'));
    vi.clearAllMocks();
    if (!delay) player.seekTo.mockImplementationOnce(() => player.getCurrentTime.mockReturnValue(17.55));
    const replay = screen.getByRole('button', { name: /Replay Line/ });
    fireEvent.click(replay);
    fireEvent.click(replay);
    expect(player.seekTo).toHaveBeenCalledExactlyOnceWith(17.55);
    expect(player.play).toHaveBeenCalledOnce();
    expect(player.seekTo.mock.invocationCallOrder[0]).toBeLessThan(player.play.mock.invocationCallOrder[0]);
    act(() => media.onStateChange?.('playing'));
    if (delay) {
      act(() => vi.advanceTimersByTime(delay));
      player.getCurrentTime.mockReturnValue(17.55);
      act(() => vi.advanceTimersByTime(100));
    }
    expect(player.pause).not.toHaveBeenCalled();
    player.getCurrentTime.mockReturnValue(18);
    act(() => vi.advanceTimersByTime(100));
    expect(player.pause).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it('resumes typed recall inside a Quiz question and reports mixed results after choice blanks', async () => {
  await renderLesson(0, ['안녕 Hola Mesa']);
  act(() => useLearningStore.getState().setDifficulty('expert'));
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  click('No video');
  click(/multiple choice/i);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '안녕' } });
  click('Submit');
  const progress = captureProgress()!;
  expect(progress).toMatchObject({ mode: 'multiple-choice', submissionMode: 'typing', score: 0, totalAttempts: 1 });
  const project = useLearningStore.getState().project!;
  cleanup();
  openLesson(project, progress);
  await act(async () => { render(<App />); });
  click(/^\d\s*Hola$/i);
  click(/^\d\s*Mesa$/i);
  expect(screen.getByText('Mixed practice · Multiple Choice and Typing')).toBeVisible();
  expect(useLearningStore.getState()).toMatchObject({ mode: 'multiple-choice', score: 10, totalAttempts: 3 });
});

it.each(['typing', 'multiple choice'])('focuses the result after finishing in %s on a phone', async mode => {
  vi.stubGlobal('innerWidth', 390);
  try {
    await renderLesson(0, ['bench', 'hammer', 'tools', 'near']);
    const button = (name: string | RegExp) => screen.getByRole('button', { name });
    fireEvent.click(button('No video'));
    fireEvent.click(button(/^typing$/i));
    const typeAnswer = (value: string) => {
      fireEvent.change(screen.getByRole('textbox', { name: /type missing word/i }), { target: { value } });
      fireEvent.click(button('Submit'));
    };
    typeAnswer('bench');
    typeAnswer('wrong');
    typeAnswer('hammer');
    if (mode === 'multiple choice') {
      const saved = importProjectFromJson(exportProjectToJson(useLearningStore.getState().project!, captureProgress()!));
      cleanup();
      openLesson(saved.project, saved.progress);
      await act(async () => { render(<App />); });
    }
    expect(screen.getByText('Question 3 of 4')).toBeVisible();
    typeAnswer('tools');
    if (mode === 'multiple choice') {
      const choice = button(/multiple choice/i);
      choice.focus();
      fireEvent.click(choice);
      fireEvent.keyDown(choice, { key: button(/^\d\s*near$/i).textContent!.trim()[0] });
    } else {
      typeAnswer('near');
    }
    const heading = screen.getByRole('heading', { name: 'Great Effort!' });
    expect(heading).toHaveFocus();
    expect(vi.mocked(HTMLElement.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(heading);
    expect(screen.getByText('Final Score').parentElement).toHaveTextContent('38');
    expect(screen.getByText('80%')).toBeVisible();
    expect(button('Type missed words')).toBeEnabled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('resumes a typed review after finishing mixed practice in Multiple Choice', async () => {
  await renderLesson(0, ['bench!', 'hammer?', 'tools', 'near']);
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const typeAnswer = (value: string, action: string) => {
    fireEvent.change(screen.getByRole('textbox', { name: /type missing word/i }), { target: { value } });
    click(action);
  };
  click('No video');
  click(/^typing$/i);
  for (const answer of ['wrong', 'bench', 'wrong', 'hammer', 'tools']) typeAnswer(answer, 'Submit');
  click(/^multiple choice$/i);
  click(/^\d\s*near$/i);
  expect(screen.getByText('Mixed practice · Multiple Choice and Typing')).toBeVisible();
  const expectReviewLine = (position: number, timestamp: string) => {
    expect(screen.getByText(position === 1 ? '____!' : '____?')).toBeVisible();
    expect(screen.getByText(`${position} / 4`)).toBeVisible();
    expect(screen.getByText(timestamp)).toHaveClass('bg-indigo-600');
    expect(screen.getAllByTitle('Lyrics hidden during exercise mode')).toHaveLength(4);
  };
  click('Type missed words');
  expectReviewLine(1, '00:00');
  typeAnswer('bench', 'Check answer');
  expectReviewLine(2, '00:06');

  const project = useLearningStore.getState().project!;
  const saved = structuredClone(captureProgress()!);
  cleanup();
  expect(webExercise(project, saved)).toEqual({
    unfinished: true, text: 'Typed review · Missed word 2 of 2 · 1 to review',
  });
  openLesson(project, saved);
  await act(async () => { render(<App />); });
  expect(screen.getByRole('button', { name: /^multiple choice$/i })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('heading', { name: 'Missed word 2 of 2' })).toBeVisible();
  expectReviewLine(2, '00:06');
  typeAnswer('hammer', 'Check answer');
  expect(screen.getByText('Review complete!')).toBeVisible();
});

it('distinguishes independent and requested-hint first submissions in offline Beginner Typing', async () => {
  await renderLesson(0, ['bench', 'hammer']);
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const input = () => screen.getByRole('textbox', { name: 'Type missing word' });
  const type = (value: string) => fireEvent.change(input(), { target: { value } });
  click('No video');
  click(/^typing$/i);
  expect(screen.queryByText(/Starts with|5 characters/)).toBeNull();
  type('bench');
  click('Submit');

  type('ha');
  expect(screen.queryByText(/Starts with|6 characters/)).toBeNull();
  click(/Show spelling hint/i);
  expect(screen.getByText(/Starts with/)).toHaveTextContent('Starts with h (6 characters)');
  expect(input()).toHaveValue('ha');
  expect(input()).toHaveFocus();
  type('hammer');
  click('Submit');

  expect(screen.getByText('First try').nextElementSibling).toHaveTextContent('1');
  expect(screen.getByText('With a hint or preview').nextElementSibling).toHaveTextContent('1');
  expect(screen.getByText(/Unaided on first try/)).toHaveTextContent('Question 1 · Blank 1');
  expect(screen.getByText(/Assisted by requested spelling hint/)).toHaveTextContent('Question 2 · Blank 1');
  expect(useLearningStore.getState().totalAttempts).toBe(2);
});

it('explains each offline mixed-mode answer before and after missed-word review', async () => {
  await renderLesson(0, ['rain', 'clouds', 'sunshine', 'wind']);
  act(() => media.onError?.('Offline'));
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const type = (value: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Type missing word' }), { target: { value } });
  click('Practice text');
  click(/^\d\s*clouds$/i);
  click(/^\d\s*rain$/i);
  click(/^typing$/i);
  click(/Show spelling hint/i);
  expect(screen.getByText(/Seeing this clue counts as help/)).toBeVisible();
  type('clouds');
  click('Submit');
  click(/Show spelling hint/i);
  click(/Preview line/i);
  click('Back to Typing');
  type('sunshine');
  click('Submit');
  click(/Show spelling hint/i);
  click(/^multiple choice$/i);
  click(/^\d\s*wind$/i);

  function checkResults() {
    expect(screen.getByText('First try').nextElementSibling).toHaveTextContent('0');
    expect(screen.getByText('Retry without a hint').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByText('With a hint or preview').nextElementSibling).toHaveTextContent('3');
    const list = screen.getByRole('list', { name: 'Answers by question' });
    expect(Array.from(list.children, row => row.textContent)).toEqual([
      'Question 1 · Blank 1 — Retry without help',
      'Question 2 · Blank 1 — Assisted by requested spelling hint',
      'Question 3 · Blank 1 — Assisted by requested spelling hint, line preview',
      'Question 4 · Blank 1 — Assisted by requested spelling hint',
    ]);
  }
  checkResults();
  click('Type missed words');
  type('rain');
  click('Check answer');
  checkResults();
});

it('compares original offline practice and help after typed review and export', async () => {
  async function finish(mixed: boolean) {
    await renderLesson(0, ['rain', 'clouds', 'sunshine', 'wind']);
    const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
    const type = (value: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Type missing word' }), { target: { value } });
    click('No video');
    click(/^multiple choice$/i);
    click(/^\d\s*clouds$/i);
    click(/^\d\s*rain$/i);
    if (mixed) {
      click(/^typing$/i);
      click(/Show spelling hint/i);
      type('clouds');
      click('Submit');
      click(/^multiple choice$/i);
    } else {
      click(/^\d\s*clouds$/i);
    }
    click(/^\d\s*sunshine$/i);
    click(/^\d\s*wind$/i);
    const project = useLearningStore.getState().project!;
    const { submissionMode, outcomes, score, totalAttempts } = structuredClone(captureProgress()!);
    expect(submissionMode).toBe(mixed ? 'mixed' : 'multiple-choice');
    expect(outcomes?.assisted).toBe(mixed ? 1 : 0);
    click('Type missed words');
    type('rain');
    click('Check answer');
    expect(screen.getByText('Review complete!')).toBeVisible();
    const snapshot = importProjectFromJson(exportProjectToJson(project, captureProgress()));
    expect(snapshot.progress).toMatchObject({ submissionMode, outcomes, score, totalAttempts, review: { completed: 1 } });
    cleanup();
    return snapshot;
  }

  const local = await finish(false);
  const backup = await finish(true);
  const mixed = 'Mixed practice · Multiple Choice and Typing · Assisted';
  expect(webExercise(backup.project, backup.progress!)?.text).toBe(mixed + ' · Complete · 4 of 4 · 0 to review');
  expect(webExercise(local.project, local.progress!)?.text).toBe('Multiple Choice · Complete · 4 of 4 · 0 to review');

  const prototype = HTMLDialogElement.prototype;
  const original = prototype.showModal;
  try {
    prototype.showModal = function () { this.open = true; };
    render(<RestoreDialog local={local} backup={backup} onCancel={vi.fn()} onRestore={vi.fn()} />);
    expect(screen.getByText('Local progress').parentElement).toHaveTextContent('Multiple Choice · Complete · Score 40');
    expect(screen.getByText('Backup progress').parentElement).toHaveTextContent(mixed + ' · Complete · Score 40');
  } finally {
    prototype.showModal = original;
  }
});
