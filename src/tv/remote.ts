// Quiz focus moves automatically after an answer. A second OK must not select
// the new answer or restart the round before the user has seen the change.
let guardUntil = 0;
const duplicatePressMs = 400;

// Rows are explicit so D-pad navigation also works in scrollable lists.
export function handleRemote(event: KeyboardEvent) {
  const { key } = event;
  const active = document.activeElement;
  // The solved question has no enabled choices until the next prompt or results.
  if ((key.startsWith('Arrow') || key === 'Enter') && active?.matches('.exercise [role="status"]')) {
    event.preventDefault();
    return;
  }
  if (key === 'Enter' && active?.matches('.letter-bank button:not([type="submit"])')) {
    // Separate OK presses can spell doubled letters, holding OK cannot.
    if (event.repeat || event.timeStamp < guardUntil) event.preventDefault();
    return;
  }
  if (key === 'Enter' && active?.matches(
    '.choices button, .exercise input, .exercise [type="submit"], .summary button, .restart-dialog button'
  )) {
    // A typed answer can be submitted immediately after the previous one.
    if (event.repeat || (event.timeStamp < guardUntil && !active.matches('.exercise form *'))) {
      event.preventDefault();
    } else {
      guardUntil = event.timeStamp + duplicatePressMs;
    }
    return;
  }
  // Explicit navigation or typing signals intent to act on the new focus.
  guardUntil = 0;
  if (key === 'Escape') {
    event.preventDefault();
    window.tvBack?.();
    return;
  }
  if (!key.startsWith('Arrow')) return;
  event.preventDefault();
  const scope = active?.closest('dialog') ?? document;
  const rows = Array.from(scope.querySelectorAll('[data-row]'))
    .map(row => Array.from(row.querySelectorAll<HTMLElement>(':is(button:enabled, input:enabled, [data-scroll])')))
    .map(row => row.filter(node => node.getAttribute('aria-disabled') !== 'true'))
    .filter(row => row.length > 0);
  const index = rows.findIndex(row => row.some(node => node === active));
  if (index < 0 || !(active instanceof HTMLElement)) {
    rows[0]?.[0]?.focus();
    return;
  }
  const row = rows[index];
  const tile = active.closest('.tile');
  if (tile) {
    // One horizontal shelf. Down reveals the action for this specific lesson.
    const removing = !!active.closest('.tile-actions');
    if (key === 'ArrowDown' || (removing && key === 'ArrowUp')) {
      tile.querySelector<HTMLButtonElement>(removing ? '.project' : '.tile-actions button')?.focus();
      return;
    }
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const adjacent = key === 'ArrowLeft' ? tile.previousElementSibling : tile.nextElementSibling;
      adjacent?.querySelector<HTMLButtonElement>('.project')?.focus();
      return;
    }
  }
  if (key === 'ArrowRight' || key === 'ArrowLeft') {
    const nextIndex = row.indexOf(active) + (key === 'ArrowRight' ? 1 : -1);
    const wrap = active.closest('.letters');
    row[wrap ? (nextIndex + row.length) % row.length : nextIndex]?.focus();
    return;
  }
  // Reveal the rest of a tall choice or review entry before leaving the row.
  const article = active.closest<HTMLElement>('.review article');
  const panel = active.closest<HTMLElement>('.exercise, .review');
  if (panel && panel.scrollHeight > panel.clientHeight && (article || active.matches('.choices button'))) {
    const choice = (article ?? active).getBoundingClientRect();
    const frame = panel.getBoundingClientRect();
    const down = key === 'ArrowDown';
    const remaining = down ? choice.bottom - frame.bottom : frame.top - choice.top;
    if (remaining > 1) {
      panel.scrollTop += (down ? 1 : -1) * Math.min(remaining, frame.height * .7);
      return;
    }
  }
  const next = rows[index + (key === 'ArrowDown' ? 1 : -1)];
  if (!next) return;
  if (key === 'ArrowUp' && active.closest('.exercise, .review')) {
    const mode = next.find(node => node.matches('header button[aria-pressed="true"]'));
    if (mode) {
      mode.focus();
      return;
    }
  }
  const resume = next.find(node => node.hasAttribute('data-resume'));
  if (key === 'ArrowDown' && resume) {
    resume.focus();
    return;
  }
  const center = (node: Element) => {
    const box = node.getBoundingClientRect();
    return box.left + box.width / 2;
  };
  // Keep the route up to the lesson controls anchored at the right edge
  // of the review actions, even when the Meaning column is just an unavailable label.
  const leavingReview = article && key === 'ArrowUp' && next[0].closest('header');
  const x = center(leavingReview ? article.lastElementChild! : active);
  const distance = (node: HTMLElement) => Math.abs(center(node) - x);
  next.reduce((best, node) => distance(node) < distance(best) ? node : best).focus();
}

declare global {
  interface Window {
    tvBack?: () => boolean;
    tvMedia?: (action: string) => void;
  }
}
