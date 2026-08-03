# LTL — GitHub Pages Deployment Guide

LTL is designed to run entirely as a client-side static web application with zero backend infrastructure requirements.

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
