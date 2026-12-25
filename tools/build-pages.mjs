import { copyFile, cp, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';

// Vite has already emptied dist and built with a relative base. Keep the
// entire bundle together so all of its asset URLs still resolve under /app/.
const bundle = await readdir('dist');
await mkdir('dist/app');
for (const name of bundle) await rename('dist/' + name, 'dist/app/' + name);

await mkdir('dist/docs');
await copyFile('docs/site/redirect.html', 'dist/index.html');
for (const asset of ['site.css', 'sample.js', 'art.svg']) {
  await copyFile('docs/site/' + asset, 'dist/docs/' + asset);
}
for (const asset of ['train.mp3', 'coast.svg', 'mark.svg']) {
  await copyFile('src/tv/' + asset, 'dist/docs/' + asset);
}
// Preserve the published Markdown and its relative image links.
await copyFile('docs/documentation.md', 'dist/docs/documentation.md');
await cp('docs/images', 'dist/docs/images', { recursive: true });

const guides = [
  {
    id: 'start',
    title: 'Bring a song you love',
    description: 'Pair a YouTube video with timed subtitles and turn your favorite verse into a lesson.',
  },
  {
    id: 'listen',
    title: 'Catch a fast line',
    description: 'Slow the line down, sing it back, then check what you heard without the words on screen.',
  },
  {
    id: 'review',
    title: 'Remember the tricky words',
    description: 'Come back to the words you missed without starting the whole song over.',
  },
];

function illustration(id) {
  return `<svg class="art" aria-hidden="true" viewBox="0 0 160 120"><use href="art.svg#${id}"/></svg>`;
}

const cards = guides.map(({ id, title, description }) => `
  <a class="card ${id}" href="${id}.html">
    ${illustration(id)}
    <h3>${title} <span aria-hidden="true">↗</span></h3>
    <p>${description}</p>
  </a>`).join('');

const layout = await readFile('docs/site/layout.html', 'utf8');
async function publish({ id, title, description }, index) {
  const content = await readFile(`docs/site/${id}.html`, 'utf8');
  const next = guides[index + 1];
  const body = id === 'index' ? content.replace('{{guides}}', cards) : `
    <article class="guide ${id}">
      <a class="back" href="./#guides">← All guides</a>
      <header>
        <div>
          <p class="eyebrow">Guide 0${index + 1} / 03</p>
          <h1>${title}</h1>
          <p class="intro">${description}</p>
        </div>
        ${illustration(id)}
      </header>
      ${content}
      <nav class="next" aria-label="Continue learning">
        <a class="button" href="../app/">Open app ↗</a>
        <a href="${next ? next.id + '.html' : './#guides'}">${next ? 'Next · ' + next.title : 'All guides'} →</a>
      </nav>
    </article>`;
  await writeFile(`dist/docs/${id}.html`, layout
    .replace('{{title}}', title)
    .replace('{{description}}', description)
    .replace('{{body}}', body));
}

await publish({
  id: 'index',
  title: 'Learn a language with your favorite songs',
  description: 'Try a listening exercise, then turn a YouTube video into a lesson. Replay a line, fill in missing words and review the ones you missed.',
});
for (const [index, guide] of guides.entries()) await publish(guide, index);
