// Quiz focus moves automatically after an answer. A second OK must not select
// the new answer or restart the round before the user has seen the change.
let guardUntil = 0;
const duplicatePressMs = 400;

// Rows are explicit so D-pad navigation also works in scrollable lists.
export function handleRemote(event: KeyboardEvent) {
  const { key } = event;
  const active = document.activeElement;
  if (key === 'Enter' && active?.matches('.choices button, .exercise input, .exercise [type="submit"], .summary button')) {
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
  // Scroll a long review before moving focus to the header or actions.
  if (active instanceof HTMLElement && active.hasAttribute('data-scroll')) {
    const up = key === 'ArrowUp' && active.scrollTop > 0;
    const down = key === 'ArrowDown' && active.scrollTop + active.clientHeight < active.scrollHeight - 1;
    if (up || down) {
      active.scrollTop += (up ? -1 : 1) * active.clientHeight * 0.7;
      return;
    }
  }
  const rows = Array.from(document.querySelectorAll('[data-row]'))
    .map(row => Array.from(row.querySelectorAll<HTMLElement>('button:enabled, input:enabled, [data-scroll]')))
    .map(row => row.filter(node => node.getAttribute('aria-disabled') !== 'true'))
    .filter(row => row.length > 0);
  const index = rows.findIndex(row => row.some(node => node === active));
  if (index < 0 || !(active instanceof HTMLElement)) {
    rows[0]?.[0]?.focus();
    return;
  }
  const row = rows[index];
  if (key === 'ArrowRight' || key === 'ArrowLeft') {
    row[row.indexOf(active) + (key === 'ArrowRight' ? 1 : -1)]?.focus();
    return;
  }
  const next = rows[index + (key === 'ArrowDown' ? 1 : -1)];
  if (!next) return;
  const center = (node: HTMLElement) => {
    const box = node.getBoundingClientRect();
    return box.left + box.width / 2;
  };
  const x = center(active);
  const distance = (node: HTMLElement) => Math.abs(center(node) - x);
  next.reduce((best, node) => distance(node) < distance(best) ? node : best).focus();
}

declare global {
  interface Window {
    tvBack?: () => boolean;
    tvMedia?: (action: string) => void;
  }
}
