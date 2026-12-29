import { useEffect, useEffectEvent, useRef } from 'react';

export function useTvDialog(cancel: () => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dismiss = useEffectEvent(cancel);
  useEffect(() => {
    const previous = window.tvBack;
    const el = dialog.current!;
    el.showModal();
    el.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
    window.tvBack = () => { el.close(); dismiss(); return true; };
    return () => { el.close(); window.tvBack = previous; };
  }, []);
  return dialog;
}
