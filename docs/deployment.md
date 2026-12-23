# LTL — GitHub Pages Deployment Guide

The manual import workflow runs entirely on a static host. Experimental music search uses a separate, optional API.

## Deployment Target
- **Primary Target**: GitHub Pages
- **URL Format**: `https://USERNAME.github.io/REPOSITORY_NAME/`

## Base Path Configuration
Vite is configured with `base: './'` in `vite.config.ts`. This ensures all relative asset URLs and routes load correctly whether deployed at the domain root or inside any repository subpath.

## Automated Deployment (GitHub Actions)
The repository includes `.github/workflows/deploy-pages.yml`. When you push to the `main` branch:

1. Dependencies are installed via `npm ci`.
2. Code linting runs (`npm run lint`).
3. TypeScript strict checking runs (`npm run typecheck`).
4. Unit and component tests run (`npm run test`).
5. Vite production bundle is created (`npm run build`).
6. The `dist/` directory is published directly to GitHub Pages.

### Enabling GitHub Pages in Repository Settings
1. Navigate to your GitHub repository on GitHub.com.
2. Click **Settings** > **Pages**.
3. Under **Source**, select **GitHub Actions**.
4. Push a commit to the `main` branch to trigger your first automatic build and deployment!

## Custom Domain Configuration (Optional)
If you wish to configure a custom domain later:
1. Enter your custom domain in repository **Settings** > **Pages** > **Custom domain**.
2. Add a `CNAME` record in your DNS provider pointing to `USERNAME.github.io`.

## Experimental music search

For development, `npm run dev` serves the search API under `/api/music`. To try a production build locally, run the following commands.

```bash
VITE_MUSIC_API_URL=/api/music npm run build
npm run preview
```

GitHub Pages serves the static files only. Leave `VITE_MUSIC_API_URL` unset to hide the experiment. Saved projects, including imported lyrics, still work without the API.

### Connecting GitHub Pages to a separate API

1. On a host with Node.js 24 or newer, check out this repository and run `npm ci --omit=dev`. The standalone server runs TypeScript directly. Keep the `server/` and `src/` directories available.
2. Run `LTL_APP_ORIGIN=https://USERNAME.github.io npm run music-api`. Use the site's exact origin without a repository path or trailing slash. The server listens on `127.0.0.1:8787` by default. Set `PORT` to change the port.
3. Forward `/api/music/` through an HTTPS reverse proxy to that listener, keeping the path intact. Apply request limits at the proxy. The origin check controls browser access and does not authenticate clients.
4. Set the GitHub Actions repository variable `VITE_MUSIC_API_URL` to the public API base, such as `https://api.example.org/api/music`, then rebuild Pages. This URL is public in the browser bundle. To disable search, clear the variable and rebuild.

### What the service does

- A submitted query and the selected filter go to YouTube Music through the service. The unofficial search endpoint can change or become unavailable. The app loads result thumbnails and plays the selected video through YouTube.
- Selecting a result sends its title, lead artist and duration to the service. It searches [LRCLIB](https://lrclib.net/docs) by title and artist, then chooses the closest recording within two seconds whose normalized title and artist match. It requires at least two usable timed lines. A timing match is an estimate, especially for live performances and alternate edits.
- The service converts LRC timestamps to subtitle cues. The browser saves the resulting project in IndexedDB. It sends no uploaded subtitle files, project backups or practice history to this API.
- [YouTube's captions download API](https://developers.google.com/youtube/v3/docs/captions/download) requires permission to edit the video's captions. This experiment provides song lyrics. For speech, translations, unavailable lyrics or mismatched recordings, use manual import.
