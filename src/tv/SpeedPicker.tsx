import { useRef, useState } from 'react';
import { useTvDialog } from './useTvDialog';

interface Props {
  speed: number;
  speeds: readonly number[];
  select: (speed: number) => void;
  disabled: boolean;
}

function SpeedDialog({ speed, speeds, select, cancel }: Omit<Props, 'disabled'> & { cancel: () => void }) {
  const dialog = useTvDialog(cancel);
  return <dialog ref={dialog} className="speed-picker" aria-labelledby="speed-title"
    onCancel={event => { event.preventDefault(); window.tvBack?.(); }}>
    <h2 id="speed-title">Playback speed</h2>
    <p>Choose a speed for this lesson.</p>
    <div data-row>
      {speeds.map(rate => <button key={rate} aria-pressed={rate === speed} onClick={() => {
        select(rate);
        window.tvBack?.();
      }}>{rate}×</button>)}
    </div>
  </dialog>;
}

export function SpeedPicker({ speed, speeds, select, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <>
    <button disabled={disabled} ref={trigger} aria-haspopup="dialog" onClick={() => setOpen(true)}>{speed}×</button>
    {open && <SpeedDialog speed={speed} speeds={speeds} select={select} cancel={() => {
      setOpen(false);
      trigger.current?.focus();
    }}/>}
  </>;
}
