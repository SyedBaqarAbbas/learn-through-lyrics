import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLearningStore } from '../../stores/useLearningStore';
import { parseCsv } from '../transcripts/subtitleParser';
import { practiceLines } from './exerciseGenerator';
import { MultipleChoiceMode } from './MultipleChoiceMode';
import { TypingMode } from './TypingMode';

const lines = ['我们喜欢音乐', '天空非常美丽', '明天一起唱歌', '大家一起跳舞', '今天阳光很好'];

for (const Mode of [TypingMode, MultipleChoiceMode]) {
  const method = Mode === TypingMode ? 'typing' : 'multiple-choice';
  describe(Mode.name, () => {
    beforeEach(() => useLearningStore.getState().resetProgress());

    function practice(texts: string[], languageCode: string, difficulty: 'intermediate' | 'expert' = 'intermediate') {
      const rows = texts.map((text, index) => `${index * 6},6,"${text}"`);
      const cues = practiceLines(parseCsv(['Start,Duration,Text', ...rows].join('\n')));
      const submit = vi.fn();
      render(<Mode currentCue={cues.at(-1)!} allCues={cues} languageCode={languageCode}
        difficulty={difficulty} seed={12345} score={0} totalAttempts={0} correctAnswers={0}
        onAnswerSubmit={submit} onReplayLine={vi.fn()} />);
      return submit;
    }

    function solve(answer: string, typing = Mode === TypingMode) {
      if (typing) {
        fireEvent.change(screen.getByRole('textbox'), { target: { value: answer } });
        fireEvent.click(screen.getByRole('button', { name: /submit/i }));
      } else {
        fireEvent.click(screen.getByRole('button', { name: new RegExp(answer + '$') }));
      }
    }

    it('masks matching context through a retry without adding another answer', () => {
      const submit = practice(['Bosque mesa papel barco', '“Verde,” azul VERDE! azul'], 'es');
      const prompt = screen.getByText('“____,”').closest('p');
      expect(prompt?.textContent).toBe('“____,” azul ____! azul');
      solve('Mesa');
      expect(prompt?.textContent).toBe('“____,” azul ____! azul');
      solve('Verde');
      expect(submit.mock.calls).toEqual([[false, method], [true, method]]);
    });

    it('only restores solved Expert words after their last pending match', () => {
      const submit = practice(['Bosque mesa papel barco', 'Verde azul verde azul'], 'es', 'expert');
      const prompt = screen.getAllByText('____')[0].closest('p');
      solve('Verde');
      solve('azul');
      expect(prompt?.textContent).toBe('____ ____ ____ ____');
      solve('verde');
      expect(prompt?.textContent).toBe('Verde ____ verde ____');
      expect(submit).not.toHaveBeenCalled();
      solve('azul');
      expect(submit.mock.calls).toEqual([[true, method]]);
    });

    it.each(['zh', 'und', ''])('keeps word-sized Chinese answers for tag %s', tag => {
      const submit = practice(lines, tag);
      expect(screen.getByText('____').closest('p')?.textContent).toBe('____阳光很好');
      if (Mode === TypingMode) {
        solve('错');
        expect(screen.getByText(/Starts with/)).toHaveTextContent('Starts with 今 (2 characters)');
      } else {
        const options = screen.getAllByRole('button', { name: /^\d/ });
        expect(options).toHaveLength(4);
        for (const option of options) expect(option.textContent).not.toMatch(/\p{Script=Han}{6}/u);
      }
      solve('今天');
      expect(submit).toHaveBeenCalledWith(true, method);
    });

    it('identifies a one-character exercise as a whole phrase', () => {
      const submit = practice(['好'], 'zh');
      expect(screen.getByText(/whole phrase/i)).toBeVisible();
      if (Mode === TypingMode) {
        solve('错');
        expect(screen.getByText(/Starts with/)).toHaveTextContent('Starts with 好 (1 character)');
      }
      solve('好', true);
      expect(submit).toHaveBeenCalledWith(true, 'typing');
    });

    it('leaves punctuation outside the gap and preserves line spacing', () => {
      practice(['「今天，阳光很好！」 明天一起唱歌'], 'zh-Hans');
      expect(screen.getByText('____').closest('p')?.textContent).toBe('「____，阳光很好！」 明天一起唱歌');
    });

    it.each(['zh', 'und'])('labels a phrase without segmentation for %s', tag => {
      vi.stubGlobal('Intl', Object.create(Intl, { Segmenter: { value: undefined } }));
      try {
        const submit = practice(lines, tag);
        expect(screen.getByText(/whole phrase/i)).toBeVisible();
        solve('今天阳光很好');
        expect(submit).toHaveBeenCalledWith(true, method);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('keeps a standalone word in a spaced language a word exercise', () => {
      const submit = practice(['sun'], 'en');
      expect(screen.queryByText(/whole phrase/i)).toBeNull();
      expect(screen.getByRole('textbox', { name: 'Type missing word' })).toBeVisible();
      solve('sun', true);
      expect(submit).toHaveBeenCalledWith(true, 'typing');
    });

    it('keeps spaced words and punctuation intact', () => {
      const submit = practice(['We sing together!'], 'en');
      expect(screen.getByText('____').closest('p')?.textContent).toBe('____ sing together!');
      solve('We');
      expect(submit).toHaveBeenCalledWith(true, method);
    });
  });
}
