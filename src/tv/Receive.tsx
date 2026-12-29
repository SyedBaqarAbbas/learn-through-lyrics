import { useEffect, useState } from 'react';
import { ChevronLeft, RefreshCw } from 'lucide-react';
import type { VideoProject } from '../types/transcript';
import { lineCount } from './home';
import { importLesson, saveLesson, type LessonPreview } from './importLesson';

const channel = new Promise<MessagePort>(resolve => {
  function receive(event: MessageEvent) {
    if (event.data !== 'ltl' || !event.ports[0] || event.source) return;
    window.removeEventListener('message', receive);
    resolve(event.ports[0]);
  }
  window.addEventListener('message', receive);
});

export function Receive({ exit, open }: { exit: () => void; open: (project: VideoProject) => void }) {
  const [pair, setPair] = useState<{qr: string; url: string}>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [incoming, setIncoming] = useState<LessonPreview>();
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    document.querySelector<HTMLButtonElement>('button')?.focus();
    const timer = setTimeout(() => setError('Open this screen in the Android TV app.'), 8000);
    channel.then(port => {
      if (!active) return;
      port.onmessage = event => {
        clearTimeout(timer);
        const data = JSON.parse(event.data);
        if (data.url) {
          setError('');
          setPair(data);
        } else {
          port.postMessage('stop');
          setPair(undefined);
          if (data.error) return setError('Connect the TV to your home network and try again.');
          try {
            setIncoming(importLesson(data.upload));
          } catch (err) {
            setError(err instanceof Error && err.message.length < 100 ? err.message : 'Check the lesson file and try again.');
          }
        }
      };
      port.postMessage('start');
    });
    return () => {
      active = false;
      clearTimeout(timer);
      channel.then(port => { port.onmessage = null; port.postMessage('stop'); });
    };
  }, [attempt]);

  useEffect(() => {
    if (incoming || error) document.querySelector<HTMLButtonElement>('button')?.focus();
  }, [incoming, error]);

  if (incoming) {
    const { project, message, progress } = incoming;
    async function save(resume: boolean) {
      if (!incoming || saving) return;
      setSaving(true);
      try {
        await saveLesson(incoming, resume);
        open(project);
      } catch {
        setSaving(false);
        setIncoming(undefined);
        setError('Could not save the lesson. Check available storage.');
      }
    }
    return <main className="receive preview dialog">
      <div>
        <span className="eyebrow">Lesson received</span>
        <h1>{project.title}</h1>
        <p>{lineCount(project.tracks[0].cues.length)} · YouTube · {project.youtubeVideoId}</p>
        <strong>{message}</strong>
        <p>{progress && 'Start fresh opens Watch at line 1 with zero points. '}
          This saves a separate copy. Existing TV lessons stay unchanged. Progress won’t sync.</p>
        <div data-row>
          {progress && <button disabled={saving} onClick={() => save(true)}>Save and resume</button>}
          <button disabled={saving} onClick={() => save(false)}>{progress ? 'Start fresh' : 'Save and open'}</button>
          <button disabled={saving} onClick={exit}>Discard</button>
        </div>
      </div>
    </main>;
  }
  return <main className="receive">
    <header data-row><button className="back" onClick={exit}><ChevronLeft/> Library</button></header>
    <div className="pairing">
      <div>
        <h1>Add a lesson</h1>
        {error ? <p role="alert">{error}</p> : <>
          <p>Scan the code with a phone on the same Wi-Fi, or open this address on your computer.</p>
          <strong>{pair?.url || 'Connecting…'}</strong>
          <p>Send a YouTube link with CSV, SRT or VTT subtitles, or an exported LTL project.</p>
          <p className="small">Subtitles start fresh. TV checks projects for a resumable attempt before saving. No sync.</p>
          <p className="small">Use a trusted network. The link closes when you leave this screen.</p>
        </>}
        <div data-row>
          <button onClick={() => { setError(''); setPair(undefined); setAttempt(attempt + 1); }}><RefreshCw/> New code</button>
        </div>
      </div>
      {pair && <img src={pair.qr} alt="Scan to send a lesson"/>}
    </div>
  </main>;
}
