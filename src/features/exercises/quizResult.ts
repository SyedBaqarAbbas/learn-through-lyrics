import type { SubmissionMode } from './scoring';

export function practiceLabels(method: SubmissionMode | null | undefined, outcomes?: { assisted: number; revealed: number }) {
  const assisted = !!outcomes && (outcomes.assisted > 0 || outcomes.revealed > 0);
  const practice = method === 'mixed' ? 'Mixed practice · Multiple Choice and Typing'
    : method === 'multiple-choice' ? 'Multiple Choice · Word recognition'
    : method === 'typing' ? (assisted ? 'Assisted typing' : 'Typing practice')
    : 'Quiz practice';
  const suffix = assisted && method !== 'typing' ? ' · Assisted' : '';
  const compact = method === 'multiple-choice' ? 'Multiple Choice'
    : method === 'typing' && !assisted ? 'Typing' : practice;
  return { practice, assisted, suffix, summary: compact + suffix };
}

export function quizResult(correctAnswers: number, totalAttempts: number, missedWords: number) {
  const accuracy = totalAttempts > 0 ? Math.round((correctAnswers / totalAttempts) * 100) : 100;
  const wrongAnswers = totalAttempts - correctAnswers;
  // A rounded 100% can still include a miss on a very long lesson.
  if (wrongAnswers === 0 && missedWords === 0) {
    return { accuracy, wrongAnswers, rating: 'perfect', title: 'Flawless Victory!' };
  }
  if (accuracy >= 85) {
    return { accuracy, wrongAnswers, rating: 'outstanding', title: 'Outstanding work!' };
  }
  if (accuracy >= 70) {
    return { accuracy, wrongAnswers, rating: 'great', title: 'Great Effort!' };
  }
  return { accuracy, wrongAnswers, rating: 'practice', title: 'Keep Practicing!' };
}
