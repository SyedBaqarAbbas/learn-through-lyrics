export type AnswerMethod = 'multiple-choice' | 'typing';
export type SubmissionMode = AnswerMethod | 'mixed';

export function nextSubmissionMode(previous: SubmissionMode | null | undefined, method: AnswerMethod): SubmissionMode {
  return previous && previous !== method ? 'mixed' : method;
}

export const scoringRule = '+10 per completed question. −2 per wrong submission. At zero, mistakes cost no points.';

export function scoreAfterSubmission(score: number, correct: boolean, lastBlank: boolean) {
  if (!correct) return Math.max(0, score - 2);
  return lastBlank ? score + 10 : score;
}
