// Rows are explicit so D-pad navigation also works in scrollable lists.
export function handleRemote(event: KeyboardEvent) {
  const { key } = event;
  const active = document.activeElement;
  if (key === 'Escape') {
    event.preventDefault();
    window.tvBack?.();
    return;
  }
  if (!key.startsWith('Arrow')) return;
  event.preventDefault();
  const rows = Array.from(document.querySelectorAll('[data-row]'))
    .map(row => Array.from(row.querySelectorAll<HTMLElement>('button:enabled, input:enabled')))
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
