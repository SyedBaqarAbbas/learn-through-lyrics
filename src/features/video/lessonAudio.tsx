import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

const invalidAudio = 'Choose a playable audio file.';
const tooShort = 'This file ends before your current position. Choose a matching recording.';

// File handles live only for this visit to the lesson. Never put them in a project or backup.
export function useLessonAudio(projectId: string | undefined, beforeSwitch: () => void,
  getCurrentTimeMs: () => number = () => 0, onCancel?: () => void, beforeChoose?: () => void) {
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<{ file: File; duration: number; active: boolean }>();
  const [candidate, setCandidate] = useState<File>();
  const [error, setError] = useState('');

  useEffect(() => {
    setSelected(undefined);
    setCandidate(undefined);
    setError('');
  }, [projectId]);

  // Validate local metadata before unloading the current player.
  const checked = useEffectEvent((file: File, duration: number) => {
    setCandidate(undefined);
    if (!Number.isFinite(duration) || duration <= 0 || duration * 1000 <= getCurrentTimeMs()) {
      setError(duration > 0 && Number.isFinite(duration) ? tooShort : invalidAudio);
      onCancel?.();
      return;
    }
    beforeSwitch();
    setSelected({ file, duration, active: true });
  });

  useEffect(() => {
    if (!candidate) return;
    const probe = new Audio();
    const url = URL.createObjectURL(candidate);
    let done = false;
    const finish = (duration: number) => {
      if (done) return;
      done = true;
      checked(candidate, duration);
    };
    const timeout = window.setTimeout(() => finish(0), 15000);
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => finish(probe.duration);
    probe.onerror = () => finish(0);
    probe.src = url;
    return () => {
      window.clearTimeout(timeout);
      probe.onerror = probe.onloadedmetadata = null;
      probe.removeAttribute('src');
      probe.load();
      URL.revokeObjectURL(url);
    };
  }, [candidate, projectId]);

  function choose() {
    if (candidate || !input.current) return;
    beforeChoose?.();
    setError('');
    input.current.click();
  }

  // A rejected or pending selection leaves the current player untouched.
  function toggle(): boolean {
    if (!selected) {
      choose();
      return false;
    }
    if (!selected.active && selected.duration * 1000 <= getCurrentTimeMs()) {
      setError(tooShort);
      return false;
    }
    setCandidate(undefined);
    setError('');
    beforeSwitch();
    setSelected({ ...selected, active: !selected.active });
    return true;
  }

  function fail() {
    beforeSwitch();
    setSelected(undefined);
    setError(invalidAudio);
  }

  const attachInput = useCallback((node: HTMLInputElement | null) => {
    input.current = node;
    if (!node || !onCancel) return;
    node.addEventListener('cancel', onCancel);
    return () => node.removeEventListener('cancel', onCancel);
  }, [onCancel]);

  const picker = <input ref={attachInput} hidden type="file" accept="audio/*" aria-label="Choose local audio"
    onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (!file) return onCancel?.();
      if (!file.size || !(file.type.startsWith('audio/') || (!file.type && /\.(mp3|m4a|wav|ogg|opus|flac|aac)$/i.test(file.name)))) {
        setError(invalidAudio);
        onCancel?.();
        return;
      }
      setCandidate(file);
    }}/>;

  return { file: selected?.active ? selected.file : null, hasFile: !!selected, picker,
    pending: !!candidate, error, choose, toggle, fail };
}
