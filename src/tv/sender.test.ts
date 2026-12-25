import { describe, expect, it, vi } from 'vitest';
import page from '../../android/app/src/main/assets/send.html?raw';
import { exportProjectToJson } from '../features/persistence/db';
import { importLesson } from './importLesson';

const url = 'https://youtu.be/abcdefghijk';
const csv = 'Start,Duration,Text\n0,3,The bus arrives at noon.';
const { project: lesson } = importLesson(JSON.stringify({ filename: 'Bus.csv', text: csv, title: 'Bus', url }));
const backup = exportProjectToJson(lesson);

function sender() {
  const doc = new DOMParser().parseFromString(page, 'text/html');
  const post = vi.fn(async (_path: string, _options: RequestInit) => new Response(null, { status: 202 }));
  new Function('document', 'location', 'fetch', doc.querySelector('script')!.textContent!)(
    doc, { pathname: '/pair' }, post);
  const form = doc.querySelector('form')!;
  const file = doc.querySelector<HTMLInputElement>('#file')!;
  const video = doc.querySelector<HTMLInputElement>('#video')!;
  const name = doc.querySelector<HTMLInputElement>('#name')!;
  const status = doc.querySelector('[role=alert]')!;
  video.value = url;
  name.value = 'Bus stop';

  async function select(filename: string, text: string) {
    Object.defineProperty(file, 'files', { configurable: true, value: [
      { name: filename, size: text.length, text: async () => text },
    ] });
    await file.onchange!(new Event('change'));
  }
  async function submit(filename: string, text: string) {
    await select(filename, text);
    await form.onsubmit!(new Event('submit') as SubmitEvent);
  }
  return { select, submit, post, form, video, name, status };
}

describe('one-time TV sender', () => {
  it('keeps the link and fields available until a usable project is uploaded', async () => {
    const { submit, post, form, video, name, status } = sender();
    for (const invalid of ['{}', '{', '', 'null', exportProjectToJson({ ...lesson, tracks: [] }),
      exportProjectToJson({ ...lesson, youtubeVideoId: 'bad' }),
      backup.replace('"endMs": 3000', '"endMs": 0')]) {
      await submit('Invalid.JSON', invalid);
      expect(post).not.toHaveBeenCalled();
      expect(form.hidden).toBe(false);
      expect(form.querySelector('button')!.disabled).toBe(false);
      expect(status.textContent).toMatch(/choose/i);
      expect(video.value).toBe(url);
      expect(name.value).toBe('Bus stop');
    }
    await submit('Corrected.json', backup);
    expect(post).toHaveBeenCalledTimes(1);
    const [path, options] = post.mock.calls[0];
    expect(path).toBe('/pair');
    expect(importLesson(String(options.body)).project.tracks).toEqual(lesson.tracks);
    expect(form.hidden).toBe(true);
    expect(status.textContent).toMatch(/check your TV/i);
    expect(status.textContent).toContain('Changes do not sync');
    expect(status.textContent).toMatch(/new code/i);
    expect(form.ownerDocument.querySelector('h1')!.textContent).toBe('Upload delivered');
    await submit('Again.json', backup);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it.each([2, 3, 4])('previews a version %i attempt before TV confirmation', async quizVersion => {
    const { select, form, post } = sender();
    const progress = { mode: 'typing', quizVersion, difficulty: 'beginner', activeCueIndex: 0,
      currentTimeMs: 0, completedCueIds: [], score: 14, correctAnswers: 2, totalAttempts: 5,
      mistakes: ['bus', 'noon'].map(targetWord => ({ targetWord, cueText: lesson.tracks[0].cues[0].text,
        incorrectOptions: ['stop'] })) };
    await select('Bus.JSON', JSON.stringify({ ...JSON.parse(backup), progress }));
    const preview = form.querySelector('#preview')!;
    expect(preview.textContent).toMatch(/Typing · 14 points · 2 to review.*Save and resume/);
    await select('Bus.json', JSON.stringify({ ...JSON.parse(backup), progress: { ...progress, quizVersion: 99 } }));
    expect(preview.textContent).toMatch(/cannot resume.*start fresh/);
    await select('Bus.csv', csv);
    expect(preview.textContent).toMatch(/Lesson only.*start fresh/);
    expect(post).not.toHaveBeenCalled();
  });

  it('gives recovery steps when the one-time link has closed', async () => {
    const { submit, post, status, form } = sender();
    post.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await submit('Bus.json', backup);
    expect(form.hidden).toBe(false);
    expect(status.textContent).toMatch(/could not confirm delivery.*new code/i);
  });

  it('sends the supplied language and title with a VTT upload', async () => {
    const { submit, post, form, name } = sender();
    name.value = 'Puerto';
    form.querySelector<HTMLInputElement>('#language')!.value = ' Spanish ';
    await submit('clip.vtt', 'WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nEl barco llega hoy.');
    expect(importLesson(String(post.mock.calls[0][1].body)).project).toMatchObject({
      title: 'Puerto', tracks: [{ languageName: 'Spanish', filename: 'clip.vtt' }],
    });
  });

  it('sends subtitles with the matching video and title', async () => {
    const { submit, post } = sender();
    await submit('Bus.csv', csv);
    expect(importLesson(String(post.mock.calls[0][1].body)).project).toMatchObject({
      title: 'Bus stop', youtubeVideoId: 'abcdefghijk', tracks: lesson.tracks,
    });
  });
});
