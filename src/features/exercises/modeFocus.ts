// On stacked layouts the mode buttons sit directly above the question.
// Keep keyboard navigation there until the learner moves into the exercise.
export function focusedMobileMode() {
  const active = document.activeElement;
  return window.innerWidth < 1024 && active instanceof HTMLButtonElement &&
    active.matches('[data-mode][aria-pressed="true"]') ? active : null;
}
