import { captureProgress, openLesson } from '../persistence/webProgress';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TranscriptView } from '../transcripts/TranscriptView';
import { GameCompletionSummary } from './GameCompletionSummary';
import { useLearningStore } from '../../stores/useLearningStore';

describe('GameCompletionSummary Component', () => {
  beforeEach(() => {
    useLearningStore.setState({
      submissionMode: null,
      outcomes: { firstTry: 0, retry: 0, assisted: 0, revealed: 0 },
      score: 100,
      totalAttempts: 10,
      correctAnswers: 10,
      completedCueIds: new Set(['c1', 'c2']),
      mistakes: [],
      review: null,
    });
  });

  it('reports submission accuracy without inferring recall from missing history', () => {
    render(
      <GameCompletionSummary
        totalCues={10}
        onRestartGame={vi.fn()}
      />
    );

    expect(screen.getByText('All submissions correct')).toBeVisible();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.queryByText(/listen|flawless|first attempt/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Retry missed|Replay phrase/ })).toBeNull();
  });

  it.each(['assisted', 'revealed'] as const)('describes %s typing independently of accuracy', kind => {
    useLearningStore.setState({
      submissionMode: 'typing',
      outcomes: { firstTry: 9, retry: 0, assisted: 0, revealed: 0, [kind]: 1 },
    });
    render(<GameCompletionSummary totalCues={10} onRestartGame={vi.fn()} />);
    expect(screen.getByText(/Assisted typing/)).toBeVisible();
    expect(screen.getByText('100%')).toBeVisible();
    expect(screen.queryByText(/first attempt|flawless|perfect|listen/i)).toBeNull();
    expect(screen.getByText('First try').nextElementSibling).toHaveTextContent('9');
    expect(screen.getByText('With a hint or preview').nextElementSibling).toHaveTextContent(kind === 'assisted' ? '1' : '0');
  });

  it('reports high recognition accuracy without a listening badge after a retry', () => {
    useLearningStore.setState({
      submissionMode: 'multiple-choice', totalAttempts: 11,
      outcomes: { firstTry: 9, retry: 1, assisted: 0, revealed: 0 },
      mistakes: [{ cueText: 'A parcel arrived.', targetWord: 'parcel', incorrectOptions: ['box'] }],
    });
    render(<GameCompletionSummary totalCues={10} onRestartGame={vi.fn()} />);
    expect(screen.getByText('Outstanding work!')).toBeVisible();
    expect(screen.getByText('91%')).toBeVisible();
    expect(screen.getByText('Retry without a hint').nextElementSibling).toHaveTextContent('1');
    expect(screen.queryByText(/listen|flawless/i)).toBeNull();
  });

  it('renders words to revise when mistakes exist', () => {
    useLearningStore.setState({
      score: 80,
      totalAttempts: 12,
      correctAnswers: 10,
      mistakes: [
        {
          targetWord: 'love',
          cueText: 'All you need is love',
          incorrectOptions: ['like', 'need'],
        },
      ],
    });

    render(
      <GameCompletionSummary
        totalCues={10}
        onRestartGame={vi.fn()}
      />
    );

    expect(screen.getByText('Great Effort!')).toBeInTheDocument();
    const before = useLearningStore.getState();
    fireEvent.click(screen.getByRole('button', { name: /meaning of love/i }));
    expect(screen.getByText(/deep affection/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /close meaning/i }));
    expect(useLearningStore.getState()).toBe(before);
    expect(screen.getByText('"All you need is love"')).toBeInTheDocument();
    expect(screen.getByText('like')).toBeInTheDocument();
    expect(screen.getByText('need')).toBeInTheDocument();
  });

  it.each([
    ['Frère', 'French · brother'],
    ['Pedimos', 'Spanish · we ask for, we order'],
  ])('looks up %s without changing the recorded answer', (targetWord, meaning) => {
    useLearningStore.setState({
      mistakes: [{ targetWord, cueText: targetWord, incorrectOptions: ['sample'] }],
      correctAnswers: 9,
    });
    render(<GameCompletionSummary totalCues={10} onRestartGame={vi.fn()} />);
    const before = useLearningStore.getState();
    fireEvent.click(screen.getByRole('button', { name: 'Meaning of ' + targetWord }));
    expect(screen.getByText(meaning)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /close meaning/i }));
    expect(useLearningStore.getState()).toBe(before);
  });

  it('counts each blank and retry separately from questions and unique words', () => {
    useLearningStore.setState({
      correctAnswers: 7, totalAttempts: 9,
      mistakes: [{ targetWord: 'wish', cueText: 'I wish', incorrectOptions: ['think', 'hope'] }],
    });
    render(<GameCompletionSummary totalCues={3} onRestartGame={vi.fn()} />);
    expect(screen.getByText(/7 of 9 answers correct/)).toBeVisible();
    expect(screen.getByText('78%')).toBeVisible();
    expect(screen.getByText('3 / 3')).toBeVisible();
    expect(screen.getByText('Wrong answers').parentElement).toHaveTextContent('2');
    expect(screen.getByText('Words to Revise (1)')).toBeVisible();
  });

  it('triggers onRestartGame callback when Play Again button is clicked', () => {
    const handleRestart = vi.fn();
    render(
      <GameCompletionSummary
        totalCues={10}
        onRestartGame={handleRestart}
      />
    );

    const restartBtn = screen.getByText('Play Again');
    fireEvent.click(restartBtn);

    expect(handleRestart).toHaveBeenCalledTimes(1);
  });

  it('focuses the review answer without letting browser focus scroll past the prompt', () => {
    useLearningStore.getState().recordMistake('rain', 'rain falls', 'snow');
    render(<GameCompletionSummary totalCues={1} onRestartGame={vi.fn()} />);
    const focus = vi.spyOn(HTMLInputElement.prototype, 'focus');
    try {
      fireEvent.click(screen.getByText('Retry missed words'));
      expect(screen.getByRole('textbox', { name: 'Type missing word' })).toHaveFocus();
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    } finally {
      focus.mockRestore();
    }
  });

  it.each([
    ['desk', '今天desk，明天desk！', '今天____，明天____！'],
    ['北京', '我喜欢北京。', '我喜欢____。'],
    ['喜欢', '我喜欢北京。', '我____北京。'],
    ['北京', '「北京」，再见北京！', '「____」，再见____！'],
    ['唱歌 跳舞', '「唱歌 跳舞！」', '「____！」'],
    ['blue sky', 'A “Blue sky” today.', 'A “____” today.'],
    ['rain', 'Train, raincoat,  rain, RAIN!', 'Train, raincoat,  ____, ____!'],
    ['can', 'Can we? We can’t, but “can” is here.', '____ we? We can’t, but “____” is here.'],
    ['a.b', 'A.B, axb.', '____, axb.'],
    ['รัก', 'ฉันรักแมว', 'ฉัน____แมว'],
    ["don't", 'Don’t rush.', '____ rush.'],
  ])('masks the saved answer %s in %s without losing its surroundings', (targetWord, cueText, expected) => {
    useLearningStore.getState().recordMistake(targetWord, cueText, 'wrong');
    render(<GameCompletionSummary totalCues={1} onRestartGame={vi.fn()} />);
    fireEvent.click(screen.getByText('Retry missed words'));
    expect(screen.getByText(expected, { normalizer: text => text })).toBeVisible();
  });

  it.each(['multiple-choice', 'typing'] as const)('conceals and resumes distinct %s misses without changing saved results', mode => {
    const cues = ['rain falls', 'sun shines', 'clouds gather'].map((text, index) => ({
      id: String(index), index, text, normalizedText: text, startMs: index * 6000, endMs: index * 6000 + 6000,
    }));
    const project = {
      id: 'lesson', youtubeVideoId: 'abcdefghijk', youtubeUrl: '', createdAt: '', updatedAt: '',
      tracks: [{ id: 'track', languageCode: 'en', languageName: 'English', filename: 'test.csv', format: 'csv' as const, cues }],
    };
    openLesson(project);
    useLearningStore.setState({
      mode, score: 22, totalAttempts: 7, correctAnswers: 3,
      outcomes: { firstTry: 1, retry: 2, assisted: 0, revealed: 0 },
      completedCueIds: new Set(cues.map(cue => cue.id)),
    });
    const { recordMistake } = useLearningStore.getState();
    for (const word of ['snow', 'mist', 'hail']) recordMistake('rain', cues[0].text, word);
    recordMistake('gather', cues[2].text, 'scatter');
    const original = structuredClone(captureProgress());
    openLesson(project, original);
    const replay = vi.fn();
    const summary = (
      <>
        <GameCompletionSummary totalCues={3} allCues={cues} onReplayPhrase={replay} onRestartGame={vi.fn()} />
        <TranscriptView cues={cues} activeCueIndex={0} mode={mode}
          completedCueIds={useLearningStore.getState().completedCueIds} onSeekToCue={vi.fn()} />
      </>
    );
    const view = render(summary);
    for (const [word, index] of [['rain', 0], ['gather', 2]] as const) {
      fireEvent.click(screen.getByRole('button', { name: 'Replay phrase for ' + word }));
      expect(replay).toHaveBeenLastCalledWith(cues[index]);
    }
    fireEvent.click(screen.getByText('Retry missed words'));
    expect(view.container).not.toHaveTextContent(/rain/i);
    function answer(value: string) {
      fireEvent.change(screen.getByLabelText('Type missing word'), { target: { value } });
      fireEvent.click(screen.getByText('Check answer'));
    }
    answer('wrong');
    expect(screen.getByText('Try again.')).toBeVisible();
    expect(screen.getByText('____ falls')).toBeVisible();
    expect(view.container).not.toHaveTextContent(/rain/i);
    answer('Rain');
    expect(view.container).not.toHaveTextContent(/gather/i);
    expect(screen.getByText('clouds ____')).toBeVisible();
    answer('wrong again');
    view.unmount();
    openLesson(project, structuredClone(captureProgress()));
    const resumed = render(summary);
    expect(resumed.container).not.toHaveTextContent(/gather/i);
    expect(screen.getByText('Missed word 2 of 2')).toBeVisible();
    expect(screen.getByText('clouds ____')).toBeVisible();
    fireEvent.click(screen.getByText('Back to results'));
    expect(screen.getByText('Words to Revise (1)')).toBeVisible();
    const [pending, corrected] = screen.getAllByRole('article');
    expect(pending).toHaveTextContent(/gather.*Needs practice/);
    expect(corrected).toHaveTextContent(/rain.*Reviewed/);
    fireEvent.click(screen.getByText('Retry missed words'));
    expect(screen.getByText('clouds ____')).toBeVisible();
    answer('gather');
    expect(screen.getByText('Review complete!')).toBeVisible();
    expect(screen.getByText('Missed in the quiz (2)')).toBeVisible();
    expect(screen.getByText('clouds gather')).toBeVisible();
    resumed.unmount();
    openLesson(project, structuredClone(captureProgress()));
    render(summary);
    expect(screen.getByText('Review complete!')).toBeVisible();
    expect(screen.queryByText('Retry missed words')).toBeNull();
    expect(screen.getByText('22')).toBeVisible();
    expect(screen.getByText('3 incorrect attempts')).toBeVisible();
    expect(screen.getByText(/3 of 7 answers correct/)).toBeVisible();
    expect(screen.getByText('First try').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByText('Retry without a hint').nextElementSibling).toHaveTextContent('2');
    expect(useLearningStore.getState().mistakes).toEqual(original?.mistakes);
  });
});
