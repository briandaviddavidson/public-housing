import { defineConfig } from 'vite';

// Served from briandaviddavidson.com/public-housing/. The website's build
// clones this repo, runs the build, and publishes `build/`, so the output
// directory stays `build`. PUBLIC_URL overrides the base if set.
const base = process.env.PUBLIC_URL
  ? `${process.env.PUBLIC_URL.replace(/\/$/, '')}/`
  : '/public-housing/';

export default defineConfig({
  base,
  server: { port: 3000, open: false },
  build: { outDir: 'build', emptyOutDir: true },
});
