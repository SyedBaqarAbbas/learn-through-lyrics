/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';
import { serveMusicApi } from './server/musicApi.ts';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'ltl-music-api',
      configureServer(server) { server.middlewares.use(serveMusicApi); },
      configurePreviewServer(server) { server.middlewares.use(serveMusicApi); },
    },
  ],
  base: './',
  ...(mode === "tv" && {
    publicDir: false,
    build: { outDir: "dist-tv", target: "chrome100", rolldownOptions: { input: "tv.html" } },
  }),
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.ts'],
  },
}));
