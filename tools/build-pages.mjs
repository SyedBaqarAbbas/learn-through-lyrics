import { copyFile, cp, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';

const app = 'https://learn-through-lyrics.vercel.app/';

// Keep an export path on the original origin for lessons saved before the move.
const bundle = await readdir('dist');
await mkdir('dist/app');
for (const name of bundle) await rename('dist/' + name, 'dist/app/' + name);

await rename('dist/app/index.html', 'dist/app/backup.html');

const redirect = await readFile('docs/site/redirect.html', 'utf8');
await writeFile('dist/index.html', redirect.replaceAll('{{target}}', './docs/').replace('{{label}}', 'Explore Learning Through Lyrics'));
await writeFile('dist/app/index.html', redirect.replaceAll('{{target}}', app).replace('{{label}}', 'Open the app'));

await mkdir('dist/docs');
for (const asset of ['site.css', 'sample.js', 'site.js', 'example.csv', 'art']) {
  await cp('docs/site/' + asset, 'dist/docs/' + asset, { recursive: true });
}
for (const asset of ['train.mp3', 'inter.woff2']) {
  await copyFile('src/tv/' + asset, 'dist/docs/' + asset);
}
await copyFile('android/app/src/main/assets/Inter-LICENSE.txt', 'dist/docs/Inter-LICENSE.txt');
// Preserve the published Markdown and its relative image links.
await copyFile('docs/documentation.md', 'dist/docs/documentation.md');
await cp('docs/images', 'dist/docs/images', { recursive: true });
await cp('docs/tv', 'dist/docs/tv', { recursive: true, filter: path => !path.endsWith('.md') });

const guides = [
  {
    id: 'start',
    title: 'Pick a song',
    description: 'Find the version with lyrics that fit.',
  },
  {
    id: 'listen',
    title: 'Catch a fast line',
    description: 'Slow it down, then sing it back.',
  },
  {
    id: 'review',
    title: 'Remember the words',
    description: 'Practice just the ones you missed.',
  },
];
const covers = guides.map(({ id, title, description }) => `
  <a class="cover" href="${id}.html">
    <img src="art/${id}.webp" alt="" width="960" height="540">
    <h3>${title} {{chevron}}</h3>
    <p>${description}</p>
  </a>`).join('');

const layout = await readFile('docs/site/layout.html', 'utf8');
const player = await readFile('docs/site/player.html', 'utf8');
const csv = await readFile('docs/site/example.csv', 'utf8');
const pages = [
  {
    id: 'index',
    title: 'Learn a language with your favorite songs',
    description: 'Try a four-second listening exercise, turn a YouTube song into a lesson and practice missed words on the web or Android TV.',
  },
  ...guides,
  {
    id: 'tv',
    title: 'Learning on Android TV',
    description: 'Explore the TV app, try the offline lesson with your remote and send a lesson from your phone or computer.',
  },
];

for (const { id, title, description } of pages) {
  const content = await readFile(`docs/site/${id}.html`, 'utf8');
  const step = guides.findIndex(guide => guide.id === id);
  const next = guides[step + 1];
  const body = step < 0 ? content : `
    <article class="wrap guide">
      <header>
        <a class="back" href="index.html#guides">{{chevron}} Guides</a>
        <span>${step + 1} of ${guides.length}</span>
        <h1>${title}</h1>
      </header>
      <div class="lesson">
        ${content}
      </div>
      <nav class="next" aria-label="Continue learning">
        ${step > 0 ? `<a class="back" href="${guides[step - 1].id}.html">{{chevron}} ${guides[step - 1].title}</a>`
            : '<a href="{{app}}#starter">Try the English starter {{external}}</a>'}
        ${next ? `<a class="button" href="${next.id}.html">${next.title} {{chevron}}</a>`
            : '<a class="button" href="{{app}}">Start a lesson {{external}}</a>'}
      </nav>
    </article>`;

  await writeFile(`dist/docs/${id}.html`, layout
    .replace('{{body}}', body)
    .replace('{{guides}}', covers)
    .replace('{{player}}', player)
    .replace('{{csv}}', csv.trim())
    .replace('{{sampleScript}}', body.includes('{{player}}') ? '<script defer src="sample.js"></script>' : '')
    .replaceAll('{{page}}', id)
    .replaceAll('{{title}}', title)
    .replaceAll('{{description}}', description)
    .replaceAll('{{chevron}}', '<svg class="icon" aria-hidden="true"><use href="#chevron"/></svg>')
    .replaceAll('{{external}}', '<svg class="icon" aria-hidden="true"><use href="#external"/></svg>')
    .replaceAll('{{repo}}', 'https://github.com/SyedBaqarAbbas/learn-through-lyrics')
    .replaceAll('{{app}}', app));
}
