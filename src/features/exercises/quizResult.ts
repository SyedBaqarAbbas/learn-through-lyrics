export function quizResult(correctAnswers: number, totalAttempts: number, missedWords: number) {
  const accuracy = totalAttempts > 0 ? Math.round((correctAnswers / totalAttempts) * 100) : 100;
  const wrongAnswers = totalAttempts - correctAnswers;
  // A rounded 100% can still include a miss on a very long lesson.
  if (wrongAnswers === 0 && missedWords === 0) {
    return { accuracy, wrongAnswers, rating: 'perfect', title: 'Flawless Victory!' };
  }
  if (accuracy >= 85) {
    return { accuracy, wrongAnswers, rating: 'outstanding', title: 'Outstanding Listening!' };
  }
  if (accuracy >= 70) {
    return { accuracy, wrongAnswers, rating: 'great', title: 'Great Effort!' };
  }
  return { accuracy, wrongAnswers, rating: 'practice', title: 'Keep Practicing!' };
}
