# LTL deployment guide

The manual import workflow runs entirely on a static host. Vercel can host both the app and the optional music API in one project.

## Vercel

1. [Import the GitHub repository](https://vercel.com/new) using the **Vite** preset. Keep the repository root as the root directory and use the default build settings. The output directory is `dist`.
2. In **Settings → Build and Deployment**, select Node.js **24.x**. In **Settings → Environments → Production → Branch Tracking**, select the branch you want to publish. Choose `dev` to publish this version and every subsequent push to `dev`.
3. If the first deployment used another branch or Node.js version, open **Deployments → Create Deployment** and select `dev`.
4. Open the deployment and confirm **Search music** is visible. Requests to `/api/music/search` and `/api/music/lyrics` without query parameters should both return HTTP 400. This checks routing and input validation without contacting the providers.

`vercel.json` defaults `VITE_MUSIC_API_URL` to `/api/music` for Vercel builds. Leave the variable unset unless you want a different API. The functions in `api/music/` reuse the same handler as Vite. The API TypeScript configuration rewrites relative `.ts` imports to match the emitted `.js` files.

Each domain has its own browser storage. Export saved projects before switching domains and restore them on the new site.

## GitHub Pages

The [project root](https://syedbaqarabbas.github.io/learn-through-lyrics/) redirects in the browser to the [listening sample and guides](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/). Bookmark [the app](https://learn-through-lyrics.vercel.app/) to go straight to Home. The [starter link](https://learn-through-lyrics.vercel.app/#starter) opens the English exercise once. Old bookmarks to `app/` also redirect to Vercel, including the starter link.

To recover lessons saved on GitHub Pages, open `app/backup.html` under the project root in the original browser. Use **Download Project** for each lesson, then **Restore Backup** on Vercel. Browser storage is separate on the two sites.

### Build and preview

After `npm ci`, run the following commands from the repository root.

```bash
npm run build:pages
npm run preview
```

Open the preview URL and choose **Try a line**. Answer “caught”, then follow the guides through slow playback and recall. **Open app** goes to Vercel. The **Docs** link there returns to the published site.

Run `npx playwright install chromium` once, then `npm run test:pages`. This rebuilds the site and serves it at `/learn-through-lyrics/` for the [Pages browser tests](../tools/pages.spec.ts). They cover the listening sample, guide navigation, the Android TV tour, the CSV download, the old backup route and the starter redirect.

The Pages build runs Vite in `pages` mode. [The packaging script](../tools/build-pages.mjs) keeps the old bundle accessible at `dist/app/backup.html`, renders [the guide templates](site/) into `dist/docs/` and writes redirects for the project root and `app/`. The `app` constant in that script sets the destination for all app links in the generated guides. Each build replaces `dist/`. Local development (`npm run dev`), the standard `npm run build` and Vercel still serve the app at the root.

### Automated deployment

On a push to `main` or a manual run, the [Pages workflow](../.github/workflows/deploy-pages.yml) installs locked dependencies, runs lint, type checks and tests, then runs `npm run build:pages` and publishes `dist/`.

### Enabling GitHub Pages in Repository Settings
1. Navigate to your GitHub repository on GitHub.com.
2. Click **Settings** > **Pages**.
3. Under **Source**, select **GitHub Actions**.
4. Push a commit to the `main` branch to trigger your first automatic build and deployment!

### Custom Domain Configuration (Optional)
If you wish to configure a custom domain later:
1. Enter your custom domain in repository **Settings** > **Pages** > **Custom domain**.
2. Add a `CNAME` record in your DNS provider pointing to `USERNAME.github.io`.

## Experimental music search

For development, `npm run dev` serves the search API under `/api/music`. To try a production build locally, run the following commands.

```bash
VITE_MUSIC_API_URL=/api/music npm run build
npm run preview
```

For a static host, leave `VITE_MUSIC_API_URL` unset to hide search. Manual imports and saved projects still work without the API. For search, set this variable to the public API base when you build the app.

### Connecting GitHub Pages to a separate API

In this repository’s Pages build, the API setting only affects the copy at `app/backup.html`. The guides and the `app/` redirect still send learners to Vercel. To configure search there, use the [Vercel settings](#vercel).

1. On a host with Node.js 24 or newer, check out this repository and run `npm ci --omit=dev`. The standalone server runs TypeScript directly. Keep the `server/` and `src/` directories available.
2. Run `LTL_APP_ORIGIN=https://USERNAME.github.io npm run music-api`. Use the site's exact origin without a repository path or trailing slash. The server listens on `127.0.0.1:8787` by default. Set `PORT` to change the port.
3. Forward `/api/music/` through an HTTPS reverse proxy to that listener, keeping the path intact. Apply request limits at the proxy. The origin check controls browser access and does not authenticate clients.
4. Set the GitHub Actions repository variable `VITE_MUSIC_API_URL` to the public API base, such as `https://api.example.org/api/music`, then rebuild Pages. This URL is public in the browser bundle. To disable search, clear the variable and rebuild.

### What the service does

- A submitted query and the selected filter go to YouTube Music through the service. The unofficial search endpoint can change or become unavailable. The app loads result thumbnails and plays the selected video through YouTube.
- Selecting a result sends its title, lead artist and duration to the service. It searches [LRCLIB](https://lrclib.net/docs) by title and artist, then chooses the closest recording within two seconds whose normalized title and artist match. It requires at least two usable timed lines. A timing match is an estimate, especially for live performances and alternate edits.
- The service converts LRC timestamps to subtitle cues. The browser saves the resulting project in IndexedDB. It sends no uploaded subtitle files, project backups or practice history to this API.
- [YouTube's captions download API](https://developers.google.com/youtube/v3/docs/captions/download) requires permission to edit the video's captions. This experiment provides song lyrics. For speech, translations, unavailable lyrics or mismatched recordings, use manual import.
